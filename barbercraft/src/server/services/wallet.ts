import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { DomainError } from "../errors";
import { createNotification } from "./notifications";
import { generatePersistentReceiptNumber } from "@/lib/invoice";

export type PrismaTransaction = Prisma.TransactionClient;

export interface RecordEarningParams {
  bookingId: string;
  shiftId: string;
  capsterUserId: string;
  payAmount: number;
}

/**
 * Mencatat earning (PENDING) untuk booking yang berstatus COMPLETED.
 * Idempotent lewat bookingId unique (mengembalikan transaksi yang sudah ada jika pernah dibuat).
 */
export async function recordEarning(
  client: PrismaTransaction,
  params: RecordEarningParams
) {
  const { bookingId, capsterUserId, payAmount } = params;

  if (typeof payAmount !== "number" || !Number.isInteger(payAmount) || payAmount <= 0) {
    throw new DomainError("VALIDATION_ERROR", "Nominal pendapatan harus bilangan bulat positif.");
  }

  // Cek apakah transaksi untuk booking ini sudah pernah ada
  const existing = await client.transaction.findUnique({
    where: { bookingId },
  });

  if (existing) {
    return existing;
  }

  try {
    const created = await client.transaction.create({
      data: {
        userId: capsterUserId,
        bookingId,
        type: "EARNING",
        amount: payAmount,
        status: "PENDING",
        paidAt: null,
      },
    });
    return await client.transaction.update({
      where: { id: created.id },
      data: { receiptNumber: generatePersistentReceiptNumber(created.id, created.createdAt) },
    });
  } catch (err: unknown) {
    // Tangani jika terjadi benturan P2002 secara bersamaan
    if (
      err &&
      typeof err === "object" &&
      "code" in err &&
      err.code === "P2002"
    ) {
      const raceExisting = await client.transaction.findUnique({
        where: { bookingId },
      });
      if (raceExisting) {
        return raceExisting;
      }
    }
    throw err;
  }
}

export interface MarkEarningPaidParams {
  transactionId: string;
  ownerUserId: string;
}

/**
 * Owner menandai pendapatan sebagai SUDAH DIBAYAR (PENDING -> COMPLETED).
 * - Menggunakan SELECT ... FOR UPDATE pada Transaction
 * - Verifikasi hak kepemilikan shift owner
 * - Idempotent: Jika sudah COMPLETED, return tanpa error dan tanpa perubahan
 */
export async function markEarningPaid(
  params: MarkEarningPaidParams,
  tx?: PrismaTransaction
) {
  const execute = async (client: PrismaTransaction) => {
    const { transactionId, ownerUserId } = params;

    // 1. Kunci baris transaksi
    const lockedTransactions = await client.$queryRaw<{ id: string }[]>`
      SELECT id FROM "Transaction" WHERE id = ${transactionId} FOR UPDATE
    `;

    if (!lockedTransactions || lockedTransactions.length === 0) {
      throw new DomainError("NOT_FOUND", "Data transaksi tidak ditemukan.");
    }

    const transaction = await client.transaction.findUnique({
      where: { id: transactionId },
      include: {
        booking: {
          include: {
            shift: {
              include: {
                shop: { select: { userId: true } },
              },
            },
          },
        },
      },
    });

    if (!transaction) {
      throw new DomainError("NOT_FOUND", "Data transaksi tidak ditemukan.");
    }

    if (!transaction.bookingId || !transaction.booking) {
      throw new DomainError("VALIDATION_ERROR", "Transaksi tidak terkait dengan booking.");
    }

    if (transaction.booking.shift.shop.userId !== ownerUserId) {
      throw new DomainError("NOT_OWNER", "Anda tidak berhak mengonfirmasi pembayaran untuk shift ini.");
    }

    // Idempotent: jika sudah COMPLETED, langsung kembalikan transaksi tanpa melempar error
    if (transaction.status === "COMPLETED") {
      return transaction;
    }

    const now = new Date();

    const updatedResult = await client.transaction.updateMany({
      where: {
        id: transactionId,
        status: "PENDING",
        type: "EARNING",
      },
      data: {
        status: "COMPLETED",
        paidAt: now,
        receiptNumber:
          transaction.receiptNumber ?? generatePersistentReceiptNumber(transactionId, now),
      },
    });

    if (updatedResult.count === 0) {
      const refreshed = await client.transaction.findUnique({ where: { id: transactionId } });
      return refreshed || transaction;
    }

    // Beri notifikasi ke Capster bahwa pembayaran sudah ditandai dibayar oleh owner
    await createNotification(client, {
      userId: transaction.userId,
      type: "EARNING_PAID",
      data: {
        shiftTitle: transaction.booking.shift.title,
        amount: transaction.amount,
        shiftId: transaction.booking.shift.id,
        bookingId: transaction.booking.id,
      },
    });

    return await client.transaction.findUnique({
      where: { id: transactionId },
    });
  };

  if (tx) {
    return await execute(tx);
  } else {
    return await prisma.$transaction(execute);
  }
}

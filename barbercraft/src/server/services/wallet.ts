import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { DomainError } from "../errors";
import { createManyNotifications, createNotification } from "./notifications";
import {
  generatePersistentReceiptNumber,
  generatePersistentSlipNumber,
} from "@/lib/invoice";
import { sanitizeBookingMessage } from "@/lib/security/chat-sanitizer";
import { emitRealtimeEvent } from "@/server/realtime/event-bus";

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
  let realtimeContext: {
    capsterUserId: string;
    bookingId: string;
    shiftId: string;
  } | null = null;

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

    realtimeContext = {
      capsterUserId: transaction.userId,
      bookingId: transaction.booking.id,
      shiftId: transaction.booking.shift.id,
    };

    return await client.transaction.findUnique({
      where: { id: transactionId },
    });
  };

  if (tx) {
    return await execute(tx);
  } else {
    const result = await prisma.$transaction(execute);
    const ctx = realtimeContext as {
      capsterUserId: string;
      bookingId: string;
      shiftId: string;
    } | null;
    if (ctx) {
      const userIds = [params.ownerUserId, ctx.capsterUserId];
      emitRealtimeEvent({
        topic: "PAYOUT_UPDATED",
        userIds,
        roles: ["ADMIN"],
        bookingId: ctx.bookingId,
        shiftId: ctx.shiftId,
      });
      emitRealtimeEvent({
        topic: "NOTIFICATION_UPDATED",
        userIds,
        roles: ["ADMIN"],
        bookingId: ctx.bookingId,
        shiftId: ctx.shiftId,
      });
    }
    return result;
  }
}

export type DirectPayoutMethod = "TRANSFER" | "CASH";

export interface MarkTransactionPaidParams {
  transactionId: string;
  ownerUserId: string;
  actorUserId?: string;
  isAdmin?: boolean;
  payoutMethod: DirectPayoutMethod;
  proofMediaId?: string | null;
  payoutNote?: string | null;
}

/**
 * Owner/Pengelola menandai transaksi payroll sudah dibayar (PENDING -> AWAITING_CONFIRMATION):
 * - Metode TRANSFER wajib menyertakan proofMediaId (MediaKind.PAYMENT_PROOF milik ownerUserId, visibility PRIVATE).
 * - Metode CASH wajib menyertakan payoutNote (3..300 karakter), proofMediaId opsional.
 * - Mengirim notifikasi PAYOUT_MARKED_PAID (in-app + Web Push) ke Capster.
 */
export async function markTransactionPaid(
  params: MarkTransactionPaidParams,
  tx?: PrismaTransaction
) {
  const { transactionId, ownerUserId, payoutMethod } = params;
  const proofMediaId = params.proofMediaId?.trim() || null;
  const cleanNote = params.payoutNote?.trim() || null;

  if (payoutMethod !== "TRANSFER" && payoutMethod !== "CASH") {
    throw new DomainError("VALIDATION_ERROR", "Metode pembayaran harus TRANSFER atau CASH.");
  }

  if (payoutMethod === "TRANSFER" && !proofMediaId) {
    throw new DomainError(
      "VALIDATION_ERROR",
      "Pembayaran via Transfer Bank / E-Wallet wajib melampirkan foto bukti transfer."
    );
  }

  if (payoutMethod === "CASH") {
    if (!cleanNote || cleanNote.length < 3 || cleanNote.length > 300) {
      throw new DomainError(
        "VALIDATION_ERROR",
        "Pembayaran tunai wajib menyertakan catatan penyerahan (3 hingga 300 karakter)."
      );
    }
  } else if (cleanNote && cleanNote.length > 300) {
    throw new DomainError("VALIDATION_ERROR", "Catatan pembayaran maksimal 300 karakter.");
  }

  let realtimeContext: {
    ownerUserId: string;
    capsterUserId: string;
    bookingId: string;
    shiftId: string;
  } | null = null;

  const execute = async (client: PrismaTransaction) => {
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
                shop: { select: { userId: true, shopName: true } },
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
    if (!params.isAdmin && transaction.booking.shift.shop.userId !== ownerUserId) {
      throw new DomainError(
        "NOT_OWNER",
        "Anda tidak berhak mengonfirmasi pembayaran untuk shift ini."
      );
    }
    if (transaction.type !== "EARNING") {
      throw new DomainError("INVALID_STATUS", "Hanya transaksi pendapatan yang dapat dibayar.");
    }
    if (transaction.status === "COMPLETED") {
      throw new DomainError("INVALID_STATUS", "Transaksi ini sudah selesai dikonfirmasi.");
    }
    if (transaction.status === "AWAITING_CONFIRMATION") {
      return transaction;
    }
    if (transaction.status !== "PENDING") {
      throw new DomainError("INVALID_STATUS", "Status transaksi tidak dapat diproses untuk pembayaran.");
    }

    if (proofMediaId) {
      const uploaderId = params.actorUserId ?? ownerUserId;
      const proofMedia = await client.media.findUnique({
        where: { id: proofMediaId },
        select: {
          id: true,
          ownerUserId: true,
          kind: true,
          visibility: true,
          removedAt: true,
        },
      });
      if (
        !proofMedia ||
        proofMedia.removedAt !== null ||
        proofMedia.kind !== "PAYMENT_PROOF" ||
        proofMedia.visibility !== "PRIVATE" ||
        (proofMedia.ownerUserId !== uploaderId &&
          proofMedia.ownerUserId !== transaction.booking.shift.shop.userId)
      ) {
        throw new DomainError(
          "FORBIDDEN",
          "Media bukti transfer tidak valid atau bukan milik pengelola terkait."
        );
      }
    }

    const now = new Date();
    const updated = await client.transaction.update({
      where: { id: transactionId },
      data: {
        status: "AWAITING_CONFIRMATION",
        payoutMethod,
        payoutNote: cleanNote,
        proofMediaId,
        markedPaidAt: now,
        disputeReason: null,
      },
    });

    const admins = await client.user.findMany({
      where: { role: "ADMIN", suspendedAt: null },
      select: { id: true },
    });
    const recipientIds = new Set<string>([
      transaction.userId,
      ...admins.map((a) => a.id),
    ]);

    await createManyNotifications(
      client,
      Array.from(recipientIds).map((uid) => ({
        userId: uid,
        type: "PAYOUT_MARKED_PAID" as const,
        data: {
          shiftTitle: transaction.booking!.shift.title,
          shopName: transaction.booking!.shift.shop.shopName,
          amount: transaction.amount,
          shiftId: transaction.booking!.shift.id,
          bookingId: transaction.booking!.id,
          transactionId: transaction.id,
          payoutMethod,
        },
      }))
    );

    realtimeContext = {
      ownerUserId: transaction.booking.shift.shop.userId,
      capsterUserId: transaction.userId,
      bookingId: transaction.booking.id,
      shiftId: transaction.booking.shift.id,
    };

    return updated;
  };

  if (tx) {
    return await execute(tx);
  }
  const result = await prisma.$transaction(execute);
  const ctx = realtimeContext as {
    ownerUserId: string;
    capsterUserId: string;
    bookingId: string;
    shiftId: string;
  } | null;
  if (ctx) {
    const userIds = [ctx.ownerUserId, ctx.capsterUserId];
    emitRealtimeEvent({
      topic: "PAYOUT_UPDATED",
      userIds,
      roles: ["ADMIN"],
      bookingId: ctx.bookingId,
      shiftId: ctx.shiftId,
    });
    emitRealtimeEvent({
      topic: "NOTIFICATION_UPDATED",
      userIds,
      roles: ["ADMIN"],
      bookingId: ctx.bookingId,
      shiftId: ctx.shiftId,
    });
  }
  return result;
}

/**
 * Capster mengonfirmasi bahwa dana pembayaran telah diterima (AWAITING_CONFIRMATION -> COMPLETED):
 * - Menerbitkan nomor slip persisten SLP/RPD/YYYYMM/XXXXXX
 * - Mengirim notifikasi PAYOUT_CONFIRMED_BY_CAPSTER ke Owner/Pengelola
 */
export async function confirmPayoutReceived(
  params: { transactionId: string; capsterUserId: string },
  tx?: PrismaTransaction
) {
  const { transactionId, capsterUserId } = params;

  let realtimeContext: {
    ownerUserId?: string;
    bookingId?: string;
    shiftId?: string;
  } | null = null;

  const execute = async (client: PrismaTransaction) => {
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
            capster: { select: { user: { select: { name: true } } } },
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
    if (transaction.userId !== capsterUserId) {
      throw new DomainError("FORBIDDEN", "Anda tidak berhak mengonfirmasi transaksi ini.");
    }
    if (transaction.status === "COMPLETED") {
      return transaction;
    }
    if (transaction.status !== "AWAITING_CONFIRMATION") {
      throw new DomainError(
        "INVALID_STATUS",
        "Hanya pembayaran yang menunggu konfirmasi yang dapat dikonfirmasi diterima."
      );
    }

    const now = new Date();
    const slipNumber = generatePersistentSlipNumber(transaction.id, now);

    const updated = await client.transaction.update({
      where: { id: transaction.id },
      data: {
        status: "COMPLETED",
        confirmedByCapsterAt: now,
        paidAt: now,
        receiptNumber: slipNumber,
        disputeReason: null,
      },
    });

    if (transaction.booking) {
      await createNotification(client, {
        userId: transaction.booking.shift.shop.userId,
        type: "PAYOUT_CONFIRMED_BY_CAPSTER",
        data: {
          actorName: transaction.booking.capster.user.name,
          shiftTitle: transaction.booking.shift.title,
          amount: transaction.amount,
          shiftId: transaction.booking.shift.id,
          bookingId: transaction.booking.id,
          transactionId: transaction.id,
        },
      });

      realtimeContext = {
        ownerUserId: transaction.booking.shift.shop.userId,
        bookingId: transaction.booking.id,
        shiftId: transaction.booking.shift.id,
      };
    }

    return updated;
  };

  if (tx) {
    return await execute(tx);
  }
  const result = await prisma.$transaction(execute);
  const ctx = realtimeContext as {
    ownerUserId?: string;
    bookingId?: string;
    shiftId?: string;
  } | null;
  if (ctx) {
    const userIds = [ctx.ownerUserId, params.capsterUserId].filter(
      (id): id is string => Boolean(id)
    );
    emitRealtimeEvent({
      topic: "PAYOUT_UPDATED",
      userIds,
      roles: ["ADMIN"],
      bookingId: ctx.bookingId,
      shiftId: ctx.shiftId,
    });
    emitRealtimeEvent({
      topic: "NOTIFICATION_UPDATED",
      userIds,
      roles: ["ADMIN"],
      bookingId: ctx.bookingId,
      shiftId: ctx.shiftId,
    });
  }
  return result;
}

/**
 * Capster menyanggah pembayaran berstatus AWAITING_CONFIRMATION karena dana belum masuk:
 * - Menyimpan disputeReason di Transaction
 * - Membuka tiket Report PAYMENT_NOT_RECEIVED untuk Admin
 * - Mengirim notifikasi PAYOUT_DISPUTED ke Owner & semua Admin aktif
 */
export async function disputePayout(
  params: { transactionId: string; capsterUserId: string; disputeReason: string },
  tx?: PrismaTransaction
) {
  const { transactionId, capsterUserId } = params;
  const cleanReason = params.disputeReason?.trim() || "";

  if (cleanReason.length < 10 || cleanReason.length > 500) {
    throw new DomainError(
      "VALIDATION_ERROR",
      "Alasan sanggahan wajib diisi minimal 10 hingga 500 karakter."
    );
  }

  let realtimeContext: {
    ownerUserId?: string;
    bookingId?: string;
    shiftId?: string;
  } | null = null;

  const execute = async (client: PrismaTransaction) => {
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
            capster: { select: { user: { select: { name: true } } } },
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
    if (transaction.userId !== capsterUserId) {
      throw new DomainError("FORBIDDEN", "Anda tidak berhak menyanggah transaksi ini.");
    }
    if (transaction.status !== "AWAITING_CONFIRMATION") {
      throw new DomainError(
        "INVALID_STATUS",
        "Sanggahan hanya dapat diajukan saat status pembayaran menunggu konfirmasi."
      );
    }

    const updated = await client.transaction.update({
      where: { id: transaction.id },
      data: {
        disputeReason: cleanReason,
      },
    });

    const existingOpenReport = await client.report.findFirst({
      where: {
        transactionId: transaction.id,
        type: "PAYMENT_NOT_RECEIVED",
        status: "OPEN",
      },
      select: { id: true },
    });

    let reportId = existingOpenReport?.id;
    if (!existingOpenReport) {
      const createdReport = await client.report.create({
        data: {
          reporterId: capsterUserId,
          type: "PAYMENT_NOT_RECEIVED",
          status: "OPEN",
          transactionId: transaction.id,
          bookingId: transaction.bookingId,
          message: cleanReason,
        },
        select: { id: true },
      });
      reportId = createdReport.id;
    }

    const safeReasonForNotif = sanitizeBookingMessage(cleanReason, "PENDING").body;
    const admins = await client.user.findMany({
      where: { role: "ADMIN", suspendedAt: null },
      select: { id: true },
    });

    const recipientIds = new Set<string>(admins.map((a) => a.id));
    if (transaction.booking) {
      recipientIds.add(transaction.booking.shift.shop.userId);
    }

    await createManyNotifications(
      client,
      Array.from(recipientIds).map((uid) => ({
        userId: uid,
        type: "PAYOUT_DISPUTED" as const,
        data: {
          actorName: transaction.booking?.capster.user.name ?? "Capster",
          shiftTitle: transaction.booking?.shift.title ?? "Shift",
          amount: transaction.amount,
          reason: safeReasonForNotif,
          ...(transaction.booking ? { shiftId: transaction.booking.shift.id, bookingId: transaction.booking.id } : {}),
          transactionId: transaction.id,
          ...(reportId ? { reportId } : {}),
        },
      }))
    );

    realtimeContext = {
      ownerUserId: transaction.booking?.shift.shop.userId,
      bookingId: transaction.booking?.id,
      shiftId: transaction.booking?.shift.id,
    };

    return updated;
  };

  if (tx) {
    return await execute(tx);
  }
  const result = await prisma.$transaction(execute);
  const ctx = realtimeContext as {
    ownerUserId?: string;
    bookingId?: string;
    shiftId?: string;
  } | null;
  if (ctx) {
    const userIds = [ctx.ownerUserId, params.capsterUserId].filter(
      (id): id is string => Boolean(id)
    );
    emitRealtimeEvent({
      topic: "PAYOUT_UPDATED",
      userIds,
      roles: ["ADMIN"],
      bookingId: ctx.bookingId,
      shiftId: ctx.shiftId,
    });
    emitRealtimeEvent({
      topic: "REPORT_UPDATED",
      userIds,
      roles: ["ADMIN"],
      bookingId: ctx.bookingId,
      shiftId: ctx.shiftId,
    });
    emitRealtimeEvent({
      topic: "NOTIFICATION_UPDATED",
      userIds,
      roles: ["ADMIN"],
      bookingId: ctx.bookingId,
      shiftId: ctx.shiftId,
    });
  }
  return result;
}

export const AUTO_CONFIRM_PAYOUT_MS = 48 * 60 * 60 * 1000;

/**
 * Cron Auto-Konfirmasi 48 Jam:
 * Menyelesaikan Transaction berstatus AWAITING_CONFIRMATION yang melewati 48 jam sejak markedPaidAt
 * tanpa sanggahan (disputeReason == null dan tidak ada Report OPEN).
 */
export async function autoConfirmOverduePayouts(params?: {
  now?: Date;
  limit?: number;
}): Promise<{ autoConfirmedCount: number }> {
  const now = params?.now ?? new Date();
  const limit = params?.limit ?? 100;
  const cutoff = new Date(now.getTime() - AUTO_CONFIRM_PAYOUT_MS);

  const candidates = await prisma.transaction.findMany({
    where: {
      status: "AWAITING_CONFIRMATION",
      type: "EARNING",
      disputeReason: null,
      markedPaidAt: { lte: cutoff },
      reports: { none: { status: "OPEN" } },
    },
    select: { id: true },
    take: limit,
  });

  let autoConfirmedCount = 0;

  for (const cand of candidates) {
    try {
      let emitInfo: {
        userIds: string[];
        bookingId?: string;
        shiftId?: string;
      } | null = null;

      const confirmed = await prisma.$transaction(async (tx) => {
        const locked = await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM "Transaction" WHERE id = ${cand.id} FOR UPDATE
        `;
        if (!locked || locked.length === 0) return false;

        const trx = await tx.transaction.findUnique({
          where: { id: cand.id },
          include: {
            reports: { where: { status: "OPEN" }, select: { id: true } },
            booking: {
              include: {
                capster: { select: { user: { select: { name: true } } } },
                shift: {
                  include: {
                    shop: { select: { userId: true } },
                  },
                },
              },
            },
          },
        });

        if (
          !trx ||
          trx.status !== "AWAITING_CONFIRMATION" ||
          trx.disputeReason !== null ||
          !trx.markedPaidAt ||
          trx.markedPaidAt > cutoff ||
          trx.reports.length > 0
        ) {
          return false;
        }

        const slipNumber = generatePersistentSlipNumber(trx.id, now);
        await tx.transaction.update({
          where: { id: trx.id },
          data: {
            status: "COMPLETED",
            paidAt: now,
            receiptNumber: slipNumber,
          },
        });

        await createNotification(tx, {
          userId: trx.userId,
          type: "EARNING_PAID",
          data: {
            shiftTitle: trx.booking?.shift.title ?? "Shift",
            amount: trx.amount,
            ...(trx.booking ? { shiftId: trx.booking.shift.id, bookingId: trx.booking.id } : {}),
            transactionId: trx.id,
          },
        });

        if (trx.booking) {
          await createNotification(tx, {
            userId: trx.booking.shift.shop.userId,
            type: "PAYOUT_CONFIRMED_BY_CAPSTER",
            data: {
              actorName: trx.booking.capster.user.name,
              shiftTitle: trx.booking.shift.title,
              amount: trx.amount,
              shiftId: trx.booking.shift.id,
              bookingId: trx.booking.id,
              transactionId: trx.id,
            },
          });
        }

        emitInfo = {
          userIds: [trx.userId, trx.booking?.shift.shop.userId].filter(
            (id): id is string => Boolean(id)
          ),
          bookingId: trx.booking?.id,
          shiftId: trx.booking?.shift.id,
        };

        return true;
      });

      if (confirmed) {
        autoConfirmedCount++;
        const info = emitInfo as {
          userIds: string[];
          bookingId?: string;
          shiftId?: string;
        } | null;
        if (info) {
          emitRealtimeEvent({
            topic: "PAYOUT_UPDATED",
            userIds: info.userIds,
            roles: ["ADMIN"],
            bookingId: info.bookingId,
            shiftId: info.shiftId,
          });
          emitRealtimeEvent({
            topic: "NOTIFICATION_UPDATED",
            userIds: info.userIds,
            roles: ["ADMIN"],
            bookingId: info.bookingId,
            shiftId: info.shiftId,
          });
        }
      }
    } catch (err) {
      console.error(`[autoConfirmOverduePayouts] Gagal memproses transaksi ${cand.id}:`, err);
    }
  }

  return { autoConfirmedCount };
}

/**
 * Admin memverifikasi & mengesahkan pembayaran menjadi lunas (AWAITING_CONFIRMATION -> COMPLETED):
 * - Menerbitkan/mengunci nomor slip persisten SLP/RPD/YYYYMM/XXXXXX
 * - Menutup otomatis laporan PAYMENT_NOT_RECEIVED yang masih OPEN untuk transaksi ini
 * - Mengirim notifikasi ke Capster & Owner serta memancarkan event SSE real-time
 */
export async function adminVerifyPayout(
  params: {
    transactionId: string;
    adminUserId: string;
    verificationNote?: string | null;
  },
  tx?: PrismaTransaction
) {
  const { transactionId, adminUserId } = params;
  const cleanVerificationNote = params.verificationNote?.trim() || null;

  let realtimeContext: {
    ownerUserId?: string;
    capsterUserId: string;
    bookingId?: string;
    shiftId?: string;
  } | null = null;

  const execute = async (client: PrismaTransaction) => {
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
            capster: { select: { user: { select: { name: true } } } },
            shift: {
              include: {
                shop: { select: { userId: true, shopName: true } },
              },
            },
          },
        },
      },
    });

    if (!transaction) {
      throw new DomainError("NOT_FOUND", "Data transaksi tidak ditemukan.");
    }
    if (transaction.type !== "EARNING") {
      throw new DomainError("INVALID_STATUS", "Hanya transaksi pendapatan yang dapat diverifikasi.");
    }
    if (transaction.status === "COMPLETED") {
      return transaction;
    }
    if (transaction.status !== "AWAITING_CONFIRMATION") {
      throw new DomainError(
        "INVALID_STATUS",
        "Hanya pembayaran berstatus menunggu verifikasi yang dapat disahkan lunas."
      );
    }

    const now = new Date();
    const slipNumber =
      transaction.receiptNumber?.startsWith("SLP/")
        ? transaction.receiptNumber
        : generatePersistentSlipNumber(transaction.id, now);

    const adminSuffix = cleanVerificationNote
      ? `Diverifikasi Admin: ${cleanVerificationNote}`
      : "Diverifikasi Admin";
    const existingNote = transaction.payoutNote?.trim() || "";
    const verifiedNote = existingNote.includes("Diverifikasi Admin")
      ? existingNote
      : existingNote
      ? `${existingNote} • ${adminSuffix}`
      : adminSuffix;

    const updated = await client.transaction.update({
      where: { id: transaction.id },
      data: {
        status: "COMPLETED",
        paidAt: now,
        receiptNumber: slipNumber,
        disputeReason: null,
        payoutNote: verifiedNote,
      },
    });

    await client.report.updateMany({
      where: {
        transactionId: transaction.id,
        type: "PAYMENT_NOT_RECEIVED",
        status: "OPEN",
      },
      data: {
        status: "RESOLVED",
        resolvedById: adminUserId,
        resolvedAt: now,
        resolutionNote: "Bukti pembayaran telah diverifikasi lunas oleh Admin.",
      },
    });

    const shiftTitle = transaction.booking?.shift.title ?? "Shift";
    await createNotification(client, {
      userId: transaction.userId,
      type: "EARNING_PAID",
      data: {
        shiftTitle,
        amount: transaction.amount,
        ...(transaction.booking
          ? { shiftId: transaction.booking.shift.id, bookingId: transaction.booking.id }
          : {}),
        transactionId: transaction.id,
      },
    });

    if (transaction.booking) {
      await createNotification(client, {
        userId: transaction.booking.shift.shop.userId,
        type: "PAYOUT_CONFIRMED_BY_CAPSTER",
        data: {
          actorName: "Admin",
          shiftTitle,
          amount: transaction.amount,
          shiftId: transaction.booking.shift.id,
          bookingId: transaction.booking.id,
          transactionId: transaction.id,
        },
      });
    }

    realtimeContext = {
      ownerUserId: transaction.booking?.shift.shop.userId,
      capsterUserId: transaction.userId,
      bookingId: transaction.booking?.id,
      shiftId: transaction.booking?.shift.id,
    };

    return updated;
  };

  if (tx) {
    return await execute(tx);
  }
  const result = await prisma.$transaction(execute);
  const ctx = realtimeContext as {
    ownerUserId?: string;
    capsterUserId: string;
    bookingId?: string;
    shiftId?: string;
  } | null;
  if (ctx) {
    const userIds = [ctx.ownerUserId, ctx.capsterUserId].filter(
      (id): id is string => Boolean(id)
    );
    emitRealtimeEvent({
      topic: "PAYOUT_UPDATED",
      userIds,
      roles: ["ADMIN"],
      bookingId: ctx.bookingId,
      shiftId: ctx.shiftId,
    });
    emitRealtimeEvent({
      topic: "NOTIFICATION_UPDATED",
      userIds,
      roles: ["ADMIN"],
      bookingId: ctx.bookingId,
      shiftId: ctx.shiftId,
    });
  }
  return result;
}

/**
 * Admin menolak bukti pembayaran dan meminta pengelola mengunggah ulang (AWAITING_CONFIRMATION -> PENDING):
 * - Wajib mengisi alasan penolakan (5..500 karakter)
 * - Mengembalikan status menjadi PENDING dengan disputeReason berisi alasan penolakan
 * - Mengosongkan proofMediaId dan markedPaidAt agar Owner dapat upload ulang bukti baru
 * - Mengirim notifikasi ke Owner & Capster serta memancarkan event SSE real-time
 */
export async function adminRejectPayoutProof(
  params: {
    transactionId: string;
    adminUserId: string;
    reason: string;
  },
  tx?: PrismaTransaction
) {
  const { transactionId } = params;
  const cleanReason = params.reason?.trim() || "";

  if (cleanReason.length < 5 || cleanReason.length > 500) {
    throw new DomainError(
      "VALIDATION_ERROR",
      "Alasan penolakan wajib diisi minimal 5 hingga 500 karakter."
    );
  }

  let realtimeContext: {
    ownerUserId?: string;
    capsterUserId: string;
    bookingId?: string;
    shiftId?: string;
  } | null = null;

  const execute = async (client: PrismaTransaction) => {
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
                shop: { select: { userId: true, shopName: true } },
              },
            },
          },
        },
      },
    });

    if (!transaction) {
      throw new DomainError("NOT_FOUND", "Data transaksi tidak ditemukan.");
    }
    if (transaction.type !== "EARNING") {
      throw new DomainError("INVALID_STATUS", "Hanya transaksi pendapatan yang dapat ditolak buktinya.");
    }
    if (transaction.status !== "AWAITING_CONFIRMATION") {
      throw new DomainError(
        "INVALID_STATUS",
        "Penolakan bukti hanya dapat dilakukan saat status pembayaran menunggu verifikasi."
      );
    }

    const updated = await client.transaction.update({
      where: { id: transaction.id },
      data: {
        status: "PENDING",
        disputeReason: cleanReason,
        proofMediaId: null,
        markedPaidAt: null,
      },
    });

    const safeReason = sanitizeBookingMessage(cleanReason, "PENDING").body;
    const shiftTitle = transaction.booking?.shift.title ?? "Shift";
    const recipientIds = new Set<string>([transaction.userId]);
    if (transaction.booking) {
      recipientIds.add(transaction.booking.shift.shop.userId);
    }

    await createManyNotifications(
      client,
      Array.from(recipientIds).map((uid) => ({
        userId: uid,
        type: "PAYOUT_FAILED" as const,
        data: {
          shiftTitle,
          amount: transaction.amount,
          reason: safeReason,
          ...(transaction.booking
            ? { shiftId: transaction.booking.shift.id, bookingId: transaction.booking.id }
            : {}),
          transactionId: transaction.id,
        },
      }))
    );

    realtimeContext = {
      ownerUserId: transaction.booking?.shift.shop.userId,
      capsterUserId: transaction.userId,
      bookingId: transaction.booking?.id,
      shiftId: transaction.booking?.shift.id,
    };

    return updated;
  };

  if (tx) {
    return await execute(tx);
  }
  const result = await prisma.$transaction(execute);
  const ctx = realtimeContext as {
    ownerUserId?: string;
    capsterUserId: string;
    bookingId?: string;
    shiftId?: string;
  } | null;
  if (ctx) {
    const userIds = [ctx.ownerUserId, ctx.capsterUserId].filter(
      (id): id is string => Boolean(id)
    );
    emitRealtimeEvent({
      topic: "PAYOUT_UPDATED",
      userIds,
      roles: ["ADMIN"],
      bookingId: ctx.bookingId,
      shiftId: ctx.shiftId,
    });
    emitRealtimeEvent({
      topic: "NOTIFICATION_UPDATED",
      userIds,
      roles: ["ADMIN"],
      bookingId: ctx.bookingId,
      shiftId: ctx.shiftId,
    });
  }
  return result;
}

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { DomainError } from "@/server/errors";
import { assertBookingTransition } from "@/server/lifecycle";
import { createNotification } from "./notifications";
import { isEscrowEnabled } from "./payments";
import { recalculateCapsterReliability } from "./reliability";
import { syncShiftStatus } from "./shifts";
import { decideCounterOfferSchema } from "@/lib/validations/negotiation";

export type PrismaTransaction = Prisma.TransactionClient;

/**
 * Owner memutuskan pengajuan Counter-Offer (Negosiasi Tarif) dari Capster:
 * - ACCEPT: menetapkan Booking.agreedPayAmount = proposedPayAmount (tanpa mengubah Shift.payAmount),
 *   lalu melanjutkan ke AWAITING_PAYMENT (jika escrow aktif) atau ACCEPTED (jika non-escrow / ada Escrow Rollover).
 * - REJECT: mengubah counterOfferStatus = REJECTED, agreedPayAmount = null (booking tetap PENDING
 *   sehingga capster dapat lanjut dengan tarif standar atau membatalkan lamaran).
 */
export async function decideCounterOffer(
  params: {
    bookingId: string;
    shopId: string;
    decision: "ACCEPT" | "REJECT";
    requireEscrow?: boolean;
  },
  tx?: PrismaTransaction
) {
  const parsed = decideCounterOfferSchema.safeParse({
    bookingId: params.bookingId,
    decision: params.decision,
  });
  if (!parsed.success) {
    throw new DomainError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message || "Data keputusan negosiasi tidak valid."
    );
  }

  const execute = async (client: PrismaTransaction) => {
    const useEscrow = isEscrowEnabled(params.requireEscrow);

    const booking = await client.booking.findUnique({
      where: { id: params.bookingId },
      include: {
        shift: {
          include: {
            shop: { select: { userId: true } },
          },
        },
        capster: {
          include: {
            user: { select: { id: true, name: true } },
          },
        },
      },
    });

    if (!booking) {
      throw new DomainError("NOT_FOUND", "Lamaran tidak ditemukan.");
    }

    const lockedShifts = await client.$queryRaw<{ id: string }[]>`
      SELECT id FROM "Shift" WHERE id = ${booking.shiftId} FOR UPDATE
    `;
    if (!lockedShifts || lockedShifts.length === 0) {
      throw new DomainError("NOT_FOUND", "Shift tidak ditemukan.");
    }

    const lockedShift = await client.shift.findUnique({
      where: { id: booking.shiftId },
    });
    if (!lockedShift) {
      throw new DomainError("NOT_FOUND", "Shift tidak ditemukan.");
    }

    if (lockedShift.shopId !== params.shopId) {
      throw new DomainError("NOT_OWNER", "Anda tidak berhak mengelola negosiasi ini.");
    }

    if (
      booking.counterOfferStatus !== "PENDING" ||
      booking.proposedPayAmount === null
    ) {
      throw new DomainError(
        "INVALID_STATUS",
        "Tidak ada pengajuan negosiasi tarif yang menunggu keputusan."
      );
    }

    if (booking.status !== "PENDING" && booking.status !== "INVITED") {
      throw new DomainError(
        "INVALID_STATUS",
        "Negosiasi hanya dapat diputuskan saat status lamaran masih aktif."
      );
    }

    if (params.decision === "REJECT") {
      await client.booking.update({
        where: { id: booking.id },
        data: {
          counterOfferStatus: "REJECTED",
          agreedPayAmount: null,
        },
      });

      await createNotification(client, {
        userId: booking.capster.userId,
        type: "COUNTER_OFFER_DECIDED",
        data: {
          shiftId: lockedShift.id,
          bookingId: booking.id,
          shiftTitle: lockedShift.title,
          decision: "REJECTED",
          amount: booking.proposedPayAmount,
        },
      });

      return {
        id: booking.id,
        status: booking.status,
        counterOfferStatus: "REJECTED" as const,
        agreedPayAmount: null,
      };
    }

    // ACCEPT
    if (lockedShift.status !== "OPEN") {
      throw new DomainError(
        "QUOTA_FULL",
        "Shift sudah tidak membuka lamaran atau kuota sudah penuh."
      );
    }

    const now = new Date();
    if (new Date(lockedShift.startAt) <= now || new Date(lockedShift.endAt) <= now) {
      throw new DomainError(
        "SHIFT_ENDED",
        "Shift sudah lewat dan tidak dapat menerima pelamar lagi."
      );
    }

    const reservedCount = await client.booking.count({
      where: {
        shiftId: lockedShift.id,
        status: { in: ["ACCEPTED", "AWAITING_PAYMENT"] },
      },
    });
    if (reservedCount >= lockedShift.capsterCount) {
      await syncShiftStatus(client, lockedShift.id);
      throw new DomainError("QUOTA_FULL", "Kuota shift sudah penuh.");
    }

    const overlapping = await client.booking.findFirst({
      where: {
        capsterId: booking.capsterId,
        status: { in: ["ACCEPTED", "AWAITING_PAYMENT"] },
        id: { not: booking.id },
        shift: {
          startAt: { lt: lockedShift.endAt },
          endAt: { gt: lockedShift.startAt },
        },
      },
      select: { id: true },
    });
    if (overlapping) {
      throw new DomainError(
        "INVALID_STATUS",
        "Capster sudah punya shift di jam yang sama pada barbershop lain."
      );
    }

    const hasHeldEscrow = Boolean(
      lockedShift.heldPaymentOrderId && lockedShift.escrowCreditAmount > 0
    );
    if (hasHeldEscrow && booking.proposedPayAmount > lockedShift.escrowCreditAmount) {
      throw new DomainError(
        "VALIDATION_ERROR",
        "Nominal negosiasi melebihi dana escrow pengganti yang tersedia pada shift ini."
      );
    }

    const targetStatus = useEscrow && !hasHeldEscrow ? "AWAITING_PAYMENT" : "ACCEPTED";
    assertBookingTransition(booking.status, targetStatus);

    await client.booking.update({
      where: { id: booking.id },
      data: {
        counterOfferStatus: "ACCEPTED",
        agreedPayAmount: booking.proposedPayAmount,
        status: targetStatus,
      },
    });

    if (hasHeldEscrow && lockedShift.heldPaymentOrderId) {
      const heldOrder = await client.paymentOrder.findUnique({
        where: { id: lockedShift.heldPaymentOrderId },
      });
      if (heldOrder && heldOrder.status === "PAID") {
        const oldBookingId = heldOrder.bookingId;
        await client.paymentOrder.update({
          where: { id: heldOrder.id },
          data: { bookingId: booking.id },
        });
        await client.transaction.updateMany({
          where: { bookingId: oldBookingId, status: "ESCROWED" },
          data: {
            bookingId: booking.id,
            userId: booking.capster.userId,
          },
        });
        await client.shift.update({
          where: { id: lockedShift.id },
          data: {
            heldPaymentOrderId: null,
            escrowCreditAmount: 0,
          },
        });

        await createNotification(client, {
          userId: booking.shift.shop.userId,
          type: "ESCROW_ROLLOVER_APPLIED",
          data: {
            shiftId: lockedShift.id,
            bookingId: booking.id,
            shiftTitle: lockedShift.title,
            actorName: booking.capster.user.name,
            amount: heldOrder.shiftAmount,
          },
        });
      }
    } else if (useEscrow) {
      await createNotification(client, {
        userId: booking.shift.shop.userId,
        type: "PAYMENT_REQUIRED",
        data: {
          shiftId: lockedShift.id,
          bookingId: booking.id,
          shiftTitle: lockedShift.title,
          actorName: booking.capster.user.name,
        },
      });
    }

    await createNotification(client, {
      userId: booking.capster.userId,
      type: "COUNTER_OFFER_DECIDED",
      data: {
        shiftId: lockedShift.id,
        bookingId: booking.id,
        shiftTitle: lockedShift.title,
        decision: "ACCEPTED",
        amount: booking.proposedPayAmount,
      },
    });

    await syncShiftStatus(client, lockedShift.id);
    await recalculateCapsterReliability(booking.capsterId, client);

    return {
      id: booking.id,
      status: targetStatus,
      counterOfferStatus: "ACCEPTED" as const,
      agreedPayAmount: booking.proposedPayAmount,
    };
  };

  if (tx) {
    return await execute(tx);
  }
  return await prisma.$transaction(execute);
}

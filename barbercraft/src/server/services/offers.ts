import { prisma } from "@/lib/prisma";
import { DomainError } from "../errors";
import { assertBookingTransition } from "../lifecycle";
import { createNotification } from "./notifications";
import { recalculateCapsterReliability } from "./reliability";
import { isEscrowEnabled } from "./payments";
import { validateCounterOfferAgainstShift } from "@/lib/validations/negotiation";
import { sanitizeBookingMessage } from "@/lib/security/chat-sanitizer";
import { isCounterOfferAllowed } from "@/lib/env";
import {
  checkCapsterAvailabilityForDate,
  type CapsterUnavailableReason,
} from "@/lib/availability";

export interface InvitableShiftWithAvailability {
  id: string;
  title: string;
  date: string;
  startAt: string;
  endAt: string;
  payAmount: number;
  isAvailableOnDate: boolean;
  unavailableReason: CapsterUnavailableReason;
  wibDate: string;
  wibDayOfWeek: number;
}

export async function getInvitableShiftsWithAvailability(params: {
  barberProfileId: string;
  capsterProfileId: string;
  now?: Date;
}): Promise<InvitableShiftWithAvailability[]> {
  const now = params.now ?? new Date();

  const [capster, rawShifts] = await Promise.all([
    prisma.capsterProfile.findUnique({
      where: { id: params.capsterProfileId },
      select: {
        id: true,
        availableDays: true,
        blackoutDates: true,
      },
    }),
    prisma.shift.findMany({
      where: {
        shopId: params.barberProfileId,
        status: "OPEN",
        startAt: { gt: now },
      },
      orderBy: { startAt: "asc" },
      select: {
        id: true,
        title: true,
        date: true,
        startAt: true,
        endAt: true,
        payAmount: true,
        capsterCount: true,
        bookings: {
          where: { status: { in: ["INVITED", "PENDING", "ACCEPTED"] } },
          select: { capsterId: true, status: true },
        },
      },
    }),
  ]);

  if (!capster) {
    throw new DomainError("NOT_FOUND", "Profil capster tidak ditemukan.");
  }

  return rawShifts
    .filter((s) => {
      const acceptedCount = s.bookings.filter((b) => b.status === "ACCEPTED").length;
      const alreadyActive = s.bookings.some((b) => b.capsterId === capster.id);
      return acceptedCount < s.capsterCount && !alreadyActive;
    })
    .map((s) => {
      const evaluation = checkCapsterAvailabilityForDate(capster, s.startAt);
      return {
        id: s.id,
        title: s.title,
        date: s.date.toISOString(),
        startAt: s.startAt.toISOString(),
        endAt: s.endAt.toISOString(),
        payAmount: s.payAmount,
        isAvailableOnDate: evaluation.isAvailableOnDate,
        unavailableReason: evaluation.reason,
        wibDate: evaluation.wibDate,
        wibDayOfWeek: evaluation.wibDayOfWeek,
      };
    });
}

export async function inviteCapsterToShift(params: {
  ownerUserId: string;
  barberProfileId: string;
  shiftId: string;
  capsterProfileId: string;
  notes?: string;
}) {
  const now = new Date();

  return prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "Shift" WHERE id = ${params.shiftId} FOR UPDATE
    `;
    if (!locked || locked.length === 0) {
      throw new DomainError("NOT_FOUND", "Shift tidak ditemukan.");
    }

    const shift = await tx.shift.findUnique({
      where: { id: params.shiftId },
      include: {
        shop: { select: { id: true, shopName: true, userId: true } },
        bookings: {
          where: { status: "ACCEPTED" },
          select: { id: true },
        },
      },
    });

    if (!shift || shift.shopId !== params.barberProfileId) {
      throw new DomainError("FORBIDDEN", "Anda tidak berhak menawari shift ini.");
    }
    if (shift.status !== "OPEN") {
      throw new DomainError("INVALID_STATUS", "Shift tidak lagi berstatus OPEN.");
    }
    if (shift.startAt <= now) {
      throw new DomainError("INVALID_STATUS", "Waktu mulai shift sudah lewat.");
    }
    if (shift.bookings.length >= shift.capsterCount) {
      throw new DomainError("QUOTA_FULL", "Kuota kursi shift sudah penuh.");
    }

    const capster = await tx.capsterProfile.findUnique({
      where: { id: params.capsterProfileId },
      include: {
        user: { select: { id: true, name: true, suspendedAt: true } },
      },
    });

    if (!capster || capster.user.suspendedAt !== null) {
      throw new DomainError("NOT_FOUND", "Profil capster tidak ditemukan atau sedang ditangguhkan.");
    }
    if (!capster.isProfileVisible) {
      throw new DomainError("FORBIDDEN", "Profil capster sedang disembunyikan dari direktori.");
    }

    const existing = await tx.booking.findUnique({
      where: {
        shiftId_capsterId: {
          shiftId: params.shiftId,
          capsterId: params.capsterProfileId,
        },
      },
    });

    if (
      existing &&
      (existing.status === "INVITED" ||
        existing.status === "PENDING" ||
        existing.status === "ACCEPTED")
    ) {
      throw new DomainError(
        "INVALID_STATUS",
        "Capster ini sudah memiliki tawaran atau lamaran aktif pada shift ini."
      );
    }

    const booking = existing
      ? await tx.booking.update({
          where: { id: existing.id },
          data: {
            status: "INVITED",
            notes: params.notes?.trim() || null,
            cancelReason: null,
            cancelledAt: null,
            cancelledBy: null,
            invitedAt: now,
            respondedAt: null,
          },
        })
      : await tx.booking.create({
          data: {
            shiftId: params.shiftId,
            capsterId: params.capsterProfileId,
            status: "INVITED",
            notes: params.notes?.trim() || null,
            invitedAt: now,
            respondedAt: null,
          },
        });

    await createNotification(tx, {
      userId: capster.user.id,
      type: "SHIFT_INVITATION",
      data: {
        shiftId: shift.id,
        bookingId: booking.id,
        shiftTitle: shift.title,
        actorName: shift.shop.shopName,
      },
    });

    return booking;
  });
}

export async function respondToShiftOffer(params: {
  capsterUserId: string;
  capsterProfileId: string;
  bookingId: string;
  action: "ACCEPT" | "REJECT";
  requireEscrow?: boolean;
  proposedPayAmount?: number | null;
  counterOfferReason?: string | null;
}) {
  const now = new Date();
  const useEscrow = isEscrowEnabled(params.requireEscrow);

  return prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id: params.bookingId },
      include: {
        capster: {
          include: { user: { select: { id: true, name: true } } },
        },
      },
    });

    if (!booking || booking.capsterId !== params.capsterProfileId) {
      throw new DomainError("NOT_FOUND", "Tawaran shift tidak ditemukan.");
    }
    if (booking.status !== "INVITED") {
      throw new DomainError("INVALID_STATUS", "Tawaran shift ini sudah tidak aktif.");
    }

    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "Shift" WHERE id = ${booking.shiftId} FOR UPDATE
    `;
    if (!locked || locked.length === 0) {
      throw new DomainError("NOT_FOUND", "Shift tidak ditemukan.");
    }

    const shift = await tx.shift.findUnique({
      where: { id: booking.shiftId },
      include: {
        shop: { select: { userId: true, shopName: true } },
        bookings: {
          where: { status: { in: ["ACCEPTED", "AWAITING_PAYMENT", "PENDING", "INVITED"] } },
          include: {
            capster: { select: { userId: true } },
          },
        },
      },
    });

    if (!shift) {
      throw new DomainError("NOT_FOUND", "Shift tidak ditemukan.");
    }

    if (params.action === "REJECT") {
      assertBookingTransition(booking.status, "REJECTED");
      const updated = await tx.booking.update({
        where: { id: booking.id },
        data: { status: "REJECTED", respondedAt: now },
      });

      await createNotification(tx, {
        userId: shift.shop.userId,
        type: "SHIFT_INVITATION_REJECTED",
        data: {
          shiftId: shift.id,
          bookingId: booking.id,
          shiftTitle: shift.title,
          actorName: booking.capster.user.name,
        },
      });

      return updated;
    }

    // ACCEPT
    if (shift.status !== "OPEN") {
      throw new DomainError("INVALID_STATUS", "Shift sudah tidak tersedia.");
    }
    if (shift.startAt <= now) {
      throw new DomainError("INVALID_STATUS", "Waktu mulai shift sudah lewat.");
    }

    const reservedCount = shift.bookings.filter(
      (b) => b.status === "ACCEPTED" || b.status === "AWAITING_PAYMENT"
    ).length;
    if (reservedCount >= shift.capsterCount) {
      throw new DomainError("QUOTA_FULL", "Kuota kursi shift sudah penuh.");
    }

    // Anti-bentrok jadwal dengan booking ACCEPTED / AWAITING_PAYMENT lain milik capster
    const conflicting = await tx.booking.findFirst({
      where: {
        capsterId: params.capsterProfileId,
        status: { in: ["ACCEPTED", "AWAITING_PAYMENT"] },
        id: { not: booking.id },
        shift: {
          startAt: { lt: shift.endAt },
          endAt: { gt: shift.startAt },
        },
      },
      select: { id: true },
    });

    if (conflicting) {
      throw new DomainError(
        "INVALID_STATUS",
        "Anda sudah memiliki shift lain yang diterima pada jam yang bertabrakan."
      );
    }

    // Jika Capster mengajukan negosiasi tarif saat merespons tawaran INVITED -> transisi ke PENDING
    if (params.proposedPayAmount !== undefined && params.proposedPayAmount !== null) {
      if (!isCounterOfferAllowed()) {
        throw new DomainError(
          "FORBIDDEN",
          "Negosiasi tarif tidak diaktifkan untuk shift Raapid Barbershop."
        );
      }
      validateCounterOfferAgainstShift({
        proposedPayAmount: params.proposedPayAmount,
        basePayAmount: shift.payAmount,
        heldPaymentOrderId: shift.heldPaymentOrderId,
        escrowCreditAmount: shift.escrowCreditAmount,
      });
      const trimmedReason = params.counterOfferReason?.trim() || "";
      if (trimmedReason.length > 200) {
        throw new DomainError("VALIDATION_ERROR", "Alasan negosiasi maksimal 200 karakter.");
      }
      const sanitizedReason =
        trimmedReason.length > 0
          ? sanitizeBookingMessage(trimmedReason, "PENDING").body
          : null;

      assertBookingTransition(booking.status, "PENDING");
      const countered = await tx.booking.update({
        where: { id: booking.id },
        data: {
          status: "PENDING",
          respondedAt: now,
          proposedPayAmount: params.proposedPayAmount,
          counterOfferReason: sanitizedReason,
          counterOfferStatus: "PENDING",
        },
      });

      await createNotification(tx, {
        userId: shift.shop.userId,
        type: "COUNTER_OFFER_SUBMITTED",
        data: {
          shiftId: shift.id,
          bookingId: booking.id,
          shiftTitle: shift.title,
          actorName: booking.capster.user.name,
          amount: params.proposedPayAmount,
        },
      });

      return countered;
    }

    const hasHeldEscrow = Boolean(
      shift.heldPaymentOrderId && shift.escrowCreditAmount > 0
    );
    const targetStatus = useEscrow && !hasHeldEscrow ? "AWAITING_PAYMENT" : "ACCEPTED";
    assertBookingTransition(booking.status, targetStatus);
    const updated = await tx.booking.update({
      where: { id: booking.id },
      data: { status: targetStatus, respondedAt: now },
    });

    await recalculateCapsterReliability(params.capsterProfileId, tx);

    if (hasHeldEscrow && shift.heldPaymentOrderId) {
      const heldOrder = await tx.paymentOrder.findUnique({
        where: { id: shift.heldPaymentOrderId },
      });
      if (heldOrder && heldOrder.status === "PAID") {
        const oldBookingId = heldOrder.bookingId;
        await tx.paymentOrder.update({
          where: { id: heldOrder.id },
          data: { bookingId: booking.id },
        });
        await tx.transaction.updateMany({
          where: { bookingId: oldBookingId, status: "ESCROWED" },
          data: {
            bookingId: booking.id,
            userId: booking.capster.user.id,
          },
        });
        await tx.shift.update({
          where: { id: shift.id },
          data: {
            heldPaymentOrderId: null,
            escrowCreditAmount: 0,
          },
        });
        await createNotification(tx, {
          userId: shift.shop.userId,
          type: "ESCROW_ROLLOVER_APPLIED",
          data: {
            shiftId: shift.id,
            bookingId: booking.id,
            shiftTitle: shift.title,
            actorName: booking.capster.user.name,
            amount: heldOrder.shiftAmount,
          },
        });
      }
    } else if (useEscrow) {
      await createNotification(tx, {
        userId: shift.shop.userId,
        type: "PAYMENT_REQUIRED",
        data: {
          shiftId: shift.id,
          bookingId: booking.id,
          shiftTitle: shift.title,
          actorName: booking.capster.user.name,
        },
      });
      return updated;
    }

    await createNotification(tx, {
      userId: shift.shop.userId,
      type: "SHIFT_INVITATION_ACCEPTED",
      data: {
        shiftId: shift.id,
        bookingId: booking.id,
        shiftTitle: shift.title,
        actorName: booking.capster.user.name,
      },
    });

    // Jika kuota penuh setelah diterima, ubah shift -> BOOKED dan batalkan sisa PENDING/INVITED
    if (reservedCount + 1 >= shift.capsterCount) {
      await tx.shift.update({
        where: { id: shift.id },
        data: { status: "BOOKED" },
      });

      const remaining = shift.bookings.filter(
        (b) =>
          b.id !== booking.id &&
          (b.status === "PENDING" || b.status === "INVITED")
      );

      if (remaining.length > 0) {
        await tx.booking.updateMany({
          where: { id: { in: remaining.map((r) => r.id) } },
          data: {
            status: "CANCELLED",
            cancelledBy: "SYSTEM",
            cancelledAt: now,
            cancelReason: "Kuota shift telah terisi.",
          },
        });

        for (const rem of remaining) {
          await createNotification(tx, {
            userId: rem.capster.userId,
            type:
              rem.status === "INVITED"
                ? "SHIFT_INVITATION_CANCELLED"
                : "APPLICANT_REJECTED",
            data: {
              shiftId: shift.id,
              bookingId: rem.id,
              shiftTitle: shift.title,
              actorName: shift.shop.shopName,
            },
          });
        }
      }
    }

    return updated;
  });
}

export async function cancelShiftOffer(params: {
  ownerUserId: string;
  barberProfileId: string;
  bookingId: string;
}) {
  const now = new Date();

  return prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id: params.bookingId },
      include: {
        shift: {
          include: { shop: { select: { id: true, shopName: true } } },
        },
        capster: { select: { userId: true } },
      },
    });

    if (!booking || booking.shift.shopId !== params.barberProfileId) {
      throw new DomainError("FORBIDDEN", "Anda tidak berhak membatalkan tawaran ini.");
    }
    if (booking.status !== "INVITED") {
      throw new DomainError("INVALID_STATUS", "Hanya tawaran berstatus INVITED yang dapat dibatalkan.");
    }

    assertBookingTransition(booking.status, "CANCELLED");
    const updated = await tx.booking.update({
      where: { id: booking.id },
      data: {
        status: "CANCELLED",
        cancelledBy: "OWNER",
        cancelledAt: now,
        cancelReason: "Tawaran dibatalkan oleh pemilik barbershop.",
      },
    });

    await createNotification(tx, {
      userId: booking.capster.userId,
      type: "SHIFT_INVITATION_CANCELLED",
      data: {
        shiftId: booking.shift.id,
        bookingId: booking.id,
        shiftTitle: booking.shift.title,
        actorName: booking.shift.shop.shopName,
      },
    });

    return updated;
  });
}


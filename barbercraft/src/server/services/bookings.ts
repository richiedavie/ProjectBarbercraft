import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { DomainError } from "../errors";
import { syncShiftStatus } from "./shifts";
import { assertBookingTransition } from "../lifecycle";
import { createNotification } from "./notifications";
import { recordEarning } from "./wallet";
import { recalculateCapsterReliability } from "./reliability";
import { validateCounterOfferAgainstShift } from "@/lib/validations/negotiation";
import { sanitizeBookingMessage } from "@/lib/security/chat-sanitizer";
import { isCounterOfferAllowed } from "@/lib/env";
import { emitRealtimeEvent } from "@/server/realtime/event-bus";

export type PrismaTransaction = Prisma.TransactionClient;

export interface ApplyShiftParams {
  shiftId: string;
  capsterProfileId: string;
  proposedPayAmount?: number | null;
  counterOfferReason?: string | null;
}

/**
 * Mendaftar / melamar ke Shift:
 * - Kunci baris Shift dengan SELECT id FROM "Shift" WHERE id = $1 FOR UPDATE
 * - Validasi shift masih OPEN dan belum lewat waktu (startAt/endAt)
 * - Jika capster pernah membatalkan sendiri (cancelledBy === 'CAPSTER'), boleh melamar lagi (kembalikan ke PENDING, kosongkan cancelReason, cancelledAt, cancelledBy)
 * - Jika sebelumnya REJECTED atau dibatalkan oleh OWNER atau SYSTEM, tolak lamaran ulang
 * - Cegah overlap dengan shift ACCEPTED lainnya
 */
export async function applyShift(
  params: ApplyShiftParams,
  tx?: PrismaTransaction
) {
  let realtimeContext: {
    ownerUserId: string;
    capsterUserId: string;
    bookingId: string;
  } | null = null;

  const execute = async (client: PrismaTransaction) => {
    const { shiftId, capsterProfileId, proposedPayAmount, counterOfferReason } = params;

    // 1. Kunci baris shift
    const locked = await client.$queryRaw<{ id: string }[]>`
      SELECT id FROM "Shift" WHERE id = ${shiftId} FOR UPDATE
    `;
    if (!locked || locked.length === 0) {
      throw new DomainError("NOT_FOUND", "Shift tidak ditemukan.");
    }

    const shift = await client.shift.findUnique({
      where: { id: shiftId },
      include: {
        shop: {
          select: {
            userId: true,
            user: { select: { suspendedAt: true } },
          },
        },
        bookings: {
          where: { status: "ACCEPTED" },
        },
      },
    });

    if (!shift) {
      throw new DomainError("NOT_FOUND", "Shift tidak ditemukan.");
    }

    if (shift.shop.user?.suspendedAt) {
      throw new DomainError(
        "INVALID_STATUS",
        "Pemilik barbershop sedang dalam penangguhan. Shift tidak dapat dilamar."
      );
    }

    if (shift.status !== "OPEN") {
      throw new DomainError("QUOTA_FULL", "Shift sudah tidak membuka lamaran atau kuota sudah penuh.");
    }

    const now = new Date();
    if (new Date(shift.startAt) <= now || new Date(shift.endAt) <= now) {
      throw new DomainError("SHIFT_ENDED", "Shift ini sudah melewati batas waktu pendaftaran.");
    }

    if (shift.bookings.length >= shift.capsterCount) {
      throw new DomainError("QUOTA_FULL", "Kuota shift ini sudah terpenuhi.");
    }

    let hasCounterOffer = false;
    let sanitizedCounterReason: string | null = null;
    if (proposedPayAmount !== undefined && proposedPayAmount !== null) {
      if (!isCounterOfferAllowed()) {
        throw new DomainError(
          "FORBIDDEN",
          "Negosiasi tarif tidak diaktifkan untuk shift Raapid Barbershop."
        );
      }
      validateCounterOfferAgainstShift({
        proposedPayAmount,
        basePayAmount: shift.payAmount,
      });
      hasCounterOffer = true;
      const trimmedReason = counterOfferReason?.trim() || "";
      if (trimmedReason.length > 0) {
        if (trimmedReason.length > 200) {
          throw new DomainError("VALIDATION_ERROR", "Alasan negosiasi maksimal 200 karakter.");
        }
        sanitizedCounterReason = sanitizeBookingMessage(trimmedReason, "PENDING").body;
      }
    }

    const existingBooking = await client.booking.findUnique({
      where: {
        shiftId_capsterId: {
          shiftId,
          capsterId: capsterProfileId,
        },
      },
    });

    if (existingBooking) {
      if (existingBooking.status === "PENDING") {
        throw new DomainError("ALREADY_APPLIED", "Anda sudah mengajukan lamaran untuk shift ini.");
      }
      if (existingBooking.status === "ACCEPTED") {
        throw new DomainError("ALREADY_PROCESSED", "Lamaran Anda untuk shift ini sudah diterima.");
      }
      if (existingBooking.status === "COMPLETED") {
        throw new DomainError("ALREADY_PROCESSED", "Shift ini sudah selesai dikerjakan.");
      }

      // Aturan Lamar Ulang:
      // Capster yang REJECTED atau dibatalkan oleh OWNER atau SYSTEM tidak boleh melamar lagi ke shift yang sama.
      if (
        existingBooking.status === "REJECTED" ||
        existingBooking.cancelledBy === "OWNER" ||
        existingBooking.cancelledBy === "SYSTEM"
      ) {
        throw new DomainError(
          "FORBIDDEN",
          "Anda tidak dapat melamar kembali ke shift ini setelah lamaran ditolak atau dibatalkan oleh pemilik/sistem."
        );
      }

      // Capster yang membatalkan sendiri (cancelledBy CAPSTER) boleh melamar lagi
      if (existingBooking.status === "CANCELLED" && existingBooking.cancelledBy === "CAPSTER") {
        assertBookingTransition("CANCELLED", "PENDING");
        const updated = await client.booking.update({
          where: { id: existingBooking.id },
          data: {
            status: "PENDING",
            cancelReason: null,
            cancelledAt: null,
            cancelledBy: null,
            proposedPayAmount: hasCounterOffer ? proposedPayAmount! : null,
            counterOfferReason: hasCounterOffer ? sanitizedCounterReason : null,
            counterOfferStatus: hasCounterOffer ? "PENDING" : "NONE",
            agreedPayAmount: null,
          },
        });

        // Ambil nama capster untuk notifikasi owner
        const capsterUser = await client.capsterProfile.findUnique({
          where: { id: capsterProfileId },
          select: { userId: true, user: { select: { name: true } } },
        });

        await createNotification(client, {
          userId: shift.shop.userId,
          type: hasCounterOffer ? "COUNTER_OFFER_SUBMITTED" : "APPLICANT_NEW",
          data: {
            shiftTitle: shift.title,
            actorName: capsterUser?.user.name,
            shiftId: shift.id,
            bookingId: existingBooking.id,
            ...(hasCounterOffer ? { amount: proposedPayAmount! } : {}),
          },
        });

        if (capsterUser) {
          realtimeContext = {
            ownerUserId: shift.shop.userId,
            capsterUserId: capsterUser.userId,
            bookingId: existingBooking.id,
          };
        }

        return updated;
      }

      throw new DomainError("FORBIDDEN", "Status lamaran saat ini tidak mengizinkan pendaftaran ulang.");
    }

    // Validasi tabrakan jadwal dengan shift ACCEPTED lainnya
    const overlapping = await client.booking.findFirst({
      where: {
        capsterId: capsterProfileId,
        status: "ACCEPTED",
        shift: {
          startAt: { lt: shift.endAt },
          endAt: { gt: shift.startAt },
        },
      },
    });

    if (overlapping) {
      throw new DomainError("INVALID_STATUS", "Anda sudah memiliki shift yang diterima di rentang waktu yang sama.");
    }

    const newBooking = await client.booking.create({
      data: {
        shiftId,
        capsterId: capsterProfileId,
        status: "PENDING",
        proposedPayAmount: hasCounterOffer ? proposedPayAmount! : null,
        counterOfferReason: hasCounterOffer ? sanitizedCounterReason : null,
        counterOfferStatus: hasCounterOffer ? "PENDING" : "NONE",
      },
    });

    // Ambil nama capster untuk notifikasi owner
    const capsterUser = await client.capsterProfile.findUnique({
      where: { id: capsterProfileId },
      select: { userId: true, user: { select: { name: true } } },
    });

    await createNotification(client, {
      userId: shift.shop.userId,
      type: hasCounterOffer ? "COUNTER_OFFER_SUBMITTED" : "APPLICANT_NEW",
      data: {
        shiftTitle: shift.title,
        actorName: capsterUser?.user.name,
        shiftId: shift.id,
        bookingId: newBooking.id,
        ...(hasCounterOffer ? { amount: proposedPayAmount! } : {}),
      },
    });

    await syncShiftStatus(client, shiftId);
    if (capsterUser) {
      realtimeContext = {
        ownerUserId: shift.shop.userId,
        capsterUserId: capsterUser.userId,
        bookingId: newBooking.id,
      };
    }
    return newBooking;
  };

  if (tx) {
    return await execute(tx);
  } else {
    const result = await prisma.$transaction(execute);
    const ctx = realtimeContext as {
      ownerUserId: string;
      capsterUserId: string;
      bookingId: string;
    } | null;
    if (ctx) {
      const userIds = [ctx.ownerUserId, ctx.capsterUserId];
      emitRealtimeEvent({
        topic: "BOOKING_UPDATED",
        userIds,
        roles: ["ADMIN"],
        bookingId: ctx.bookingId,
        shiftId: params.shiftId,
      });
      emitRealtimeEvent({
        topic: "NOTIFICATION_UPDATED",
        userIds,
        roles: ["ADMIN"],
        bookingId: ctx.bookingId,
        shiftId: params.shiftId,
      });
    }
    return result;
  }
}

export interface CancelBookingByCapsterParams {
  bookingId: string;
  capsterProfileId: string;
  reason?: string;
}

/**
 * Pembatalan booking oleh Capster:
 * - Kunci baris shift dengan SELECT id FROM "Shift" WHERE id = $1 FOR UPDATE
 * - PENDING: tidak butuh alasan
 * - ACCEPTED: wajib alasan (5 - 200 karakter)
 * - startAt shift belum lewat
 * - Panggil syncShiftStatus di akhir transaksi
 */
export async function cancelBookingByCapster(
  params: CancelBookingByCapsterParams,
  tx?: PrismaTransaction
) {
  let realtimeContext: {
    ownerUserId: string;
    capsterUserId: string;
    shiftId: string;
  } | null = null;

  const execute = async (client: PrismaTransaction) => {
    const { bookingId, capsterProfileId, reason } = params;

    const booking = await client.booking.findUnique({
      where: { id: bookingId },
      include: {
        paymentOrder: true,
        transaction: true,
        shift: {
          include: {
            shop: { select: { userId: true } },
          },
        },
        capster: {
          include: {
            user: { select: { name: true } },
          },
        },
      },
    });

    if (!booking) {
      throw new DomainError("NOT_FOUND", "Lamaran tidak ditemukan.");
    }

    if (booking.capsterId !== capsterProfileId) {
      throw new DomainError("FORBIDDEN", "Anda tidak berhak membatalkan lamaran ini.");
    }

    // 1. Kunci baris shift
    await client.$queryRaw<{ id: string }[]>`
      SELECT id FROM "Shift" WHERE id = ${booking.shiftId} FOR UPDATE
    `;

    // 2. Cek waktu startAt shift
    const now = new Date();
    if (new Date(booking.shift.startAt) <= now) {
      throw new DomainError(
        "INVALID_STATUS",
        "Pembatalan ditolak karena waktu shift sudah dimulai atau telah lewat."
      );
    }

    // 3. Validasi transisi dan alasan
    assertBookingTransition(booking.status, "CANCELLED");

    let cancelReason: string | null = null;
    if (booking.status === "ACCEPTED") {
      const trimmedReason = reason?.trim() || "";
      if (trimmedReason.length < 5 || trimmedReason.length > 200) {
        throw new DomainError(
          "VALIDATION_ERROR",
          "Alasan pembatalan shift yang sudah diterima wajib diisi antara 5 hingga 200 karakter."
        );
      }
      cancelReason = trimmedReason;
    }

    const updated = await client.booking.update({
      where: { id: bookingId },
      data: {
        status: "CANCELLED",
        cancelReason,
        cancelledAt: new Date(),
        cancelledBy: "CAPSTER",
      },
    });

    // Notifikasi untuk Owner bahwa capster membatalkan
    await createNotification(client, {
      userId: booking.shift.shop.userId,
      type: "BOOKING_CANCELLED",
      data: {
        shiftTitle: booking.shift.title,
        actorName: booking.capster.user.name,
        shiftId: booking.shiftId,
        bookingId: booking.id,
      },
    });

    // Sinkronisasi status shift (bisa kembali dari BOOKED ke OPEN)
    await syncShiftStatus(client, booking.shiftId);
    await recalculateCapsterReliability(booking.capsterId, client);

    realtimeContext = {
      ownerUserId: booking.shift.shop.userId,
      capsterUserId: booking.capster.userId,
      shiftId: booking.shiftId,
    };

    return updated;
  };

  if (tx) {
    return await execute(tx);
  } else {
    const result = await prisma.$transaction(execute);
    const ctx = realtimeContext as {
      ownerUserId: string;
      capsterUserId: string;
      shiftId: string;
    } | null;
    if (ctx) {
      const userIds = [ctx.ownerUserId, ctx.capsterUserId];
      emitRealtimeEvent({
        topic: "BOOKING_UPDATED",
        userIds,
        roles: ["ADMIN"],
        bookingId: params.bookingId,
        shiftId: ctx.shiftId,
      });
      emitRealtimeEvent({
        topic: "NOTIFICATION_UPDATED",
        userIds,
        roles: ["ADMIN"],
        bookingId: params.bookingId,
        shiftId: ctx.shiftId,
      });
      emitRealtimeEvent({
        topic: "SHIFT_UPDATED",
        roles: ["CAPSTER", "OWNER", "ADMIN"],
        shiftId: ctx.shiftId,
      });
    }
    return result;
  }
}

export interface CancelBookingByOwnerParams {
  bookingId: string;
  ownerUserId: string;
  reason: string;
}

/**
 * Pembatalan booking ACCEPTED oleh Owner:
 * - Kunci baris shift dengan SELECT id FROM "Shift" WHERE id = $1 FOR UPDATE
 * - Wajib alasan (5 - 200 karakter)
 * - startAt shift belum lewat
 * - Panggil syncShiftStatus di akhir transaksi
 */
export async function cancelBookingByOwner(
  params: CancelBookingByOwnerParams,
  tx?: PrismaTransaction
) {
  let realtimeContext: {
    ownerUserId: string;
    capsterUserId: string;
    shiftId: string;
  } | null = null;

  const execute = async (client: PrismaTransaction) => {
    const { bookingId, ownerUserId, reason } = params;
    const trimmedReason = reason?.trim() || "";

    if (trimmedReason.length < 5 || trimmedReason.length > 200) {
      throw new DomainError(
        "VALIDATION_ERROR",
        "Alasan pembatalan capster wajib diisi antara 5 hingga 200 karakter."
      );
    }

    const booking = await client.booking.findUnique({
      where: { id: bookingId },
      include: {
        shift: {
          include: {
            shop: { select: { userId: true } },
          },
        },
        capster: { select: { userId: true } },
      },
    });

    if (!booking) {
      throw new DomainError("NOT_FOUND", "Booking tidak ditemukan.");
    }

    if (booking.shift.shop.userId !== ownerUserId) {
      throw new DomainError("NOT_OWNER", "Anda tidak berhak membatalkan booking ini.");
    }

    // 1. Kunci baris shift
    await client.$queryRaw<{ id: string }[]>`
      SELECT id FROM "Shift" WHERE id = ${booking.shiftId} FOR UPDATE
    `;

    // 2. Cek waktu startAt shift
    const now = new Date();
    if (new Date(booking.shift.startAt) <= now) {
      throw new DomainError(
        "INVALID_STATUS",
        "Pembatalan ditolak karena waktu shift sudah dimulai atau telah lewat."
      );
    }

    // 3. Status harus ACCEPTED
    if (booking.status !== "ACCEPTED") {
      throw new DomainError(
        "INVALID_STATUS",
        "Hanya booking berstatus Diterima yang dapat dibatalkan lewat tindakan ini."
      );
    }

    assertBookingTransition(booking.status, "CANCELLED");

    const updated = await client.booking.update({
      where: { id: bookingId },
      data: {
        status: "CANCELLED",
        cancelReason: trimmedReason,
        cancelledAt: new Date(),
        cancelledBy: "OWNER",
      },
    });

    // Notifikasi untuk Capster bahwa booking dibatalkan oleh Owner
    await createNotification(client, {
      userId: booking.capster.userId,
      type: "BOOKING_CANCELLED",
      data: {
        shiftTitle: booking.shift.title,
        shiftId: booking.shiftId,
        bookingId: booking.id,
      },
    });

    await syncShiftStatus(client, booking.shiftId);

    realtimeContext = {
      ownerUserId: params.ownerUserId,
      capsterUserId: booking.capster.userId,
      shiftId: booking.shiftId,
    };

    return updated;
  };

  if (tx) {
    return await execute(tx);
  } else {
    const result = await prisma.$transaction(execute);
    const ctx = realtimeContext as {
      capsterUserId: string;
      shiftId: string;
    } | null;
    if (ctx) {
      const userIds = [params.ownerUserId, ctx.capsterUserId];
      emitRealtimeEvent({
        topic: "BOOKING_UPDATED",
        userIds,
        roles: ["ADMIN"],
        bookingId: params.bookingId,
        shiftId: ctx.shiftId,
      });
      emitRealtimeEvent({
        topic: "NOTIFICATION_UPDATED",
        userIds,
        roles: ["ADMIN"],
        bookingId: params.bookingId,
        shiftId: ctx.shiftId,
      });
      emitRealtimeEvent({
        topic: "SHIFT_UPDATED",
        roles: ["CAPSTER", "OWNER", "ADMIN"],
        shiftId: ctx.shiftId,
      });
    }
    return result;
  }
}

export interface ManageApplicantParams {
  bookingId: string;
  shopId: string;
}

export async function acceptApplicant(
  params: ManageApplicantParams,
  tx?: PrismaTransaction
) {
  let realtimeContext: {
    ownerUserId: string;
    capsterUserId: string;
    shiftId: string;
  } | null = null;

  const execute = async (client: PrismaTransaction) => {
    const { bookingId, shopId } = params;

    const booking = await client.booking.findUnique({
      where: { id: bookingId },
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

    // Row-locking pada Shift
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

    if (lockedShift.shopId !== shopId) {
      throw new DomainError("NOT_OWNER", "Anda tidak berhak mengelola lamaran ini.");
    }

    const targetStatus = "ACCEPTED" as const;

    assertBookingTransition(booking.status, targetStatus);

    if (lockedShift.status !== "OPEN") {
      throw new DomainError("QUOTA_FULL", "Shift sudah tidak membuka lamaran atau kuota sudah penuh.");
    }

    const now = new Date();
    if (new Date(lockedShift.startAt) <= now || new Date(lockedShift.endAt) <= now) {
      throw new DomainError("SHIFT_ENDED", "Shift sudah lewat dan tidak dapat menerima pelamar lagi.");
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

    const overlappingBookings = await client.booking.findFirst({
      where: {
        capsterId: booking.capsterId,
        status: { in: ["ACCEPTED", "AWAITING_PAYMENT"] },
        shift: {
          startAt: { lt: lockedShift.endAt },
          endAt: { gt: lockedShift.startAt },
        },
      },
    });

    if (overlappingBookings) {
      throw new DomainError("INVALID_STATUS", "Capster sudah punya shift di jam yang sama pada barbershop lain.");
    }

    const updateResult = await client.booking.updateMany({
      where: {
        id: bookingId,
        status: "PENDING",
      },
      data: {
        status: targetStatus,
      },
    });

    if (updateResult.count === 0) {
      throw new DomainError("ALREADY_PROCESSED", "Lamaran sudah diproses atau statusnya telah berubah.");
    }

    // Notifikasi untuk Capster bahwa lamaran diterima
    await createNotification(client, {
      userId: booking.capster.userId,
      type: "APPLICANT_ACCEPTED",
      data: {
        shiftTitle: lockedShift.title,
        shiftId: lockedShift.id,
        bookingId,
      },
    });

    await syncShiftStatus(client, lockedShift.id);
    await recalculateCapsterReliability(booking.capsterId, client);

    realtimeContext = {
      ownerUserId: booking.shift.shop.userId,
      capsterUserId: booking.capster.userId,
      shiftId: lockedShift.id,
    };

    return { id: bookingId, status: targetStatus };
  };

  if (tx) {
    return await execute(tx);
  } else {
    const result = await prisma.$transaction(execute);
    const ctx = realtimeContext as {
      ownerUserId: string;
      capsterUserId: string;
      shiftId: string;
    } | null;
    if (ctx) {
      const userIds = [ctx.ownerUserId, ctx.capsterUserId];
      emitRealtimeEvent({
        topic: "BOOKING_UPDATED",
        userIds,
        roles: ["ADMIN"],
        bookingId: params.bookingId,
        shiftId: ctx.shiftId,
      });
      emitRealtimeEvent({
        topic: "NOTIFICATION_UPDATED",
        userIds,
        roles: ["ADMIN"],
        bookingId: params.bookingId,
        shiftId: ctx.shiftId,
      });
      emitRealtimeEvent({
        topic: "SHIFT_UPDATED",
        roles: ["CAPSTER", "OWNER", "ADMIN"],
        shiftId: ctx.shiftId,
      });
    }
    return result;
  }
}

export interface RejectApplicantParams {
  bookingId: string;
  shopId: string;
  reason: string;
}

export async function rejectApplicant(
  params: RejectApplicantParams,
  tx?: PrismaTransaction
) {
  let realtimeContext: {
    ownerUserId: string;
    capsterUserId: string;
    shiftId: string;
  } | null = null;

  const execute = async (client: PrismaTransaction) => {
    const { bookingId, shopId, reason } = params;

    const trimmedReason = reason?.trim();
    if (!trimmedReason || trimmedReason.length < 5) {
      throw new DomainError("VALIDATION_ERROR", "Alasan penolakan wajib diisi (minimal 5 karakter).");
    }

    const booking = await client.booking.findUnique({
      where: { id: bookingId },
      include: {
        shift: {
          include: {
            shop: { select: { userId: true } },
          },
        },
        capster: { select: { userId: true } },
      },
    });

    if (!booking) {
      throw new DomainError("NOT_FOUND", "Lamaran tidak ditemukan.");
    }

    assertBookingTransition(booking.status, "REJECTED");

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

    if (lockedShift.shopId !== shopId) {
      throw new DomainError("NOT_OWNER", "Anda tidak berhak mengelola lamaran ini.");
    }

    const updateResult = await client.booking.updateMany({
      where: {
        id: bookingId,
        status: "PENDING",
      },
      data: {
        status: "REJECTED",
        cancelReason: trimmedReason,
        cancelledAt: new Date(),
        cancelledBy: "OWNER",
      },
    });

    if (updateResult.count === 0) {
      throw new DomainError("ALREADY_PROCESSED", "Lamaran sudah diproses atau statusnya telah berubah.");
    }

    // Notifikasi untuk Capster bahwa lamaran ditolak
    await createNotification(client, {
      userId: booking.capster.userId,
      type: "APPLICANT_REJECTED",
      data: {
        shiftTitle: lockedShift.title,
        shiftId: lockedShift.id,
        bookingId,
      },
    });

    await syncShiftStatus(client, lockedShift.id);
    await recalculateCapsterReliability(booking.capsterId, client);

    realtimeContext = {
      ownerUserId: booking.shift.shop.userId,
      capsterUserId: booking.capster.userId,
      shiftId: lockedShift.id,
    };

    return { id: bookingId };
  };

  if (tx) {
    return await execute(tx);
  } else {
    const result = await prisma.$transaction(execute);
    const ctx = realtimeContext as {
      ownerUserId: string;
      capsterUserId: string;
      shiftId: string;
    } | null;
    if (ctx) {
      const userIds = [ctx.ownerUserId, ctx.capsterUserId];
      emitRealtimeEvent({
        topic: "BOOKING_UPDATED",
        userIds,
        roles: ["ADMIN"],
        bookingId: params.bookingId,
        shiftId: ctx.shiftId,
      });
      emitRealtimeEvent({
        topic: "ATTENDANCE_UPDATED",
        userIds,
        roles: ["ADMIN"],
        bookingId: params.bookingId,
        shiftId: ctx.shiftId,
      });
      emitRealtimeEvent({
        topic: "NOTIFICATION_UPDATED",
        userIds,
        roles: ["ADMIN"],
        bookingId: params.bookingId,
        shiftId: ctx.shiftId,
      });
    }
    return result;
  }
}


export interface CompleteBookingParams {
  bookingId: string;
  ownerUserId: string;
}

/**
 * Konfirmasi Selesai oleh Owner:
 * - Kunci baris Shift dengan SELECT id FROM "Shift" WHERE id = $1 FOR UPDATE
 * - Validasi kepemilikan shop milik ownerUserId
 * - Validasi waktu: now >= shift.endAt
 * - Validasi status: ACCEPTED -> COMPLETED
 * - Isi completedAt dengan waktu saat ini
 * - Panggil syncShiftStatus di akhir
 */
export async function completeBooking(
  params: CompleteBookingParams,
  tx?: PrismaTransaction
) {
  let realtimeContext: {
    ownerUserId: string;
    capsterUserId: string;
    shiftId: string;
  } | null = null;

  const execute = async (client: PrismaTransaction) => {
    const { bookingId, ownerUserId } = params;

    const booking = await client.booking.findUnique({
      where: { id: bookingId },
      include: {
        shift: {
          include: {
            shop: { select: { userId: true } },
          },
        },
        capster: { select: { userId: true } },
      },
    });

    if (!booking) {
      throw new DomainError("NOT_FOUND", "Booking tidak ditemukan.");
    }

    if (booking.shift.shop.userId !== ownerUserId) {
      throw new DomainError("NOT_OWNER", "Anda tidak berhak mengonfirmasi selesai booking ini.");
    }

    // 1. Kunci baris shift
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

    // 2. Validasi waktu shift sudah selesai
    const now = new Date();
    if (now < new Date(lockedShift.endAt)) {
      throw new DomainError(
        "INVALID_STATUS",
        "Konfirmasi selesai hanya dapat dilakukan setelah waktu shift berakhir."
      );
    }

    assertBookingTransition(booking.status, "COMPLETED");

    const updateResult = await client.booking.updateMany({
      where: {
        id: bookingId,
        status: "ACCEPTED",
      },
      data: {
        status: "COMPLETED",
        completedAt: now,
      },
    });

    if (updateResult.count === 0) {
      throw new DomainError("ALREADY_PROCESSED", "Booking sudah diproses atau statusnya telah berubah.");
    }

    const effectivePayAmount = booking.agreedPayAmount ?? lockedShift.payAmount;

    // Catat Earning untuk Capster (PENDING)
    await recordEarning(client, {
      bookingId,
      shiftId: lockedShift.id,
      capsterUserId: booking.capster.userId,
      payAmount: effectivePayAmount,
    });

    // Notifikasi untuk Capster bahwa booking COMPLETED
    await createNotification(client, {
      userId: booking.capster.userId,
      type: "SHIFT_COMPLETED",
      data: {
        shiftTitle: lockedShift.title,
        amount: effectivePayAmount,
        shiftId: lockedShift.id,
        bookingId,
      },
    });

    await syncShiftStatus(client, lockedShift.id);
    await recalculateCapsterReliability(booking.capsterId, client);

    realtimeContext = {
      ownerUserId: booking.shift.shop.userId,
      capsterUserId: booking.capster.userId,
      shiftId: lockedShift.id,
    };

    return { id: bookingId };
  };

  if (tx) {
    return await execute(tx);
  } else {
    const result = await prisma.$transaction(execute);
    const ctx = realtimeContext as {
      ownerUserId: string;
      capsterUserId: string;
      shiftId: string;
    } | null;
    if (ctx) {
      const userIds = [ctx.ownerUserId, ctx.capsterUserId];
      emitRealtimeEvent({
        topic: "BOOKING_UPDATED",
        userIds,
        roles: ["ADMIN"],
        bookingId: params.bookingId,
        shiftId: ctx.shiftId,
      });
      emitRealtimeEvent({
        topic: "PAYOUT_UPDATED",
        userIds,
        roles: ["ADMIN"],
        bookingId: params.bookingId,
        shiftId: ctx.shiftId,
      });
      emitRealtimeEvent({
        topic: "NOTIFICATION_UPDATED",
        userIds,
        roles: ["ADMIN"],
        bookingId: params.bookingId,
        shiftId: ctx.shiftId,
      });
    }
    return result;
  }
}

export interface MarkBookingNoShowParams {
  bookingId: string;
  ownerUserId: string;
  reason: string;
}

/**
 * Tandai Capster Tidak Hadir (NO_SHOW) oleh Owner:
 * - Hanya oleh owner setelah endAt
 * - Wajib alasan 5 - 200 karakter
 * - Diisi noShowReason dan noShowAt
 * - Kunci baris Shift dengan SELECT ... FOR UPDATE
 * - Panggil syncShiftStatus di akhir
 */
export async function markBookingNoShow(
  params: MarkBookingNoShowParams,
  tx?: PrismaTransaction
) {
  let realtimeContext: {
    ownerUserId: string;
    capsterUserId: string;
    shiftId: string;
  } | null = null;

  const execute = async (client: PrismaTransaction) => {
    const { bookingId, ownerUserId, reason } = params;
    const trimmedReason = reason?.trim() || "";

    if (trimmedReason.length < 5 || trimmedReason.length > 200) {
      throw new DomainError(
        "VALIDATION_ERROR",
        "Alasan capster tidak hadir wajib diisi antara 5 hingga 200 karakter."
      );
    }

    const booking = await client.booking.findUnique({
      where: { id: bookingId },
      include: {
        shift: {
          include: {
            shop: { select: { userId: true } },
          },
        },
        capster: { select: { userId: true } },
      },
    });

    if (!booking) {
      throw new DomainError("NOT_FOUND", "Booking tidak ditemukan.");
    }

    if (booking.shift.shop.userId !== ownerUserId) {
      throw new DomainError("NOT_OWNER", "Anda tidak berhak menandai booking ini.");
    }

    // 1. Kunci baris shift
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

    // 2. Validasi waktu shift sudah selesai
    const now = new Date();
    if (now < new Date(lockedShift.endAt)) {
      throw new DomainError(
        "INVALID_STATUS",
        "Tindakan tidak hadir hanya dapat dilakukan setelah waktu shift berakhir."
      );
    }

    assertBookingTransition(booking.status, "NO_SHOW");

    const updateResult = await client.booking.updateMany({
      where: {
        id: bookingId,
        status: "ACCEPTED",
      },
      data: {
        status: "NO_SHOW",
        noShowReason: trimmedReason,
        noShowAt: now,
      },
    });

    if (updateResult.count === 0) {
      throw new DomainError("ALREADY_PROCESSED", "Booking sudah diproses atau statusnya telah berubah.");
    }

    // Notifikasi untuk Capster bahwa booking ditandai NO_SHOW
    await createNotification(client, {
      userId: booking.capster.userId,
      type: "NO_SHOW",
      data: {
        shiftTitle: lockedShift.title,
        shiftId: lockedShift.id,
        bookingId,
      },
    });

    await syncShiftStatus(client, lockedShift.id);
    await recalculateCapsterReliability(booking.capsterId, client);

    realtimeContext = {
      ownerUserId: booking.shift.shop.userId,
      capsterUserId: booking.capster.userId,
      shiftId: lockedShift.id,
    };

    return { id: bookingId };
  };

  if (tx) {
    return await execute(tx);
  } else {
    const result = await prisma.$transaction(execute);
    const ctx = realtimeContext as {
      ownerUserId: string;
      capsterUserId: string;
      shiftId: string;
    } | null;
    if (ctx) {
      const userIds = [ctx.ownerUserId, ctx.capsterUserId];
      emitRealtimeEvent({
        topic: "BOOKING_UPDATED",
        userIds,
        roles: ["ADMIN"],
        bookingId: params.bookingId,
        shiftId: ctx.shiftId,
      });
      emitRealtimeEvent({
        topic: "ATTENDANCE_UPDATED",
        userIds,
        roles: ["ADMIN"],
        bookingId: params.bookingId,
        shiftId: ctx.shiftId,
      });
      emitRealtimeEvent({
        topic: "NOTIFICATION_UPDATED",
        userIds,
        roles: ["ADMIN"],
        bookingId: params.bookingId,
        shiftId: ctx.shiftId,
      });
    }
    return result;
  }
}

import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { DomainError } from "../errors";
import { haversineDistanceKm } from "@/lib/geo";
import { formatTimeFromDate } from "@/lib/format";
import { checkInShiftSchema, type CheckInShiftInput } from "@/lib/validations/checkin";
import { createNotification } from "./notifications";
import { emitRealtimeEvent } from "@/server/realtime/event-bus";

export const MAX_GEO_CHECKIN_METERS = 150;
export const MAX_PIN_ATTEMPTS = 5;
export const CHECKIN_EARLY_MINUTES = 30;

export type CheckInBookingParams = {
  capsterProfileId: string;
  input: CheckInShiftInput;
  now?: Date;
};

/**
 * Verifikasi kehadiran shift oleh Capster (GEO tanpa simpan koordinat, atau PIN gerai 4 digit anti brute-force).
 * ATURAN PRIVASI: Koordinat GPS capster dihitung sesaat di memori dan DILARANG disimpan ke DB, AuditLog, maupun log konsol.
 */
export async function checkInBooking(params: CheckInBookingParams) {
  const parsed = checkInShiftSchema.safeParse(params.input);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message || "Input absensi tidak valid.";
    throw new DomainError("VALIDATION_ERROR", firstIssue);
  }

  const validInput = parsed.data;
  const now = params.now ?? new Date();

  const txOutcome = await prisma.$transaction(async (tx) => {
    // Kunci baris Booking untuk mencegah race condition pada pinAttempts & double check-in
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "Booking" WHERE id = ${validInput.bookingId} FOR UPDATE
    `;
    if (!locked || locked.length === 0) {
      throw new DomainError("NOT_FOUND", "Data booking shift tidak ditemukan.");
    }

    const booking = await tx.booking.findUnique({
      where: { id: validInput.bookingId },
      include: {
        capster: {
          include: {
            user: {
              select: { id: true, name: true, suspendedAt: true },
            },
          },
        },
        shift: {
          include: {
            shop: {
              select: {
                id: true,
                userId: true,
                shopName: true,
                latitude: true,
                longitude: true,
              },
            },
          },
        },
      },
    });

    if (!booking || booking.capsterId !== params.capsterProfileId) {
      throw new DomainError("FORBIDDEN", "Anda tidak berhak melakukan absensi pada shift ini.");
    }

    if (booking.capster.user.suspendedAt !== null) {
      throw new DomainError("FORBIDDEN", "Akun Anda sedang ditangguhkan.");
    }

    if (booking.status !== "ACCEPTED") {
      throw new DomainError(
        "INVALID_STATUS",
        "Absensi masuk hanya dapat dilakukan pada shift yang berstatus Diterima."
      );
    }

    if (booking.checkedInAt !== null) {
      throw new DomainError(
        "ALREADY_PROCESSED",
        "Anda sudah tercatat melakukan absensi masuk pada shift ini."
      );
    }

    // Validasi jendela waktu absensi: mulai H-30 menit sebelum startAt s.d. endAt
    const earliestCheckIn = new Date(
      booking.shift.startAt.getTime() - CHECKIN_EARLY_MINUTES * 60 * 1000
    );
    const latestCheckIn = new Date(booking.shift.endAt);

    if (now < earliestCheckIn) {
      throw new DomainError(
        "INVALID_STATUS",
        "Absensi masuk baru dapat dilakukan mulai 30 menit sebelum jam mulai shift."
      );
    }

    if (now > latestCheckIn) {
      throw new DomainError(
        "INVALID_STATUS",
        "Waktu shift telah berakhir. Absensi masuk sudah ditutup."
      );
    }

    if (validInput.method === "GEO") {
      const shopLat = booking.shift.shop.latitude;
      const shopLng = booking.shift.shop.longitude;

      if (shopLat === null || shopLng === null) {
        throw new DomainError(
          "VALIDATION_ERROR",
          "Barbershop belum mengatur titik koordinat peta. Silakan gunakan metode PIN Gerai."
        );
      }

      // Hitung jarak Haversine murni di memori lalu langsung buang koordinat capster
      const distanceMeters = Math.round(
        haversineDistanceKm(validInput.latitude, validInput.longitude, shopLat, shopLng) * 1000
      );

      if (distanceMeters > MAX_GEO_CHECKIN_METERS) {
        throw new DomainError(
          "VALIDATION_ERROR",
          `Posisi Anda sekitar ${distanceMeters} meter dari lokasi barbershop (maksimal ${MAX_GEO_CHECKIN_METERS} meter). Silakan mendekat ke gerai atau gunakan PIN Gerai.`
        );
      }

      const updatedBooking = await tx.booking.update({
        where: { id: booking.id },
        data: {
          checkedInAt: now,
          checkInMethod: "GEO",
        },
      });

      await createNotification(tx, {
        userId: booking.shift.shop.userId,
        type: "SHIFT_CHECKED_IN",
        data: {
          shiftId: booking.shift.id,
          bookingId: booking.id,
          shiftTitle: booking.shift.title,
          actorName: booking.capster.user.name,
          checkInMethod: "GEO",
          checkedInTimeWib: formatTimeFromDate(now),
        },
      });

      return {
        ok: true as const,
        booking: updatedBooking,
        ownerUserId: booking.shift.shop.userId,
        capsterUserId: booking.capster.user.id,
        shiftId: booking.shift.id,
      };
    }

    // Metode 2: PIN Harian Gerai + Anti Brute-Force (maksimal 5 percobaan salah)
    if (booking.pinAttempts >= MAX_PIN_ATTEMPTS) {
      throw new DomainError(
        "FORBIDDEN",
        "Verifikasi PIN terkunci karena telah gagal 5 kali. Silakan gunakan absensi GPS di lokasi atau hubungi Owner/Admin."
      );
    }

    const inputBuf = Buffer.from(validInput.pin, "utf8");
    const targetBuf = Buffer.from(booking.shift.checkInPin, "utf8");
    const isPinValid =
      inputBuf.length === targetBuf.length && crypto.timingSafeEqual(inputBuf, targetBuf);

    if (!isPinValid) {
      const incremented = await tx.booking.update({
        where: { id: booking.id },
        data: {
          pinAttempts: { increment: 1 },
        },
        select: { pinAttempts: true },
      });

      return {
        ok: false as const,
        pinAttempts: incremented.pinAttempts,
        remainingAttempts: Math.max(0, MAX_PIN_ATTEMPTS - incremented.pinAttempts),
      };
    }

    const updatedBooking = await tx.booking.update({
      where: { id: booking.id },
      data: {
        checkedInAt: now,
        checkInMethod: "PIN",
      },
    });

    await createNotification(tx, {
      userId: booking.shift.shop.userId,
      type: "SHIFT_CHECKED_IN",
      data: {
        shiftId: booking.shift.id,
        bookingId: booking.id,
        shiftTitle: booking.shift.title,
        actorName: booking.capster.user.name,
        checkInMethod: "PIN",
        checkedInTimeWib: formatTimeFromDate(now),
      },
    });

    return {
      ok: true as const,
      booking: updatedBooking,
      ownerUserId: booking.shift.shop.userId,
      capsterUserId: booking.capster.user.id,
      shiftId: booking.shift.id,
    };
  });

  if (!txOutcome.ok) {
    if (txOutcome.remainingAttempts <= 0) {
      throw new DomainError(
        "FORBIDDEN",
        "PIN salah 5 kali. Verifikasi PIN pada shift ini telah dikunci, silakan hubungi Owner atau Admin."
      );
    }
    throw new DomainError(
      "VALIDATION_ERROR",
      `PIN kehadiran tidak sesuai. Sisa percobaan: ${txOutcome.remainingAttempts} kali.`
    );
  }

  const userIds = [txOutcome.ownerUserId, txOutcome.capsterUserId];
  emitRealtimeEvent({
    topic: "ATTENDANCE_UPDATED",
    userIds,
    roles: ["ADMIN"],
    bookingId: txOutcome.booking.id,
    shiftId: txOutcome.shiftId,
  });
  emitRealtimeEvent({
    topic: "BOOKING_UPDATED",
    userIds,
    roles: ["ADMIN"],
    bookingId: txOutcome.booking.id,
    shiftId: txOutcome.shiftId,
  });
  emitRealtimeEvent({
    topic: "NOTIFICATION_UPDATED",
    userIds,
    roles: ["ADMIN"],
    bookingId: txOutcome.booking.id,
    shiftId: txOutcome.shiftId,
  });

  return txOutcome.booking;
}


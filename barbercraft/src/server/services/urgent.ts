import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { checkCapsterAvailabilityForDate } from "@/lib/availability";
import { formatTimeFromDate } from "@/lib/format";
import { haversineDistanceKm } from "@/lib/geo";
import {
  isUrgentShift,
  URGENT_BROADCAST_MAX_RECIPIENTS,
  URGENT_BROADCAST_RADIUS_KM,
} from "@/lib/urgent";
import { createManyNotifications } from "./notifications";

export type PrismaTransaction = Prisma.TransactionClient;

/**
 * Mengirim broadcast SOS terarah untuk shift mendesak (<= 6 jam ke depan):
 * - Idempotent (urgentBroadcastSentAt hanya di-set sekali via atomic updateMany).
 * - Hanya capster aktif (isProfileVisible: true, suspendedAt: null), tersedia di tanggal/hari tsb,
 *   tidak bentrok jadwal ACCEPTED, dan berada dalam radius <= 15 km (atau kota yang sama bila shop belum punya koordinat).
 * - Maksimal 30 penerima terdekat.
 */
export async function broadcastUrgentShift(
  tx: PrismaTransaction,
  params: { shiftId: string; now?: Date }
): Promise<{ sentCount: number; skipped: boolean }> {
  const now = params.now ?? new Date();

  const locked = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM "Shift" WHERE id = ${params.shiftId} FOR UPDATE
  `;
  if (!locked || locked.length === 0) {
    return { sentCount: 0, skipped: true };
  }

  const shift = await tx.shift.findUnique({
    where: { id: params.shiftId },
    include: {
      shop: {
        select: {
          id: true,
          shopName: true,
          city: true,
          latitude: true,
          longitude: true,
        },
      },
    },
  });

  if (
    !shift ||
    shift.status !== "OPEN" ||
    shift.urgentBroadcastSentAt !== null ||
    !isUrgentShift(shift.startAt, now, shift.status)
  ) {
    return { sentCount: 0, skipped: true };
  }

  const [candidates, overlappingBookings] = await Promise.all([
    tx.capsterProfile.findMany({
      where: {
        isProfileVisible: true,
        user: { suspendedAt: null },
      },
      select: {
        id: true,
        userId: true,
        availableDays: true,
        blackoutDates: true,
        city: true,
        latitude: true,
        longitude: true,
      },
    }),
    tx.booking.findMany({
      where: {
        status: { in: ["ACCEPTED", "AWAITING_PAYMENT"] },
        shift: {
          startAt: { lt: shift.endAt },
          endAt: { gt: shift.startAt },
        },
      },
      select: { capsterId: true },
    }),
  ]);

  const busyCapsterIds = new Set(overlappingBookings.map((b) => b.capsterId));
  const hasShopCoords =
    typeof shift.shop.latitude === "number" &&
    typeof shift.shop.longitude === "number";
  const shopCityNorm = (shift.shop.city || "").trim().toLowerCase();

  type RankedCandidate = { userId: string; distanceKm: number };
  const eligible: RankedCandidate[] = [];

  for (const c of candidates) {
    if (busyCapsterIds.has(c.id)) continue;
    if (!checkCapsterAvailabilityForDate(c, shift.startAt).isAvailableOnDate) {
      continue;
    }

    if (hasShopCoords) {
      if (typeof c.latitude !== "number" || typeof c.longitude !== "number") {
        continue;
      }
      const dist = haversineDistanceKm(
        shift.shop.latitude as number,
        shift.shop.longitude as number,
        c.latitude,
        c.longitude
      );
      if (dist <= URGENT_BROADCAST_RADIUS_KM) {
        eligible.push({ userId: c.userId, distanceKm: dist });
      }
    } else {
      const capCityNorm = (c.city || "").trim().toLowerCase();
      if (shopCityNorm && capCityNorm && capCityNorm === shopCityNorm) {
        eligible.push({ userId: c.userId, distanceKm: 0 });
      }
    }
  }

  eligible.sort((a, b) => a.distanceKm - b.distanceKm);
  const recipients = eligible.slice(0, URGENT_BROADCAST_MAX_RECIPIENTS);

  const claim = await tx.shift.updateMany({
    where: {
      id: shift.id,
      urgentBroadcastSentAt: null,
    },
    data: {
      urgentBroadcastSentAt: now,
    },
  });

  if (claim.count === 0) {
    return { sentCount: 0, skipped: true };
  }

  if (recipients.length > 0) {
    const startTimeWib = formatTimeFromDate(shift.startAt);
    await createManyNotifications(
      tx,
      recipients.map((r) => ({
        userId: r.userId,
        type: "URGENT_SHIFT_BROADCAST" as const,
        data: {
          shiftId: shift.id,
          shiftTitle: shift.title,
          shopName: shift.shop.shopName,
          startTimeWib,
          amount: shift.payAmount,
        },
      }))
    );
  }

  return { sentCount: recipients.length, skipped: false };
}

export async function broadcastUrgentShiftStandalone(shiftId: string, now?: Date) {
  return prisma.$transaction((tx) => broadcastUrgentShift(tx, { shiftId, now }));
}


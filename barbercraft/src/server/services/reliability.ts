import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { computeCapsterTier, computeReliabilityScore } from "@/lib/matchmaking";
import { visibleReviewWhere } from "@/lib/queries/review-helpers";

export type PrismaTransaction = Prisma.TransactionClient;

export const LATE_CANCEL_WINDOW_MS = 6 * 60 * 60 * 1000; // < 6 jam sebelum startAt

/**
 * Menghitung ulang seluruh metrik keandalan Capster secara deterministik dari tabel Booking
 * dan menyimpannya pada CapsterProfile:
 * - completedShiftsCount: jumlah booking COMPLETED
 * - noShowCount: jumlah booking NO_SHOW
 * - lateCancelCount: jumlah booking CANCELLED oleh CAPSTER kurang dari 6 jam sebelum startAt
 * - avgResponseMinutes: rata-rata menit respons tawaran (INVITED -> respondedAt)
 * - reliabilityScore: 0..100 sesuai formula Phase 21
 */
export async function recalculateCapsterReliability(
  capsterProfileId: string,
  client: PrismaTransaction = prisma
) {
  const bookings = await client.booking.findMany({
    where: {
      capsterId: capsterProfileId,
      OR: [
        { status: { in: ["COMPLETED", "NO_SHOW", "CANCELLED"] } },
        { respondedAt: { not: null } },
      ],
    },
    select: {
      status: true,
      cancelledBy: true,
      cancelledAt: true,
      invitedAt: true,
      respondedAt: true,
      createdAt: true,
      shift: {
        select: {
          startAt: true,
        },
      },
    },
  });

  let completedShiftsCount = 0;
  let noShowCount = 0;
  let lateCancelCount = 0;
  const responseMinutesList: number[] = [];

  for (const b of bookings) {
    if (b.status === "COMPLETED") {
      completedShiftsCount++;
    } else if (b.status === "NO_SHOW") {
      noShowCount++;
    } else if (
      b.status === "CANCELLED" &&
      b.cancelledBy === "CAPSTER" &&
      b.cancelledAt !== null
    ) {
      const diffMs = b.shift.startAt.getTime() - b.cancelledAt.getTime();
      if (diffMs < LATE_CANCEL_WINDOW_MS) {
        lateCancelCount++;
      }
    }

    if (b.respondedAt !== null && b.invitedAt !== null) {
      const respMs = b.respondedAt.getTime() - b.invitedAt.getTime();
      responseMinutesList.push(Math.max(0, Math.round(respMs / 60000)));
    }
  }

  const avgResponseMinutes =
    responseMinutesList.length > 0
      ? Math.round(
          responseMinutesList.reduce((sum, m) => sum + m, 0) /
            responseMinutesList.length
        )
      : null;

  const { reliabilityScore, totalHistory, isNewPartner } = computeReliabilityScore({
    completedShiftsCount,
    noShowCount,
    lateCancelCount,
    avgResponseMinutes,
  });

  const capsterMeta = await client.capsterProfile.findUniqueOrThrow({
    where: { id: capsterProfileId },
    select: { userId: true, kycStatus: true },
  });

  const ratingAgg = await client.review.aggregate({
    where: {
      revieweeId: capsterMeta.userId,
      ...visibleReviewWhere,
      reviewer: { role: "OWNER" },
    },
    _avg: { rating: true },
    _count: { rating: true },
  });

  const averageRating =
    ratingAgg._count.rating > 0 && ratingAgg._avg.rating !== null
      ? Number(ratingAgg._avg.rating.toFixed(1))
      : null;

  const tier = computeCapsterTier({
    completedShiftsCount,
    reliabilityScore,
    averageRating,
    kycStatus: capsterMeta.kycStatus,
  });

  const now = new Date();

  const updated = await client.capsterProfile.update({
    where: { id: capsterProfileId },
    data: {
      reliabilityScore,
      completedShiftsCount,
      noShowCount,
      lateCancelCount,
      avgResponseMinutes,
      tier,
      metricsUpdatedAt: now,
    },
    select: {
      id: true,
      reliabilityScore: true,
      completedShiftsCount: true,
      noShowCount: true,
      lateCancelCount: true,
      avgResponseMinutes: true,
      tier: true,
      metricsUpdatedAt: true,
    },
  });

  return {
    ...updated,
    totalHistory,
    isNewPartner,
  };
}


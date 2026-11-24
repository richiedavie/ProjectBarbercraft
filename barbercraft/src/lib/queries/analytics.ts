import { prisma } from "@/lib/prisma";
import { computeRatingFromAggregate } from "@/server/services/reviews";

export interface MonthlyAmountPoint {
  monthKey: string;
  label: string;
  paid: number;
  pending: number;
}

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

function getLast6MonthsBuckets(now = new Date()): { monthKey: string; label: string; start: Date }[] {
  const wibNow = new Date(now.getTime() + WIB_OFFSET_MS);
  const wibYear = wibNow.getUTCFullYear();
  const wibMonth = wibNow.getUTCMonth();

  const buckets: { monthKey: string; label: string; start: Date }[] = [];
  const formatter = new Intl.DateTimeFormat("id-ID", {
    month: "short",
    year: "2-digit",
    timeZone: "Asia/Jakarta",
  });

  for (let i = 5; i >= 0; i--) {
    const startUtcMs = Date.UTC(wibYear, wibMonth - i, 1) - WIB_OFFSET_MS;
    const start = new Date(startUtcMs);
    const wibStart = new Date(startUtcMs + WIB_OFFSET_MS);
    const key = `${wibStart.getUTCFullYear()}-${String(wibStart.getUTCMonth() + 1).padStart(2, "0")}`;
    buckets.push({
      monthKey: key,
      label: formatter.format(start),
      start,
    });
  }
  return buckets;
}

export function toWibMonthKey(date: Date): string {
  const wib = new Date(date.getTime() + WIB_OFFSET_MS);
  return `${wib.getUTCFullYear()}-${String(wib.getUTCMonth() + 1).padStart(2, "0")}`;
}

export async function getOwnerAnalytics(ownerUserId: string) {
  const shop = await prisma.barberProfile.findUnique({
    where: { userId: ownerUserId },
    select: { id: true },
  });

  const buckets = getLast6MonthsBuckets();
  const startWindow = buckets[0].start;

  if (!shop) {
    return {
      monthlyExpenses: buckets.map((b) => ({
        monthKey: b.monthKey,
        label: b.label,
        paid: 0,
        pending: 0,
      })),
      totalPaid: 0,
      totalPending: 0,
      fillRatePercent: 0,
      completedShiftsCount: 0,
      expiredShiftsCount: 0,
      repeatCapsters: [],
    };
  }

  const now = new Date();
  const [transactions, pastShifts, completedBookings] = await Promise.all([
    prisma.transaction.findMany({
      where: {
        type: "EARNING",
        createdAt: { gte: startWindow },
        booking: { shift: { shopId: shop.id } },
      },
      select: { amount: true, status: true, createdAt: true },
    }),
    prisma.shift.findMany({
      where: {
        shopId: shop.id,
        status: { not: "CANCELLED" },
        endAt: { lt: now },
      },
      select: {
        id: true,
        status: true,
        capsterCount: true,
        bookings: {
          where: { status: { in: ["ACCEPTED", "COMPLETED"] } },
          select: { id: true },
        },
      },
    }),
    prisma.booking.findMany({
      where: {
        status: "COMPLETED",
        shift: { shopId: shop.id },
      },
      select: {
        capsterId: true,
        capster: {
          select: {
            id: true,
            userId: true,
            isProfileVisible: true,
            user: { select: { name: true, suspendedAt: true } },
          },
        },
      },
    }),
  ]);

  const monthMap = new Map<string, MonthlyAmountPoint>(
    buckets.map((b) => [b.monthKey, { monthKey: b.monthKey, label: b.label, paid: 0, pending: 0 }])
  );
  let totalPaid = 0;
  let totalPending = 0;

  for (const t of transactions) {
    const key = toWibMonthKey(t.createdAt);
    const bucket = monthMap.get(key);
    if (t.status === "COMPLETED") {
      totalPaid += t.amount;
      if (bucket) bucket.paid += t.amount;
    } else if (t.status === "PENDING") {
      totalPending += t.amount;
      if (bucket) bucket.pending += t.amount;
    }
  }

  let totalSeats = 0;
  let filledSeats = 0;
  let completedShiftsCount = 0;
  let expiredShiftsCount = 0;

  for (const s of pastShifts) {
    totalSeats += s.capsterCount;
    filledSeats += Math.min(s.bookings.length, s.capsterCount);
    if (s.status === "COMPLETED") completedShiftsCount++;
    if (s.status === "OPEN" && s.bookings.length === 0) expiredShiftsCount++;
  }

  const fillRatePercent = totalSeats > 0 ? Math.round((filledSeats / totalSeats) * 100) : 0;

  // Repeat capsters
  const capsterCounts = new Map<
    string,
    {
      capsterProfileId: string;
      userId: string;
      name: string;
      completedCount: number;
      isProfileVisible: boolean;
      isSuspended: boolean;
    }
  >();

  for (const b of completedBookings) {
    const existing = capsterCounts.get(b.capsterId);
    if (existing) {
      existing.completedCount++;
    } else {
      capsterCounts.set(b.capsterId, {
        capsterProfileId: b.capster.id,
        userId: b.capster.userId,
        name: b.capster.user.name,
        completedCount: 1,
        isProfileVisible: b.capster.isProfileVisible,
        isSuspended: b.capster.user.suspendedAt !== null,
      });
    }
  }

  const topCapsters = Array.from(capsterCounts.values())
    .sort((a, b) => b.completedCount - a.completedCount)
    .slice(0, 5);

  const ratingAggs = topCapsters.length
    ? await prisma.review.groupBy({
        by: ["revieweeId"],
        where: {
          revieweeId: { in: topCapsters.map((c) => c.userId) },
          hiddenAt: null,
          reviewer: { role: "OWNER" },
        },
        _avg: { rating: true },
        _count: { rating: true },
      })
    : [];

  const ratingMap = new Map(
    ratingAggs.map((r) => [
      r.revieweeId,
      computeRatingFromAggregate(r._avg.rating, r._count.rating, 3),
    ])
  );

  return {
    monthlyExpenses: Array.from(monthMap.values()),
    totalPaid,
    totalPending,
    fillRatePercent,
    completedShiftsCount,
    expiredShiftsCount,
    repeatCapsters: topCapsters.map((c) => {
      const r = ratingMap.get(c.userId) ?? { averageRating: null, totalReviews: 0 };
      return {
        ...c,
        averageRating: r.averageRating,
        totalReviews: r.totalReviews,
        canInvite: c.isProfileVisible && !c.isSuspended,
      };
    }),
  };
}

export async function getCapsterAnalytics(capsterUserId: string) {
  const buckets = getLast6MonthsBuckets();
  const startWindow = buckets[0].start;

  const [transactions, completedBookings, reviewAgg] = await Promise.all([
    prisma.transaction.findMany({
      where: {
        userId: capsterUserId,
        type: "EARNING",
        createdAt: { gte: startWindow },
      },
      select: { amount: true, status: true, createdAt: true },
    }),
    prisma.booking.findMany({
      where: {
        capster: { userId: capsterUserId },
        status: "COMPLETED",
      },
      select: {
        shift: { select: { startAt: true, endAt: true } },
      },
    }),
    prisma.review.aggregate({
      where: {
        revieweeId: capsterUserId,
        hiddenAt: null,
        reviewer: { role: "OWNER" },
      },
      _avg: { rating: true },
      _count: { rating: true },
    }),
  ]);

  const monthMap = new Map<string, MonthlyAmountPoint>(
    buckets.map((b) => [b.monthKey, { monthKey: b.monthKey, label: b.label, paid: 0, pending: 0 }])
  );
  let totalPaid = 0;
  let totalPending = 0;

  for (const t of transactions) {
    const key = toWibMonthKey(t.createdAt);
    const bucket = monthMap.get(key);
    if (t.status === "COMPLETED") {
      totalPaid += t.amount;
      if (bucket) bucket.paid += t.amount;
    } else if (t.status === "PENDING") {
      totalPending += t.amount;
      if (bucket) bucket.pending += t.amount;
    }
  }

  let totalWorkMinutes = 0;
  for (const b of completedBookings) {
    const diffMs = b.shift.endAt.getTime() - b.shift.startAt.getTime();
    if (diffMs > 0) {
      totalWorkMinutes += diffMs / (1000 * 60);
    }
  }

  const completedShiftsCount = completedBookings.length;
  const totalEarnings = totalPaid + totalPending;
  const avgEarningPerShift =
    completedShiftsCount > 0 ? Math.round(totalEarnings / completedShiftsCount) : 0;
  const ratingSummary = computeRatingFromAggregate(
    reviewAgg._avg.rating,
    reviewAgg._count.rating,
    1
  );

  return {
    monthlyEarnings: Array.from(monthMap.values()),
    totalPaid,
    totalPending,
    avgEarningPerShift,
    completedShiftsCount,
    totalWorkHours: Math.round((totalWorkMinutes / 60) * 10) / 10,
    averageRating: ratingSummary.averageRating,
    totalReviews: ratingSummary.totalReviews,
  };
}

export async function getAdminAnalytics() {
  const buckets = getLast6MonthsBuckets();
  const startWindow = buckets[0].start;

  const [users, bookings, reports] = await Promise.all([
    prisma.user.findMany({
      where: {
        createdAt: { gte: startWindow },
        role: { in: ["OWNER", "CAPSTER"] },
      },
      select: { role: true, createdAt: true },
    }),
    prisma.booking.findMany({
      select: { status: true },
    }),
    prisma.report.groupBy({
      by: ["status"],
      _count: { id: true },
    }),
  ]);

  const growthMap = new Map(
    buckets.map((b) => [
      b.monthKey,
      { monthKey: b.monthKey, label: b.label, owners: 0, capsters: 0 },
    ])
  );

  for (const u of users) {
    const bucket = growthMap.get(toWibMonthKey(u.createdAt));
    if (!bucket) continue;
    if (u.role === "OWNER") bucket.owners++;
    if (u.role === "CAPSTER") bucket.capsters++;
  }

  const nonInvited = bookings.filter((b) => b.status !== "INVITED");
  const acceptedOrDone = nonInvited.filter(
    (b) => b.status === "ACCEPTED" || b.status === "COMPLETED"
  ).length;
  const noShowCount = bookings.filter((b) => b.status === "NO_SHOW").length;

  const applicationAcceptanceRate =
    nonInvited.length > 0 ? Math.round((acceptedOrDone / nonInvited.length) * 100) : 0;
  const noShowRate =
    bookings.length > 0 ? Math.round((noShowCount / bookings.length) * 100) : 0;

  let openReportsCount = 0;
  let resolvedReportsCount = 0;
  for (const r of reports) {
    if (r.status === "OPEN") openReportsCount = r._count.id;
    if (r.status === "RESOLVED") resolvedReportsCount = r._count.id;
  }

  return {
    monthlyUserGrowth: Array.from(growthMap.values()),
    applicationAcceptanceRate,
    noShowRate,
    openReportsCount,
    resolvedReportsCount,
  };
}


import { prisma } from "@/lib/prisma";
import type {
  Shift,
  Booking,
  CapsterProfile,
  User,
  KycStatus,
  CapsterTier,
  BookingTip,
  CounterOfferStatus,
} from "@prisma/client";
import { getFavoriteCapsterIdsSet } from "@/server/services/favorites";
import { getUnreadMessageCountsByBookingIds } from "@/server/services/chat";

export type ShiftWithBookings = Shift & {
  bookings: (Booking & {
    capster: CapsterProfile & {
      user: User;
    };
    tip?: BookingTip | null;
    paymentOrder?: { id: string; status: string; invoiceNumber: string | null } | null;
  })[];
  favoriteCapsterIds?: string[];
  unreadMessagesCountByBookingId?: Record<string, number>;
};

export async function getOwnerMetrics(shopId: string) {
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  try {
    // 1. Shift aktif: status OPEN atau BOOKED
    const activeShiftsCount = await prisma.shift.count({
      where: {
        shopId,
        status: { in: ["OPEN", "BOOKED"] },
      },
    });

    // 2. Pelamar masuk: status booking PENDING pada shift milik barbershop ini
    const pendingApplicantsCount = await prisma.booking.count({
      where: {
        shift: { shopId },
        status: "PENDING",
      },
    });

    // 3. Total pengeluaran bulan ini dari Transaction COMPLETED
    const transactions = await prisma.transaction.aggregate({
      where: {
        booking: {
          shift: { shopId },
        },
        status: "COMPLETED",
        createdAt: { gte: startOfMonth },
      },
      _sum: {
        amount: true,
      },
    });

    return {
      activeShiftsCount,
      pendingApplicantsCount,
      totalExpenses: transactions._sum.amount ?? 0,
    };
  } catch {
    // Fallback if DB is empty or offline
    return {
      activeShiftsCount: 0,
      pendingApplicantsCount: 0,
      totalExpenses: 0,
    };
  }
}

async function attachFavoritesToShifts(
  shopId: string,
  shifts: (Shift & {
    bookings: (Booking & {
      capster: CapsterProfile & {
        user: User;
      };
    })[];
  })[]
): Promise<ShiftWithBookings[]> {
  const [favoriteSet, shop] = await Promise.all([
    getFavoriteCapsterIdsSet(shopId),
    prisma.barberProfile.findUnique({
      where: { id: shopId },
      select: { userId: true },
    }),
  ]);
  const allBookingIds = shifts.flatMap((s) => s.bookings.map((b) => b.id));
  const unreadMap = shop?.userId
    ? await getUnreadMessageCountsByBookingIds(shop.userId, allBookingIds)
    : {};
  const favoriteIds = Array.from(favoriteSet);
  return shifts.map((s) => ({
    ...s,
    favoriteCapsterIds: favoriteIds,
    unreadMessagesCountByBookingId: unreadMap,
    bookings: [...s.bookings].sort((a, b) => {
      const aFav = favoriteSet.has(a.capsterId) ? 1 : 0;
      const bFav = favoriteSet.has(b.capsterId) ? 1 : 0;
      if (bFav !== aFav) return bFav - aFav;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    }),
  }));
}

export async function getOwnerUpcomingShifts(shopId: string): Promise<ShiftWithBookings[]> {
  try {
    const shifts = await prisma.shift.findMany({
      where: {
        shopId,
        status: { in: ["OPEN", "BOOKED"] },
      },
      include: {
        bookings: {
          include: {
            tip: true,
            paymentOrder: {
              select: { id: true, status: true, invoiceNumber: true },
            },
            capster: {
              include: {
                user: true,
              },
            },
          },
        },
      },
      orderBy: {
        date: "asc",
      },
      take: 5,
    });
    return await attachFavoritesToShifts(shopId, shifts);
  } catch {
    return [];
  }
}

export async function getOwnerAllShifts(shopId: string): Promise<ShiftWithBookings[]> {
  try {
    const shifts = await prisma.shift.findMany({
      where: { shopId },
      include: {
        bookings: {
          include: {
            tip: true,
            paymentOrder: {
              select: { id: true, status: true, invoiceNumber: true },
            },
            capster: {
              include: {
                user: true,
              },
            },
          },
        },
      },
      orderBy: {
        date: "desc",
      },
    });
    return await attachFavoritesToShifts(shopId, shifts);
  } catch {
    return [];
  }
}

export type ApplicantItem = {
  id: string; // bookingId
  status:
    | "INVITED"
    | "PENDING"
    | "AWAITING_PAYMENT"
    | "ACCEPTED"
    | "REJECTED"
    | "CANCELLED"
    | "COMPLETED"
    | "NO_SHOW";
  appliedAt: Date;
  cancelReason?: string | null;
  cancelledAt?: Date | null;
  cancelledBy?: string | null;
  proposedPayAmount?: number | null;
  counterOfferReason?: string | null;
  counterOfferStatus: CounterOfferStatus;
  agreedPayAmount?: number | null;
  unreadMessagesCount?: number;
  transaction?: {
    id: string;
    amount: number;
    status: "PENDING" | "ESCROWED" | "AWAITING_CONFIRMATION" | "COMPLETED" | "FAILED";
    paidAt: Date | null;
  } | null;
  capster: {
    id: string;
    name: string;
    avatarUrl: string | null;
    whatsapp: string;
    skills: string[];
    experienceYears: number | null;
    rating: number | null;
    completedShiftsCount: number;
    isFavorite: boolean;
    isProfileVisible: boolean;
    isSuspended: boolean;
    kycStatus: KycStatus;
    tier: CapsterTier;
    availableDays: number[];
    blackoutDates: string[];
  };
  shift: {
    id: string;
    title: string;
    date: Date;
    startAt: Date;
    endAt: Date;
    startTime: string;
    endTime: string;
    payAmount: number;
    capsterCount: number;
    status: string;
  };
};

export type ApplicantTabCounts = {
  pending: number;
  accepted: number;
  rejected: number;
  cancelled: number;
};

export async function getOwnerApplicantCounts(shopId: string): Promise<ApplicantTabCounts> {
  try {
    const grouped = await prisma.booking.groupBy({
      by: ["status"],
      where: {
        shift: { shopId },
      },
      _count: {
        id: true,
      },
    });

    const counts: ApplicantTabCounts = {
      pending: 0,
      accepted: 0,
      rejected: 0,
      cancelled: 0,
    };

    for (const item of grouped) {
      if (item.status === "PENDING" || item.status === "AWAITING_PAYMENT") {
        counts.pending += item._count.id;
      }
      if (item.status === "ACCEPTED") counts.accepted = item._count.id;
      if (item.status === "REJECTED") counts.rejected = item._count.id;
      if (item.status === "CANCELLED") counts.cancelled = item._count.id;
    }

    return counts;
  } catch {
    return { pending: 0, accepted: 0, rejected: 0, cancelled: 0 };
  }
}

export async function getOwnerApplicants(shopId: string): Promise<ApplicantItem[]> {
  try {
    const [bookings, favoriteSet, shop] = await Promise.all([
      prisma.booking.findMany({
        where: {
          shift: { shopId },
        },
        include: {
          shift: true,
          transaction: {
            select: {
              id: true,
              amount: true,
              status: true,
              paidAt: true,
            },
          },
          capster: {
            include: {
              user: true,
            },
          },
        },
        orderBy: {
          createdAt: "desc",
        },
      }),
      getFavoriteCapsterIdsSet(shopId),
      prisma.barberProfile.findUnique({
        where: { id: shopId },
        select: { userId: true },
      }),
    ]);

    const bookingIds = bookings.map((b) => b.id);
    const unreadMap = shop?.userId
      ? await getUnreadMessageCountsByBookingIds(shop.userId, bookingIds)
      : {};

    const capsterIds = Array.from(new Set(bookings.map((b) => b.capsterId)));

    // 1. Agregasi rating per capster (hanya ulasan dari owner barbershop pada booking terkait)
    // Ambil data review yang reviewerId-nya cocok dengan owner dari barbershop booking tersebut
    const reviews = await prisma.review.findMany({
      where: {
        booking: {
          capsterId: { in: capsterIds },
        },
        hiddenAt: null,
      },
      select: {
        rating: true,
        reviewerId: true,
        booking: {
          select: {
            capsterId: true,
            shift: {
              select: {
                shop: {
                  select: {
                    userId: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    const ratingAggMap: Record<string, { sum: number; count: number }> = {};
    for (const r of reviews) {
      // Pastikan ulasan berasal dari owner barbershop pada shift tersebut
      const ownerUserId = r.booking.shift.shop.userId;
      if (r.reviewerId === ownerUserId) {
        const cid = r.booking.capsterId;
        if (!ratingAggMap[cid]) ratingAggMap[cid] = { sum: 0, count: 0 };
        ratingAggMap[cid].sum += r.rating;
        ratingAggMap[cid].count += 1;
      }
    }

    // 2. Jumlah shift selesai (booking status COMPLETED) per capster dalam satu query groupBy
    const completedCountsGrouped = await prisma.booking.groupBy({
      by: ["capsterId"],
      where: {
        capsterId: { in: capsterIds },
        status: "COMPLETED",
      },
      _count: {
        id: true,
      },
    });

    const completedMap: Record<string, number> = {};
    for (const c of completedCountsGrouped) {
      completedMap[c.capsterId] = c._count.id;
    }

    const mapped = bookings.map((b) => {
      const rData = ratingAggMap[b.capsterId];
      const avgRating = rData && rData.count > 0 ? Number((rData.sum / rData.count).toFixed(1)) : null;

      return {
        id: b.id,
        status: b.status,
        appliedAt: b.createdAt,
        cancelReason: b.cancelReason,
        cancelledAt: b.cancelledAt,
        cancelledBy: b.cancelledBy,
        proposedPayAmount: b.proposedPayAmount,
        counterOfferReason: b.counterOfferReason,
        counterOfferStatus: b.counterOfferStatus,
        agreedPayAmount: b.agreedPayAmount,
        unreadMessagesCount: unreadMap[b.id] ?? 0,
        transaction: b.transaction,
        capster: {
          id: b.capster.id,
          name: b.capster.user.name,
          avatarUrl: b.capster.user.avatarUrl,
          whatsapp: b.capster.whatsapp || b.capster.user.phone || "",
          skills: b.capster.skills || [],
          experienceYears: b.capster.experienceYears,
          rating: avgRating,
          completedShiftsCount: completedMap[b.capsterId] ?? 0,
          isFavorite: favoriteSet.has(b.capsterId),
          isProfileVisible: b.capster.isProfileVisible,
          isSuspended: b.capster.user.suspendedAt !== null,
          kycStatus: b.capster.kycStatus,
          tier: b.capster.tier,
          availableDays: b.capster.availableDays ?? [0, 1, 2, 3, 4, 5, 6],
          blackoutDates: b.capster.blackoutDates ?? [],
        },
        shift: {
          id: b.shift.id,
          title: b.shift.title,
          date: b.shift.date,
          startAt: b.shift.startAt,
          endAt: b.shift.endAt,
          startTime: b.shift.startTime,
          endTime: b.shift.endTime,
          payAmount: b.shift.payAmount,
          capsterCount: b.shift.capsterCount,
          status: b.shift.status,
        },
      };
    });

    return mapped.sort((a, b) => {
      if (a.capster.isFavorite !== b.capster.isFavorite) {
        return a.capster.isFavorite ? -1 : 1;
      }
      return b.appliedAt.getTime() - a.appliedAt.getTime();
    });
  } catch {
    return [];
  }
}

export async function getFirstBarberProfile() {
  try {
    return await prisma.barberProfile.findFirst();
  } catch {
    return null;
  }
}

export interface OwnerPayrollTransactionItem {
  id: string;
  bookingId: string;
  amount: number;
  tipAmount: number;
  status: "PENDING" | "ESCROWED" | "AWAITING_CONFIRMATION" | "COMPLETED" | "FAILED";
  payoutMethod: string | null;
  payoutNote: string | null;
  proofMediaId: string | null;
  markedPaidAt: Date | null;
  confirmedByCapsterAt: Date | null;
  disputeReason: string | null;
  paidAt: Date | null;
  receiptNumber: string | null;
  createdAt: Date;
  capsterName: string;
  capsterId: string;
  shiftId: string;
  shiftTitle: string;
  shiftDate: Date;
}

export interface OwnerPayrollData {
  metrics: {
    pendingCount: number;
    pendingAmount: number;
    awaitingCount: number;
    awaitingAmount: number;
    completedAmount: number;
    disputedCount: number;
  };
  transactions: OwnerPayrollTransactionItem[];
}

export async function getOwnerPayrollTransactions(shopId: string): Promise<OwnerPayrollData> {
  try {
    const rows = await prisma.transaction.findMany({
      where: {
        type: "EARNING",
        booking: {
          shift: { shopId },
        },
      },
      include: {
        booking: {
          include: {
            tip: { select: { amount: true, status: true } },
            capster: {
              select: {
                id: true,
                user: { select: { name: true } },
              },
            },
            shift: {
              select: {
                id: true,
                title: true,
                date: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    let pendingCount = 0;
    let pendingAmount = 0;
    let awaitingCount = 0;
    let awaitingAmount = 0;
    let completedAmount = 0;
    let disputedCount = 0;

    const transactions: OwnerPayrollTransactionItem[] = [];

    for (const t of rows) {
      if (!t.booking) continue;
      const tipAmount =
        t.booking.tip && (t.booking.tip.status === "PAID" || t.booking.tip.status === "DISBURSED")
          ? t.booking.tip.amount
          : 0;

      if (t.status === "PENDING") {
        pendingCount++;
        pendingAmount += t.amount;
      } else if (t.status === "AWAITING_CONFIRMATION") {
        awaitingCount++;
        awaitingAmount += t.amount;
        if (t.disputeReason) {
          disputedCount++;
        }
      } else if (t.status === "COMPLETED") {
        completedAmount += t.amount;
      }

      transactions.push({
        id: t.id,
        bookingId: t.booking.id,
        amount: t.amount,
        tipAmount,
        status: t.status,
        payoutMethod: t.payoutMethod ?? null,
        payoutNote: t.payoutNote ?? null,
        proofMediaId: t.proofMediaId ?? null,
        markedPaidAt: t.markedPaidAt ?? null,
        confirmedByCapsterAt: t.confirmedByCapsterAt ?? null,
        disputeReason: t.disputeReason ?? null,
        paidAt: t.paidAt ?? null,
        receiptNumber: t.receiptNumber ?? null,
        createdAt: t.createdAt,
        capsterName: t.booking.capster.user.name,
        capsterId: t.booking.capster.id,
        shiftId: t.booking.shift.id,
        shiftTitle: t.booking.shift.title,
        shiftDate: t.booking.shift.date,
      });
    }

    return {
      metrics: {
        pendingCount,
        pendingAmount,
        awaitingCount,
        awaitingAmount,
        completedAmount,
        disputedCount,
      },
      transactions,
    };
  } catch {
    return {
      metrics: {
        pendingCount: 0,
        pendingAmount: 0,
        awaitingCount: 0,
        awaitingAmount: 0,
        completedAmount: 0,
        disputedCount: 0,
      },
      transactions: [],
    };
  }
}




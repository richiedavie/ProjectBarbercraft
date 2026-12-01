import { prisma } from "@/lib/prisma";
import type { Shift, BarberProfile, Booking } from "@prisma/client";
import { isUrgentShift } from "@/lib/urgent";
import { getUnreadMessageCountsByBookingIds } from "@/server/services/chat";

export type AvailableShiftItem = Shift & {
  shop: BarberProfile;
  shopRating: number | null;
  bookings: { id: string; capsterId: string; status: string }[];
  isApplied: boolean;
  isUrgent: boolean;
  userBookingId?: string;
  userBookingStatus?: string;
};

export async function getCapsterFeedShifts(capsterId?: string): Promise<AvailableShiftItem[]> {
  const now = new Date();

  try {
    const shifts = await prisma.shift.findMany({
      where: {
        status: "OPEN",
        endAt: { gt: now },
        shop: {
          user: {
            suspendedAt: null,
          },
        },
      },
      include: {
        shop: true,
        bookings: {
          select: {
            id: true,
            capsterId: true,
            status: true,
          },
        },
      },
      orderBy: {
        startAt: "asc",
      },
    });

    const shopUserIds = Array.from(new Set(shifts.map((s) => s.shop.userId)));
    const ratingMap = new Map<string, number>();

    if (shopUserIds.length > 0) {
      const grouped = await prisma.review.groupBy({
        by: ["revieweeId"],
        where: {
          revieweeId: { in: shopUserIds },
          hiddenAt: null,
          reviewer: { role: "CAPSTER" },
        },
        _avg: { rating: true },
        _count: { rating: true },
      });

      for (const g of grouped) {
        if (g._avg.rating !== null && g._count.rating > 0) {
          ratingMap.set(g.revieweeId, Number(g._avg.rating.toFixed(1)));
        }
      }
    }

    return shifts
      .map((s) => {
        const userBooking = capsterId
          ? s.bookings.find((b) => b.capsterId === capsterId && b.status !== "CANCELLED" && b.status !== "REJECTED")
          : undefined;
        const isUrgent = isUrgentShift(s.startAt, now, s.status);

        return {
          ...s,
          shopRating: ratingMap.get(s.shop.userId) ?? null,
          isApplied: Boolean(userBooking),
          isUrgent,
          userBookingId: userBooking?.id,
          userBookingStatus: userBooking?.status,
        };
      })
      .sort((a, b) => {
        if (a.isUrgent !== b.isUrgent) {
          return a.isUrgent ? -1 : 1;
        }
        return new Date(a.startAt).getTime() - new Date(b.startAt).getTime();
      });
  } catch {
    return [];
  }
}

export type CapsterApplicationItem = Booking & {
  shift: Shift & {
    shop: BarberProfile;
  };
  reports: {
    id: string;
    status: "OPEN" | "RESOLVED" | "REJECTED";
    type: string;
  }[];
  unreadMessagesCount?: number;
};

export async function getCapsterApplications(capsterId: string): Promise<CapsterApplicationItem[]> {
  try {
    const [applications, capster] = await Promise.all([
      prisma.booking.findMany({
        where: {
          capsterId,
          status: {
            in: [
              "INVITED",
              "PENDING",
              "AWAITING_PAYMENT",
              "ACCEPTED",
              "COMPLETED",
              "CANCELLED",
              "REJECTED",
              "NO_SHOW",
            ],
          },
        },
        include: {
          shift: {
            include: {
              shop: true,
            },
          },
          reports: {
            where: { type: "NO_SHOW_DISPUTE" },
            orderBy: { createdAt: "desc" },
            take: 1,
            select: {
              id: true,
              status: true,
              type: true,
            },
          },
        },
        orderBy: {
          createdAt: "desc",
        },
      }),
      prisma.capsterProfile.findUnique({
        where: { id: capsterId },
        select: { userId: true },
      }),
    ]);

    const unreadMap = capster?.userId
      ? await getUnreadMessageCountsByBookingIds(
          capster.userId,
          applications.map((a) => a.id)
        )
      : {};

    return applications.map((a) => ({
      ...a,
      unreadMessagesCount: unreadMap[a.id] ?? 0,
    }));
  } catch {
    return [];
  }
}

export type WalletMetrics = {
  weekEarnings: number;
  totalPaid: number;
  escrowedAmount: number;
  awaitingConfirmationAmount: number;
  pendingPayment: number;
  totalTips: number;
};

export type WalletTransactionItem = {
  id: string;
  type: "EARNING" | "WITHDRAWAL";
  amount: number;
  status: "PENDING" | "ESCROWED" | "AWAITING_CONFIRMATION" | "COMPLETED" | "FAILED";
  paidAt: Date | null;
  createdAt: Date;
  latestReportStatus: "OPEN" | "RESOLVED" | "REJECTED" | null;
  payoutChannel: "DANA" | "GOPAY" | null;
  payoutStatus: "PROCESSING" | "SUCCEEDED" | "FAILED" | null;
  payoutMethod?: string | null;
  payoutNote?: string | null;
  proofMediaId?: string | null;
  markedPaidAt?: Date | null;
  confirmedByCapsterAt?: Date | null;
  disputeReason?: string | null;
  receiptNumber?: string | null;
  tipAmount?: number;
  tipStatus?: string | null;
  invoiceNumber?: string | null;
  booking?: {
    id: string;
    completedAt: Date | null;
    shift: {
      id: string;
      title: string;
      date: Date;
      shop: {
        shopName: string;
      };
    };
  } | null;
};

export async function getCapsterWalletData(userId: string): Promise<{
  metrics: WalletMetrics;
  transactions: WalletTransactionItem[];
}> {
  try {
    const transactions = await prisma.transaction.findMany({
      where: {
        userId,
        type: "EARNING", // HANYA menampilkan riwayat pendapatan
      },
      include: {
        booking: {
          include: {
            tip: {
              select: {
                amount: true,
                status: true,
              },
            },
            paymentOrder: {
              select: {
                invoiceNumber: true,
              },
            },
            shift: {
              include: {
                shop: true,
              },
            },
          },
        },
        payoutRecord: {
          select: {
            channel: true,
            status: true,
          },
        },
        reports: {
          where: {
            reporterId: userId,
            type: "PAYMENT_NOT_RECEIVED",
          },
          orderBy: { createdAt: "desc" },
          take: 1,
          select: {
            id: true,
            status: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    // Hitung tanggal awal dan akhir minggu ini di zona waktu Asia/Jakarta (Senin 00:00:00 s/d Minggu 23:59:59)
    const now = new Date();
    // Offset UTC+7 dalam milidetik
    const jakartaTime = new Date(now.getTime() + 7 * 60 * 60 * 1000);
    const dayOfWeek = jakartaTime.getUTCDay(); // 0 is Sunday
    const distanceToMonday = (dayOfWeek + 6) % 7;

    const startOfWeekJakarta = new Date(jakartaTime);
    startOfWeekJakarta.setUTCDate(jakartaTime.getUTCDate() - distanceToMonday);
    startOfWeekJakarta.setUTCHours(0, 0, 0, 0);

    const endOfWeekJakarta = new Date(startOfWeekJakarta);
    endOfWeekJakarta.setUTCDate(startOfWeekJakarta.getUTCDate() + 6);
    endOfWeekJakarta.setUTCHours(23, 59, 59, 999);

    // Konversi batas kembali ke UTC timestamp
    const startOfWeekUtc = new Date(startOfWeekJakarta.getTime() - 7 * 60 * 60 * 1000);
    const endOfWeekUtc = new Date(endOfWeekJakarta.getTime() - 7 * 60 * 60 * 1000);

    let weekEarnings = 0;
    let totalPaid = 0;
    let escrowedAmount = 0;
    let awaitingConfirmationAmount = 0;
    let pendingPayment = 0;
    let totalTips = 0;

    for (const t of transactions) {
      if (t.status === "COMPLETED") {
        totalPaid += t.amount;
      } else if (t.status === "ESCROWED") {
        escrowedAmount += t.amount;
      } else if (t.status === "AWAITING_CONFIRMATION") {
        awaitingConfirmationAmount += t.amount;
      } else if (t.status === "PENDING") {
        pendingPayment += t.amount;
      }

      if (
        t.booking?.tip &&
        (t.booking.tip.status === "PAID" || t.booking.tip.status === "DISBURSED")
      ) {
        totalTips += t.booking.tip.amount;
      }

      // Hitung pendapatan minggu ini berdasarkan booking.completedAt (atau fallback createdAt)
      const completionTime = t.booking?.completedAt ? new Date(t.booking.completedAt) : new Date(t.createdAt);
      if (completionTime >= startOfWeekUtc && completionTime <= endOfWeekUtc) {
        weekEarnings += t.amount;
      }
    }

    return {
      metrics: {
        weekEarnings,
        totalPaid,
        escrowedAmount,
        awaitingConfirmationAmount,
        pendingPayment,
        totalTips,
      },
      transactions: transactions.map((t) => ({
        id: t.id,
        type: t.type,
        amount: t.amount,
        status: t.status,
        paidAt: t.paidAt,
        createdAt: t.createdAt,
        latestReportStatus: t.reports[0]?.status ?? null,
        payoutChannel: t.payoutRecord?.channel ?? null,
        payoutStatus: t.payoutRecord?.status ?? null,
        payoutMethod: t.payoutMethod ?? null,
        payoutNote: t.payoutNote ?? null,
        proofMediaId: t.proofMediaId ?? null,
        markedPaidAt: t.markedPaidAt ?? null,
        confirmedByCapsterAt: t.confirmedByCapsterAt ?? null,
        disputeReason: t.disputeReason ?? null,
        receiptNumber: t.receiptNumber ?? null,
        tipAmount:
          t.booking?.tip &&
          (t.booking.tip.status === "PAID" || t.booking.tip.status === "DISBURSED")
            ? t.booking.tip.amount
            : 0,
        tipStatus: t.booking?.tip?.status ?? null,
        invoiceNumber:
          t.booking?.paymentOrder?.invoiceNumber ?? t.receiptNumber ?? null,
        booking: t.booking
          ? {
              id: t.booking.id,
              completedAt: t.booking.completedAt,
              shift: {
                id: t.booking.shift.id,
                title: t.booking.shift.title,
                date: t.booking.shift.date,
                shop: {
                  shopName: t.booking.shift.shop.shopName,
                },
              },
            }
          : null,
      })),
    };
  } catch (err) {
    console.error("Gagal mengambil data pendapatan capster:", err);
    return {
      metrics: {
        weekEarnings: 0,
        totalPaid: 0,
        escrowedAmount: 0,
        awaitingConfirmationAmount: 0,
        pendingPayment: 0,
        totalTips: 0,
      },
      transactions: [],
    };
  }
}

export async function getCapsterProfileSummary(capsterProfileId: string) {
  try {
    const completedShiftsCount = await prisma.booking.count({
      where: {
        capsterId: capsterProfileId,
        status: "COMPLETED",
      },
    });

    const reviews = await prisma.review.findMany({
      where: {
        booking: { capsterId: capsterProfileId },
        hiddenAt: null,
        reviewer: { role: "OWNER" },
      },
      select: { rating: true },
    });

    let rating = 5.0;
    if (reviews.length > 0) {
      const sum = reviews.reduce((acc, r) => acc + r.rating, 0);
      rating = Number((sum / reviews.length).toFixed(1));
    }

    return { completedShiftsCount, rating };
  } catch {
    return { completedShiftsCount: 0, rating: 5.0 };
  }
}




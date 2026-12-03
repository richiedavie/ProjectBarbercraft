import { prisma } from "@/lib/prisma";
import type { ReportStatus, ReportType, Role, AuditAction } from "@prisma/client";

/**
 * Mengambil ringkasan statistik untuk Admin Dashboard:
 */
export async function getAdminDashboardStats() {
  const [
    openReportsCount,
    totalUsersCount,
    suspendedUsersCount,
    hiddenReviewsCount,
    pendingKycCount,
    awaitingPaymentProofsCount,
  ] = await Promise.all([
    prisma.report.count({ where: { status: "OPEN" } }),
    prisma.user.count(),
    prisma.user.count({ where: { suspendedAt: { not: null } } }),
    prisma.review.count({ where: { hiddenAt: { not: null } } }),
    prisma.capsterProfile.count({ where: { kycStatus: "PENDING" } }),
    prisma.transaction.count({
      where: { type: "EARNING", status: "AWAITING_CONFIRMATION" },
    }),
  ]);

  return {
    openReportsCount,
    totalUsersCount,
    suspendedUsersCount,
    hiddenReviewsCount,
    pendingKycCount,
    awaitingPaymentProofsCount,
  };
}

export interface AdminReportsFilter {
  status?: ReportStatus;
  type?: ReportType;
  page?: number;
  limit?: number;
}

/**
 * Mengambil daftar laporan dengan filter dan pagination:
 */
export async function getAdminReports(filter: AdminReportsFilter = {}) {
  const { status, type, page = 1, limit = 20 } = filter;
  const skip = (page - 1) * limit;

  const where = {
    ...(status ? { status } : {}),
    ...(type ? { type } : {}),
  };

  const [reports, total] = await Promise.all([
    prisma.report.findMany({
      where,
      include: {
        reporter: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
          },
        },
        resolvedBy: {
          select: {
            id: true,
            name: true,
          },
        },
        booking: {
          include: {
            shift: {
              include: {
                shop: true,
              },
            },
            capster: {
              include: {
                user: { select: { id: true, name: true } },
              },
            },
          },
        },
        transaction: {
          include: {
            booking: {
              include: {
                shift: {
                  include: {
                    shop: true,
                  },
                },
              },
            },
          },
        },
        review: true,
      },
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
    }),
    prisma.report.count({ where }),
  ]);

  return {
    reports,
    total,
    page,
    totalPages: Math.ceil(total / limit),
  };
}

export interface AdminReviewsFilter {
  onlyHidden?: boolean;
  page?: number;
  limit?: number;
}

/**
 * Mengambil daftar review untuk moderasi:
 */
export async function getAdminReviews(filter: AdminReviewsFilter = {}) {
  const { onlyHidden, page = 1, limit = 20 } = filter;
  const skip = (page - 1) * limit;

  const where = onlyHidden ? { hiddenAt: { not: null } } : {};

  const [reviews, total] = await Promise.all([
    prisma.review.findMany({
      where,
      include: {
        reviewer: {
          select: { id: true, name: true, email: true, role: true },
        },
        reviewee: {
          select: { id: true, name: true, email: true, role: true },
        },
        hiddenBy: {
          select: { id: true, name: true },
        },
        booking: {
          include: {
            shift: {
              include: { shop: true },
            },
          },
        },
        reports: {
          where: { status: "OPEN" },
        },
      },
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
    }),
    prisma.review.count({ where }),
  ]);

  return {
    reviews,
    total,
    page,
    totalPages: Math.ceil(total / limit),
  };
}

export interface AdminUsersFilter {
  role?: Role;
  suspendedOnly?: boolean;
  search?: string;
  page?: number;
  limit?: number;
}

/**
 * Mengambil daftar pengguna beserta status suspend dan jumlah laporan pembayaran belum diterima terhadap owner:
 */
export async function getAdminUsers(filter: AdminUsersFilter = {}) {
  const { role, suspendedOnly, search, page = 1, limit = 20 } = filter;
  const skip = (page - 1) * limit;

  const where = {
    ...(role ? { role } : {}),
    ...(suspendedOnly ? { suspendedAt: { not: null } } : {}),
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" as const } },
            { email: { contains: search, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        avatarUrl: true,
        suspendedAt: true,
        suspendedReason: true,
        createdAt: true,
        barberProfile: {
          select: {
            id: true,
            shopName: true,
            city: true,
          },
        },
        capsterProfile: {
          select: {
            id: true,
            user: { select: { name: true } },
            experienceYears: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
    }),
    prisma.user.count({ where }),
  ]);

  // Untuk owner, hitung jumlah laporan PAYMENT_NOT_RECEIVED yang masuk
  const ownerIds = users.filter((u) => u.role === "OWNER").map((u) => u.id);
  const paymentReportsCounts: Record<string, number> = {};

  if (ownerIds.length > 0) {
    const counts = await prisma.report.groupBy({
      by: ["transactionId"],
      where: {
        type: "PAYMENT_NOT_RECEIVED",
        transaction: {
          booking: {
            shift: {
              shop: {
                userId: { in: ownerIds },
              },
            },
          },
        },
      },
      _count: {
        id: true,
      },
    });

    // Cari mapping transaksi ke owner
    const trxs = await prisma.transaction.findMany({
      where: { id: { in: counts.map((c) => c.transactionId!).filter(Boolean) } },
      select: {
        id: true,
        booking: {
          select: {
            shift: {
              select: {
                shop: {
                  select: { userId: true },
                },
              },
            },
          },
        },
      },
    });

    const trxToOwnerMap: Record<string, string> = {};
    for (const t of trxs) {
      const oid = t.booking?.shift?.shop?.userId;
      if (oid) trxToOwnerMap[t.id] = oid;
    }

    for (const c of counts) {
      if (c.transactionId && trxToOwnerMap[c.transactionId]) {
        const oid = trxToOwnerMap[c.transactionId];
        paymentReportsCounts[oid] = (paymentReportsCounts[oid] || 0) + c._count.id;
      }
    }
  }

  const usersWithReportCounts = users.map((u) => ({
    ...u,
    paymentReportsCount: paymentReportsCounts[u.id] || 0,
  }));

  return {
    users: usersWithReportCounts,
    total,
    page,
    totalPages: Math.ceil(total / limit),
  };
}

export interface AdminAuditLogsFilter {
  actorId?: string;
  action?: string;
  entityType?: string;
  page?: number;
  limit?: number;
}

/**
 * Mengambil log audit (read-only):
 */
export async function getAdminAuditLogs(filter: AdminAuditLogsFilter = {}) {
  const { actorId, action, entityType, page = 1, limit = 30 } = filter;
  const skip = (page - 1) * limit;

  const where = {
    ...(actorId ? { actorId } : {}),
    ...(action ? { action: action as AuditAction } : {}),
    ...(entityType ? { entityType } : {}),
  };

  const [logs, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      include: {
        actor: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
    }),
    prisma.auditLog.count({ where }),
  ]);

  return {
    logs,
    total,
    page,
    totalPages: Math.ceil(total / limit),
  };
}

/**
 * Mengambil daftar pengajuan KYC KTP capster berstatus PENDING untuk ditinjau Admin.
 */
export async function getAdminPendingKycList() {
  return await prisma.capsterProfile.findMany({
    where: {
      kycStatus: "PENDING",
      kycMediaId: { not: null },
    },
    select: {
      id: true,
      userId: true,
      kycStatus: true,
      kycMediaId: true,
      kycSubmittedAt: true,
      tier: true,
      completedShiftsCount: true,
      reliabilityScore: true,
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          createdAt: true,
        },
      },
    },
    orderBy: { kycSubmittedAt: "asc" },
  });
}

export interface AdminPaymentVerificationItem {
  id: string;
  bookingId: string | null;
  amount: number;
  status: string;
  payoutMethod: string | null;
  payoutNote: string | null;
  proofMediaId: string | null;
  markedPaidAt: string | null;
  paidAt: string | null;
  confirmedByCapsterAt: string | null;
  disputeReason: string | null;
  receiptNumber: string | null;
  createdAt: string;
  shopName: string;
  capsterName: string;
  shiftTitle: string;
  shiftDate: string | null;
}

export interface AdminPaymentVerificationsData {
  items: AdminPaymentVerificationItem[];
  awaitingCount: number;
  completedCount: number;
  pendingCount: number;
  disputedCount: number;
}

/**
 * Mengambil daftar transaksi payroll untuk antrian verifikasi bukti pembayaran Admin.
 */
export async function getAdminPaymentVerifications(): Promise<AdminPaymentVerificationsData> {
  const rows = await prisma.transaction.findMany({
    where: {
      type: "EARNING",
      bookingId: { not: null },
    },
    include: {
      booking: {
        select: {
          id: true,
          capster: {
            select: {
              user: { select: { name: true } },
            },
          },
          shift: {
            select: {
              title: true,
              date: true,
              shop: { select: { shopName: true } },
            },
          },
        },
      },
    },
    orderBy: [{ markedPaidAt: "desc" }, { createdAt: "desc" }],
    take: 100,
  });

  let awaitingCount = 0;
  let completedCount = 0;
  let pendingCount = 0;
  let disputedCount = 0;

  const items: AdminPaymentVerificationItem[] = rows.map((row) => {
    if (row.status === "AWAITING_CONFIRMATION") awaitingCount++;
    else if (row.status === "COMPLETED") completedCount++;
    else if (row.status === "PENDING") pendingCount++;

    if (row.disputeReason) disputedCount++;

    return {
      id: row.id,
      bookingId: row.bookingId,
      amount: row.amount,
      status: row.status,
      payoutMethod: row.payoutMethod,
      payoutNote: row.payoutNote,
      proofMediaId: row.proofMediaId,
      markedPaidAt: row.markedPaidAt ? row.markedPaidAt.toISOString() : null,
      paidAt: row.paidAt ? row.paidAt.toISOString() : null,
      confirmedByCapsterAt: row.confirmedByCapsterAt
        ? row.confirmedByCapsterAt.toISOString()
        : null,
      disputeReason: row.disputeReason,
      receiptNumber: row.receiptNumber,
      createdAt: row.createdAt.toISOString(),
      shopName: row.booking?.shift.shop.shopName ?? "-",
      capsterName: row.booking?.capster.user.name ?? "Capster",
      shiftTitle: row.booking?.shift.title ?? "Shift",
      shiftDate: row.booking?.shift.date ? row.booking.shift.date.toISOString() : null,
    };
  });

  return {
    items,
    awaitingCount,
    completedCount,
    pendingCount,
    disputedCount,
  };
}

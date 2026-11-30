import { prisma } from "@/lib/prisma";
import type { CapsterTier, KycStatus, Prisma, Role } from "@prisma/client";
import {
  capsterAvailabilitySchema,
  normalizeWhatsApp,
  type BarberProfileInput,
  type CapsterAvailabilityInput,
  type CapsterProfileInput,
} from "@/lib/validations/profile";
import { DomainError } from "@/server/errors";
import { visibleReviewWhere } from "@/lib/queries/review-helpers";
import { computeRatingFromAggregate, getBarbershopRating, getCapsterRating } from "./reviews";
import { getWibDateString } from "@/lib/format";
import {
  checkCapsterAvailabilityForDate,
  type CapsterUnavailableReason,
} from "@/lib/availability";
import {
  computeCapsterMatchScore,
  NEW_PARTNER_MIN_HISTORY,
} from "@/lib/matchmaking";
import { getFavoriteCapsterIdsSet } from "./favorites";

export { checkCapsterAvailabilityForDate };

export type PrismaTransaction = Prisma.TransactionClient;

export interface UpdateBarberProfileParams {
  userId: string;
  data: BarberProfileInput;
}

export async function updateBarberProfile(
  params: UpdateBarberProfileParams,
  client: PrismaTransaction = prisma
) {
  const { userId, data } = params;
  const normalizedWA = normalizeWhatsApp(data.whatsapp);

  return await client.barberProfile.upsert({
    where: { userId },
    create: {
      userId,
      shopName: data.shopName,
      address: data.address,
      city: data.city,
      whatsapp: normalizedWA,
      chairCount: data.chairCount,
      openTime: data.openTime || null,
      closeTime: data.closeTime || null,
      openDays: data.openDays,
      sop: data.sop || null,
      latitude: data.latitude ?? null,
      longitude: data.longitude ?? null,
    },
    update: {
      shopName: data.shopName,
      address: data.address,
      city: data.city,
      whatsapp: normalizedWA,
      chairCount: data.chairCount,
      openTime: data.openTime || null,
      closeTime: data.closeTime || null,
      openDays: data.openDays,
      sop: data.sop || null,
      latitude: data.latitude ?? null,
      longitude: data.longitude ?? null,
    },
  });
}

export interface UpdateCapsterProfileParams {
  userId: string;
  data: CapsterProfileInput;
}

export async function updateCapsterProfile(
  params: UpdateCapsterProfileParams,
  tx?: PrismaTransaction
) {
  const execute = async (client: PrismaTransaction) => {
    const { userId, data } = params;
    const normalizedWA = normalizeWhatsApp(data.whatsapp);

    await client.user.update({
      where: { id: userId },
      data: { name: data.name },
    });

    return await client.capsterProfile.upsert({
      where: { userId },
      create: {
        userId,
        whatsapp: normalizedWA,
        experienceYears: data.experienceYears,
        skills: data.skills,
        dailyRate: data.dailyRate,
      },
      update: {
        whatsapp: normalizedWA,
        experienceYears: data.experienceYears,
        skills: data.skills,
        dailyRate: data.dailyRate,
      },
    });
  };

  if (tx) {
    return await execute(tx);
  } else {
    return await prisma.$transaction(execute);
  }
}

export interface ProfileViewerContext {
  userId: string;
  role: Role;
  barberProfileId?: string | null;
}

export interface CapsterPublicReview {
  id: string;
  rating: number;
  comment: string | null;
  createdAt: Date;
  shiftTitle: string;
  shopName: string;
}

export interface CapsterPublicProfileDTO {
  id: string;
  name: string;
  avatarUrl: string | null;
  experienceYears: number | null;
  skills: string[];
  certificates: string[];
  portfolioUrls: string[];
  isProfileVisible: boolean;
  availableDays: number[];
  blackoutDates: string[];
  reliabilityScore: number;
  isNewPartner: boolean;
  avgResponseMinutes: number | null;
  kycStatus: KycStatus;
  tier: CapsterTier;
  isFavorite: boolean;
  whatsapp: string | null;
  averageRating: number | null;
  totalReviews: number;
  completedShiftsCount: number;
  attendanceRate: number | null;
  reviews: CapsterPublicReview[];
}

export interface BarbershopPublicReview {
  id: string;
  rating: number;
  comment: string | null;
  createdAt: Date;
  shiftTitle: string;
  capsterFirstName: string;
}

export interface BarbershopPublicProfileDTO {
  id: string;
  shopName: string;
  address: string;
  city: string;
  latitude: number | null;
  longitude: number | null;
  chairCount: number;
  openTime: string | null;
  closeTime: string | null;
  openDays: number[];
  sop: string | null;
  shopPhotoUrls: string[];
  whatsapp: string | null;
  averageRating: number | null;
  totalReviews: number;
  completedShiftsCount: number;
  reviews: BarbershopPublicReview[];
}

export interface CapsterDirectoryFilter {
  skills?: string[];
  minExperience?: number;
  minRating?: number;
  sort?: "rating" | "experience" | "best_match";
  onlyFavorites?: boolean;
  page?: number;
}

export interface CapsterDirectoryCardDTO {
  id: string;
  name: string;
  avatarUrl: string | null;
  experienceYears: number | null;
  skills: string[];
  averageRating: number | null;
  totalReviews: number;
  isAvailableToday: boolean;
  unavailableTodayReason: CapsterUnavailableReason;
  reliabilityScore: number;
  isNewPartner: boolean;
  avgResponseMinutes: number | null;
  kycStatus: KycStatus;
  tier: CapsterTier;
  isFavorite: boolean;
  matchScore?: number;
}

export interface CapsterDirectoryResult {
  items: CapsterDirectoryCardDTO[];
  total: number;
  page: number;
  totalPages: number;
}

/**
 * Memperbarui jadwal hari aktif rutin (0..6) dan tanggal libur khusus (YYYY-MM-DD WIB) milik Capster.
 * Tanggal libur yang sudah lewat dari hari ini WIB dibersihkan secara otomatis.
 */
export async function updateCapsterAvailability(
  params: {
    userId: string;
    data: CapsterAvailabilityInput;
    now?: Date;
  },
  client: PrismaTransaction = prisma
) {
  const parsed = capsterAvailabilitySchema.safeParse(params.data);
  if (!parsed.success) {
    const firstIssue =
      parsed.error.issues[0]?.message || "Data jadwal ketersediaan tidak valid.";
    throw new DomainError("VALIDATION_ERROR", firstIssue);
  }

  const todayWib = getWibDateString(params.now ?? new Date());
  const sortedDays = [...parsed.data.availableDays].sort((a, b) => a - b);
  const cleanedBlackoutDates = parsed.data.blackoutDates
    .filter((d) => d >= todayWib)
    .sort();

  return await client.capsterProfile.update({
    where: { userId: params.userId },
    data: {
      availableDays: sortedDays,
      blackoutDates: cleanedBlackoutDates,
    },
    select: {
      id: true,
      availableDays: true,
      blackoutDates: true,
    },
  });
}

/**
 * Mengubah visibilitas profil capster di direktori owner.
 */
export async function toggleCapsterProfileVisibility(
  userId: string,
  isProfileVisible: boolean,
  client: PrismaTransaction = prisma
) {
  return await client.capsterProfile.update({
    where: { userId },
    data: { isProfileVisible },
    select: { id: true, isProfileVisible: true },
  });
}

/**
 * Mengambil profil publik Capster untuk Owner/Admin (atau capster pemilik profil itu sendiri).
 * - Capster lain dan anonim ditolak.
 * - Jika isProfileVisible = false: hanya boleh dilihat owner yang punya booking PENDING/ACCEPTED/COMPLETED
 *   dengan capster itu, capster pemiliknya sendiri, atau admin.
 * - Nomor WhatsApp HANYA disertakan jika viewer adalah OWNER dengan booking ACCEPTED aktif bersama capster.
 * - Persentase kehadiran dihitung hanya jika (COMPLETED + NO_SHOW aktif) >= 5.
 * - Tidak pernah menyertakan pendapatan, rekening, alasan batal, atau jumlah NO_SHOW mentah.
 */
export async function getCapsterPublicProfile(
  capsterProfileId: string,
  viewer: ProfileViewerContext,
  client: PrismaTransaction = prisma
): Promise<CapsterPublicProfileDTO> {
  if (!viewer?.userId) {
    throw new DomainError("UNAUTHORIZED");
  }

  const capster = await client.capsterProfile.findUnique({
    where: { id: capsterProfileId },
    select: {
      id: true,
      userId: true,
      experienceYears: true,
      skills: true,
      portfolio: true,
      certificates: true,
      isProfileVisible: true,
      availableDays: true,
      blackoutDates: true,
      reliabilityScore: true,
      completedShiftsCount: true,
      noShowCount: true,
      lateCancelCount: true,
      avgResponseMinutes: true,
      kycStatus: true,
      tier: true,
      whatsapp: true,
      user: {
        select: {
          name: true,
          avatarUrl: true,
          phone: true,
          suspendedAt: true,
        },
      },
    },
  });

  if (!capster || capster.user.suspendedAt !== null) {
    throw new DomainError("NOT_FOUND", "Profil capster tidak ditemukan.");
  }

  const isSelfCapster = viewer.role === "CAPSTER" && viewer.userId === capster.userId;
  if (viewer.role !== "OWNER" && viewer.role !== "ADMIN" && !isSelfCapster) {
    throw new DomainError("FORBIDDEN", "Anda tidak memiliki izin untuk melihat profil capster ini.");
  }

  if (!capster.isProfileVisible && viewer.role === "OWNER") {
    if (!viewer.barberProfileId) {
      throw new DomainError("NOT_FOUND", "Profil capster tidak ditemukan.");
    }
    const relationCount = await client.booking.count({
      where: {
        capsterId: capsterProfileId,
        status: { in: ["PENDING", "ACCEPTED", "COMPLETED"] },
        shift: { shopId: viewer.barberProfileId },
      },
    });
    if (relationCount === 0) {
      throw new DomainError("NOT_FOUND", "Profil capster tidak ditemukan.");
    }
  }

  // WhatsApp HANYA jika owner punya booking ACCEPTED dengan capster ini
  let whatsapp: string | null = null;
  let isFavorite = false;
  if (viewer.role === "OWNER" && viewer.barberProfileId) {
    const [acceptedCount, favoriteRow] = await Promise.all([
      client.booking.count({
        where: {
          capsterId: capsterProfileId,
          status: "ACCEPTED",
          shift: { shopId: viewer.barberProfileId },
        },
      }),
      client.favoriteCapster.findUnique({
        where: {
          shopId_capsterId: {
            shopId: viewer.barberProfileId,
            capsterId: capsterProfileId,
          },
        },
        select: { id: true },
      }),
    ]);
    if (acceptedCount > 0) {
      whatsapp = capster.whatsapp || capster.user.phone || null;
    }
    isFavorite = Boolean(favoriteRow);
  }

  // Kehadiran & jumlah shift selesai (NO_SHOW yang dibalik ke COMPLETED sudah berstatus COMPLETED)
  const [completedCount, noShowCount, ratingSummary, rawReviews, userMedia] = await Promise.all([
    client.booking.count({
      where: { capsterId: capsterProfileId, status: "COMPLETED" },
    }),
    client.booking.count({
      where: { capsterId: capsterProfileId, status: "NO_SHOW" },
    }),
    getCapsterRating(capster.userId, 1),
    client.review.findMany({
      where: {
        revieweeId: capster.userId,
        ...visibleReviewWhere,
        reviewer: { role: "OWNER" },
      },
      select: {
        id: true,
        rating: true,
        comment: true,
        createdAt: true,
        booking: {
          select: {
            shift: {
              select: {
                title: true,
                shop: { select: { shopName: true } },
              },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
    client.media.findMany({
      where: {
        ownerUserId: capster.userId,
        removedAt: null,
        kind: { in: ["PORTFOLIO", "CERTIFICATE"] },
      },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true, kind: true, label: true },
    }),
  ]);

  const portfolioMediaUrls = userMedia
    .filter((m) => m.kind === "PORTFOLIO")
    .map((m) => `/api/media/${m.id}`);
  const mergedPortfolioUrls = Array.from(
    new Set([...portfolioMediaUrls, ...(capster.portfolio ?? [])])
  );
  const certificateMediaLabels = userMedia
    .filter((m) => m.kind === "CERTIFICATE" && m.label)
    .map((m) => m.label as string);
  const mergedCertificates = Array.from(
    new Set([...(capster.certificates ?? []), ...certificateMediaLabels])
  );

  const totalAttendanceEvents = completedCount + noShowCount;
  const attendanceRate =
    totalAttendanceEvents >= 5 ? Math.round((completedCount / totalAttendanceEvents) * 100) : null;

  const totalHistory =
    (capster.completedShiftsCount ?? 0) +
    (capster.noShowCount ?? 0) +
    (capster.lateCancelCount ?? 0);

  return {
    id: capster.id,
    name: capster.user.name,
    avatarUrl: capster.user.avatarUrl,
    experienceYears: capster.experienceYears,
    skills: capster.skills,
    certificates: mergedCertificates,
    portfolioUrls: mergedPortfolioUrls,
    isProfileVisible: capster.isProfileVisible,
    availableDays: capster.availableDays ?? [0, 1, 2, 3, 4, 5, 6],
    blackoutDates: capster.blackoutDates ?? [],
    reliabilityScore: capster.reliabilityScore ?? 100,
    isNewPartner: totalHistory < NEW_PARTNER_MIN_HISTORY,
    avgResponseMinutes: capster.avgResponseMinutes ?? null,
    kycStatus: capster.kycStatus,
    tier: capster.tier,
    isFavorite,
    whatsapp,
    averageRating: ratingSummary.averageRating,
    totalReviews: ratingSummary.totalReviews,
    completedShiftsCount: completedCount,
    attendanceRate,
    reviews: rawReviews.map((r) => ({
      id: r.id,
      rating: r.rating,
      comment: r.comment,
      createdAt: r.createdAt,
      shiftTitle: r.booking.shift.title,
      shopName: r.booking.shift.shop.shopName,
    })),
  };
}

/**
 * Mengambil profil barbershop untuk Capster (dan Admin).
 * - Owner tidak dapat melihat profil barbershop milik owner lain.
 * - Nomor WhatsApp toko HANYA disertakan jika capster memiliki booking ACCEPTED di toko tersebut.
 */
export async function getBarbershopPublicProfile(
  shopId: string,
  viewer: ProfileViewerContext,
  client: PrismaTransaction = prisma
): Promise<BarbershopPublicProfileDTO> {
  if (!viewer?.userId) {
    throw new DomainError("UNAUTHORIZED");
  }

  const shop = await client.barberProfile.findUnique({
    where: { id: shopId },
    select: {
      id: true,
      userId: true,
      shopName: true,
      address: true,
      city: true,
      latitude: true,
      longitude: true,
      chairCount: true,
      openTime: true,
      closeTime: true,
      openDays: true,
      sop: true,
      whatsapp: true,
      user: {
        select: { suspendedAt: true },
      },
    },
  });

  if (!shop || shop.user.suspendedAt !== null) {
    throw new DomainError("NOT_FOUND", "Profil barbershop tidak ditemukan.");
  }

  const isOwnShop = viewer.role === "OWNER" && viewer.userId === shop.userId;
  if (viewer.role !== "CAPSTER" && viewer.role !== "ADMIN" && !isOwnShop) {
    throw new DomainError("FORBIDDEN", "Anda tidak memiliki izin untuk melihat profil barbershop ini.");
  }

  let whatsapp: string | null = null;
  if (viewer.role === "CAPSTER") {
    const acceptedCount = await client.booking.count({
      where: {
        status: "ACCEPTED",
        capster: { userId: viewer.userId },
        shift: { shopId },
      },
    });
    if (acceptedCount > 0) {
      whatsapp = shop.whatsapp;
    }
  }

  const [completedShiftsCount, ratingSummary, rawReviews, shopMedia] = await Promise.all([
    client.booking.count({
      where: { shift: { shopId }, status: "COMPLETED" },
    }),
    getBarbershopRating(shopId, 1),
    client.review.findMany({
      where: {
        revieweeId: shop.userId,
        ...visibleReviewWhere,
        reviewer: { role: "CAPSTER" },
        booking: { shift: { shopId } },
      },
      select: {
        id: true,
        rating: true,
        comment: true,
        createdAt: true,
        reviewer: { select: { name: true } },
        booking: { select: { shift: { select: { title: true } } } },
      },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
    client.media.findMany({
      where: {
        ownerUserId: shop.userId,
        removedAt: null,
        kind: "SHOP_PHOTO",
      },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true },
    }),
  ]);

  return {
    id: shop.id,
    shopName: shop.shopName,
    address: shop.address,
    city: shop.city,
    latitude: shop.latitude,
    longitude: shop.longitude,
    chairCount: shop.chairCount,
    openTime: shop.openTime,
    closeTime: shop.closeTime,
    openDays: shop.openDays,
    sop: shop.sop,
    shopPhotoUrls: shopMedia.map((m) => `/api/media/${m.id}`),
    whatsapp,
    averageRating: ratingSummary.averageRating,
    totalReviews: ratingSummary.totalReviews,
    completedShiftsCount,
    reviews: rawReviews.map((r) => ({
      id: r.id,
      rating: r.rating,
      comment: r.comment,
      createdAt: r.createdAt,
      shiftTitle: r.booking.shift.title,
      capsterFirstName: (r.reviewer.name || "Capster").trim().split(/\s+/)[0],
    })),
  };
}

/**
 * Mengambil daftar direktori capster untuk Owner/Admin (20 per halaman, paginasi nomor halaman).
 * - Hanya profil dengan isProfileVisible = true dan akun tidak ditangguhkan.
 * - Agregasi rating menggunakan SATU query terkelompok (groupBy pada revieweeId) sehingga jumlah query
 *   konstan (2 query) terlepas dari jumlah kartu.
 * - Rating di direktori hanya ditampilkan jika total ulasan >= 3 (fungsi bersama computeRatingFromAggregate).
 */
export async function getCapsterDirectory(
  viewer: ProfileViewerContext,
  filter: CapsterDirectoryFilter = {},
  client: PrismaTransaction = prisma
): Promise<CapsterDirectoryResult> {
  if (!viewer?.userId) {
    throw new DomainError("UNAUTHORIZED");
  }
  if (viewer.role !== "OWNER" && viewer.role !== "ADMIN") {
    throw new DomainError("FORBIDDEN", "Hanya pemilik barbershop yang dapat mengakses direktori capster.");
  }

  const page = Math.max(1, filter.page ?? 1);
  const limit = 20;
  const sort = filter.sort ?? "rating";

  if (filter.onlyFavorites && !viewer.barberProfileId) {
    return { items: [], total: 0, page: 1, totalPages: 1 };
  }

  const favoriteIds = viewer.barberProfileId
    ? await getFavoriteCapsterIdsSet(viewer.barberProfileId, client)
    : new Set<string>();

  const where: Prisma.CapsterProfileWhereInput = {
    isProfileVisible: true,
    user: { suspendedAt: null },
    ...(filter.onlyFavorites && viewer.barberProfileId
      ? { favoritedBy: { some: { shopId: viewer.barberProfileId } } }
      : {}),
    ...(filter.skills && filter.skills.length > 0 ? { skills: { hasSome: filter.skills } } : {}),
    ...(filter.minExperience !== undefined && filter.minExperience > 0
      ? { experienceYears: { gte: filter.minExperience } }
      : {}),
  };

  // Query 1: Ambil profil capster yang lolos filter dasar
  const capsters = await client.capsterProfile.findMany({
    where,
    select: {
      id: true,
      userId: true,
      experienceYears: true,
      skills: true,
      availableDays: true,
      blackoutDates: true,
      reliabilityScore: true,
      completedShiftsCount: true,
      noShowCount: true,
      lateCancelCount: true,
      avgResponseMinutes: true,
      kycStatus: true,
      tier: true,
      user: {
        select: {
          name: true,
          avatarUrl: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  if (capsters.length === 0) {
    return { items: [], total: 0, page: 1, totalPages: 1 };
  }

  // Query 2: SATU query terkelompok untuk agregasi rating seluruh capster (memakai index revieweeId)
  const userIds = capsters.map((c) => c.userId);
  const groupedReviews = await client.review.groupBy({
    by: ["revieweeId"],
    where: {
      revieweeId: { in: userIds },
      ...visibleReviewWhere,
      reviewer: { role: "OWNER" },
    },
    _avg: { rating: true },
    _count: { rating: true },
  });

  const ratingMap = new Map<string, { averageRating: number | null; totalReviews: number }>();
  for (const g of groupedReviews) {
    ratingMap.set(g.revieweeId, computeRatingFromAggregate(g._avg.rating, g._count.rating, 3));
  }

  const nowUtc = new Date();
  const targetSkills = filter.skills ?? [];
  const enriched: CapsterDirectoryCardDTO[] = [];
  for (const c of capsters) {
    const r = ratingMap.get(c.userId) ?? { averageRating: null, totalReviews: 0 };
    if (filter.minRating !== undefined && filter.minRating > 0) {
      if (r.averageRating === null || r.averageRating < filter.minRating) {
        continue;
      }
    }
    const todayCheck = checkCapsterAvailabilityForDate(c, nowUtc);
    const totalHistory =
      (c.completedShiftsCount ?? 0) +
      (c.noShowCount ?? 0) +
      (c.lateCancelCount ?? 0);
    const reliabilityScore = c.reliabilityScore ?? 100;
    const isFavorite = favoriteIds.has(c.id);
    const matchScore =
      sort === "best_match"
        ? computeCapsterMatchScore({
            capsterSkills: c.skills,
            targetSkills,
            reliabilityScore,
            averageRating: r.averageRating,
            distanceKm: null,
            isFavorite,
            kycStatus: c.kycStatus,
            tier: c.tier,
          })
        : undefined;

    enriched.push({
      id: c.id,
      name: c.user.name,
      avatarUrl: c.user.avatarUrl,
      experienceYears: c.experienceYears,
      skills: c.skills,
      averageRating: r.averageRating,
      totalReviews: r.totalReviews,
      isAvailableToday: todayCheck.isAvailableOnDate,
      unavailableTodayReason: todayCheck.reason,
      reliabilityScore,
      isNewPartner: totalHistory < NEW_PARTNER_MIN_HISTORY,
      avgResponseMinutes: c.avgResponseMinutes ?? null,
      kycStatus: c.kycStatus,
      tier: c.tier,
      isFavorite,
      ...(matchScore !== undefined ? { matchScore } : {}),
    });
  }

  enriched.sort((a, b) => {
    if (sort === "best_match") {
      const diff = (b.matchScore ?? 0) - (a.matchScore ?? 0);
      if (diff !== 0) return diff;
      if (b.isFavorite !== a.isFavorite) {
        return b.isFavorite ? 1 : -1;
      }
      if (b.reliabilityScore !== a.reliabilityScore) {
        return b.reliabilityScore - a.reliabilityScore;
      }
      return (b.averageRating ?? 0) - (a.averageRating ?? 0);
    }
    if (sort === "experience") {
      return (b.experienceYears ?? 0) - (a.experienceYears ?? 0);
    }
    // Urut berdasarkan rating (yang punya rating >= 3 ulasan di atas, sisanya di bawah)
    if (a.averageRating !== null && b.averageRating === null) return -1;
    if (a.averageRating === null && b.averageRating !== null) return 1;
    if (a.averageRating !== null && b.averageRating !== null && b.averageRating !== a.averageRating) {
      return b.averageRating - a.averageRating;
    }
    if (b.totalReviews !== a.totalReviews) {
      return b.totalReviews - a.totalReviews;
    }
    return (b.experienceYears ?? 0) - (a.experienceYears ?? 0);
  });

  const total = enriched.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(page, totalPages);
  const items = enriched.slice((safePage - 1) * limit, safePage * limit);

  return {
    items,
    total,
    page: safePage,
    totalPages,
  };
}

export type FeaturedCapsterTodayStatus = "TERSEDIA" | "SEDANG_BERTUGAS" | "SEDANG_LIBUR";

export interface FeaturedCapsterDTO {
  id: string;
  userId: string;
  name: string;
  avatarUrl: string | null;
  experienceYears: number | null;
  skills: string[];
  city: string | null;
  expectedRate: number | null;
  completedShiftsCount: number;
  uniqueShopsCount: number;
  favoritesCount: number;
  reliabilityScore: number;
  averageRating: number | null;
  totalReviews: number;
  kycStatus: KycStatus;
  tier: CapsterTier;
  todayStatus: FeaturedCapsterTodayStatus;
}

/**
 * Mengambil maksimal `limit` (default 3) profil capster terbaik dari database untuk halaman utama.
 * - Hanya mengambil capster dengan `isProfileVisible: true` dan `user.suspendedAt: null`.
 * - Menghitung metrik nyata: jumlah booking COMPLETED, jumlah barbershop unik (shopId) yang pernah
 *   memakai jasanya, jumlah FavoriteCapster, reliabilityScore, averageRating, dan kycStatus.
 * - Mengurutkan berdasarkan kombinasi terbanyak dipilih barbershop (uniqueShopsCount & completedShiftsCount),
 *   lalu reliabilityScore, averageRating, dan kycStatus === "VERIFIED".
 */
export async function getTopFeaturedCapsters(
  limit: number = 3,
  nowUtc: Date = new Date(),
  client: PrismaTransaction = prisma
): Promise<FeaturedCapsterDTO[]> {
  try {
    const capsters = await client.capsterProfile.findMany({
      where: {
        isProfileVisible: true,
        user: { suspendedAt: null },
      },
      select: {
        id: true,
        userId: true,
        experienceYears: true,
        skills: true,
        dailyRate: true,
        city: true,
        isAvailable: true,
        availableDays: true,
        blackoutDates: true,
        reliabilityScore: true,
        completedShiftsCount: true,
        kycStatus: true,
        tier: true,
        createdAt: true,
        user: {
          select: {
            name: true,
            avatarUrl: true,
          },
        },
        _count: {
          select: {
            favoritedBy: true,
          },
        },
        bookings: {
          where: {
            status: { in: ["COMPLETED", "ACCEPTED"] },
          },
          select: {
            status: true,
            agreedPayAmount: true,
            shift: {
              select: {
                shopId: true,
                payAmount: true,
                date: true,
                startAt: true,
                endAt: true,
                status: true,
              },
            },
          },
        },
      },
    });

    if (capsters.length === 0) {
      return [];
    }

    const userIds = capsters.map((c) => c.userId);

    const [groupedReviews, approvedAvatars] = await Promise.all([
      client.review.groupBy({
        by: ["revieweeId"],
        where: {
          revieweeId: { in: userIds },
          ...visibleReviewWhere,
          reviewer: { role: "OWNER" },
        },
        _avg: { rating: true },
        _count: { rating: true },
      }),
      client.media.findMany({
        where: {
          ownerUserId: { in: userIds },
          kind: "AVATAR",
          removedAt: null,
        },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          ownerUserId: true,
        },
      }),
    ]);

    const ratingMap = new Map<string, { averageRating: number | null; totalReviews: number }>();
    for (const g of groupedReviews) {
      const count = g._count.rating;
      const avg = g._avg.rating !== null && count > 0 ? Math.round(g._avg.rating * 10) / 10 : null;
      ratingMap.set(g.revieweeId, { averageRating: avg, totalReviews: count });
    }

    const avatarMediaByUser = new Map<string, string>();
    for (const m of approvedAvatars) {
      if (!avatarMediaByUser.has(m.ownerUserId)) {
        avatarMediaByUser.set(m.ownerUserId, `/api/media/${m.id}`);
      }
    }

    const todayWib = getWibDateString(nowUtc);

    const items: (FeaturedCapsterDTO & { createdAtMs: number })[] = capsters.map((c) => {
      const completedBookings = c.bookings.filter((b) => b.status === "COMPLETED");
      const uniqueShopIds = new Set<string>();
      let completedPaySum = 0;
      let completedPayCount = 0;

      for (const b of completedBookings) {
        if (b.shift?.shopId) {
          uniqueShopIds.add(b.shift.shopId);
        }
        const effectivePay = b.agreedPayAmount ?? b.shift?.payAmount ?? 0;
        if (effectivePay > 0) {
          completedPaySum += effectivePay;
          completedPayCount += 1;
        }
      }

      const hasActiveDutyToday = c.bookings.some((b) => {
        if (b.status !== "ACCEPTED" || !b.shift) return false;
        if (b.shift.status === "CANCELLED" || b.shift.status === "COMPLETED") return false;
        const shiftStartWib = getWibDateString(b.shift.startAt ?? b.shift.date);
        const shiftEndWib = getWibDateString(b.shift.endAt ?? b.shift.date);
        return shiftStartWib === todayWib || shiftEndWib === todayWib;
      });

      const availabilityToday = checkCapsterAvailabilityForDate(c, nowUtc);
      let todayStatus: FeaturedCapsterTodayStatus = "TERSEDIA";
      if (hasActiveDutyToday) {
        todayStatus = "SEDANG_BERTUGAS";
      } else if (!c.isAvailable || !availabilityToday.isAvailableOnDate) {
        todayStatus = "SEDANG_LIBUR";
      }

      const avgCompletedRate =
        completedPayCount > 0 ? Math.round(completedPaySum / completedPayCount) : null;
      const expectedRate =
        c.dailyRate && c.dailyRate > 0 ? c.dailyRate : avgCompletedRate;

      const completedShiftsCount = Math.max(
        c.completedShiftsCount ?? 0,
        completedBookings.length
      );
      const uniqueShopsCount = uniqueShopIds.size;
      const favoritesCount = c._count.favoritedBy ?? 0;
      const reliabilityScore = c.reliabilityScore ?? 100;
      const ratingInfo = ratingMap.get(c.userId) ?? { averageRating: null, totalReviews: 0 };

      const verifiedAvatarUrl =
        avatarMediaByUser.get(c.userId) ??
        (c.user.avatarUrl && !c.user.avatarUrl.startsWith("/api/media/")
          ? c.user.avatarUrl
          : null);

      return {
        id: c.id,
        userId: c.userId,
        name: c.user.name,
        avatarUrl: verifiedAvatarUrl,
        experienceYears: c.experienceYears ?? null,
        skills: (c.skills ?? []).slice(0, 3),
        city: c.city ?? null,
        expectedRate,
        completedShiftsCount,
        uniqueShopsCount,
        favoritesCount,
        reliabilityScore,
        averageRating: ratingInfo.averageRating,
        totalReviews: ratingInfo.totalReviews,
        kycStatus: c.kycStatus,
        tier: c.tier,
        todayStatus,
        createdAtMs: c.createdAt.getTime(),
      };
    });

    items.sort((a, b) => {
      // 1. Kombinasi terbanyak dipilih barbershop (uniqueShopsCount & completedShiftsCount + favoritesCount)
      const aSelectionScore = a.uniqueShopsCount * 3 + a.completedShiftsCount * 2 + a.favoritesCount;
      const bSelectionScore = b.uniqueShopsCount * 3 + b.completedShiftsCount * 2 + b.favoritesCount;
      if (bSelectionScore !== aSelectionScore) {
        return bSelectionScore - aSelectionScore;
      }
      if (b.uniqueShopsCount !== a.uniqueShopsCount) {
        return b.uniqueShopsCount - a.uniqueShopsCount;
      }
      if (b.completedShiftsCount !== a.completedShiftsCount) {
        return b.completedShiftsCount - a.completedShiftsCount;
      }
      if (b.favoritesCount !== a.favoritesCount) {
        return b.favoritesCount - a.favoritesCount;
      }

      // 2. reliabilityScore
      if (b.reliabilityScore !== a.reliabilityScore) {
        return b.reliabilityScore - a.reliabilityScore;
      }

      // 3. averageRating
      const aRating = a.averageRating ?? 0;
      const bRating = b.averageRating ?? 0;
      if (bRating !== aRating) {
        return bRating - aRating;
      }

      // 4. kycStatus === "VERIFIED"
      const aVerified = a.kycStatus === "VERIFIED" ? 1 : 0;
      const bVerified = b.kycStatus === "VERIFIED" ? 1 : 0;
      if (bVerified !== aVerified) {
        return bVerified - aVerified;
      }

      // Tie-breaker: pengalaman atau waktu bergabung
      if ((b.experienceYears ?? 0) !== (a.experienceYears ?? 0)) {
        return (b.experienceYears ?? 0) - (a.experienceYears ?? 0);
      }
      return a.createdAtMs - b.createdAtMs;
    });

    return items.slice(0, Math.max(1, limit)).map((item) => ({
      id: item.id,
      userId: item.userId,
      name: item.name,
      avatarUrl: item.avatarUrl,
      experienceYears: item.experienceYears,
      skills: item.skills,
      city: item.city,
      expectedRate: item.expectedRate,
      completedShiftsCount: item.completedShiftsCount,
      uniqueShopsCount: item.uniqueShopsCount,
      favoritesCount: item.favoritesCount,
      reliabilityScore: item.reliabilityScore,
      averageRating: item.averageRating,
      totalReviews: item.totalReviews,
      kycStatus: item.kycStatus,
      tier: item.tier,
      todayStatus: item.todayStatus,
    }));
  } catch {
    return [];
  }
}


import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { DomainError } from "../errors";
import { createNotification } from "./notifications";
import { recalculateCapsterReliability } from "./reliability";
import { emitRealtimeEvent } from "@/server/realtime/event-bus";

export type PrismaTransaction = Prisma.TransactionClient;

export interface CreateReviewParams {
  bookingId: string;
  reviewerUserId: string;
  rating: number;
  comment?: string | null;
}

/**
 * Service Pembuatan Review Dua Arah:
 * - Booking harus berstatus COMPLETED
 * - Reviewer harus pihak terkait: owner shop ATAU capster pemilik booking
 * - revieweeId diturunkan di server dari booking (owner -> user capster, capster -> user owner)
 * - Reviewer tidak boleh me-review diri sendiri (Review_not_self_review_check)
 * - Maksimal 14 hari setelah booking.completedAt (atau booking.updatedAt jika completedAt null)
 * - Rating wajib integer 1 - 5
 * - Comment opsional: jika diisi wajib 5 - 500 karakter
 * - Idempotensi / submit ganda: tangkap P2002 dan ubah jadi DomainError("ALREADY_PROCESSED")
 */
export async function createReview(
  params: CreateReviewParams,
  tx?: PrismaTransaction
) {
  let realtimeContext: {
    ownerUserId: string;
    capsterUserId: string;
    shiftId: string;
  } | null = null;

  const execute = async (client: PrismaTransaction) => {
    const { bookingId, reviewerUserId, rating, comment } = params;

    // 1. Validasi rating integer 1 - 5
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new DomainError(
        "VALIDATION_ERROR",
        "Rating harus berupa angka bulat antara 1 hingga 5."
      );
    }

    // 2. Validasi komentar opsional (5 - 500 karakter)
    let trimmedComment: string | null = null;
    if (comment !== undefined && comment !== null) {
      const trimmed = comment.trim();
      if (trimmed.length > 0) {
        if (trimmed.length < 5 || trimmed.length > 500) {
          throw new DomainError(
            "VALIDATION_ERROR",
            "Ulasan komentar harus memiliki panjang antara 5 hingga 500 karakter."
          );
        }
        trimmedComment = trimmed;
      }
    }

    // 3. Ambil booking beserta relasi Shift, BarberProfile, dan CapsterProfile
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
      throw new DomainError("NOT_FOUND", "Data booking tidak ditemukan.");
    }

    if (booking.status !== "COMPLETED") {
      throw new DomainError(
        "INVALID_STATUS",
        "Ulasan hanya dapat diberikan untuk booking yang sudah selesai (COMPLETED)."
      );
    }

    // 4. Periksa batas waktu 14 hari dari completedAt
    const completedTime = booking.completedAt ? new Date(booking.completedAt) : new Date(booking.updatedAt);
    const fourteenDaysMs = 14 * 24 * 60 * 60 * 1000;
    if (Date.now() - completedTime.getTime() > fourteenDaysMs) {
      throw new DomainError(
        "INVALID_STATUS",
        "Batas waktu pemberian ulasan (14 hari setelah shift selesai) telah berakhir."
      );
    }

    // 5. Tentukan revieweeId di server dan validasi otorisasi
    const ownerUserId = booking.shift.shop.userId;
    const capsterUserId = booking.capster.userId;

    let revieweeId: string;
    if (reviewerUserId === ownerUserId) {
      revieweeId = capsterUserId;
    } else if (reviewerUserId === capsterUserId) {
      revieweeId = ownerUserId;
    } else {
      throw new DomainError(
        "FORBIDDEN",
        "Anda tidak memiliki hak untuk memberikan ulasan pada booking ini."
      );
    }

    // 6. Buat review dengan penanganan P2002
    try {
      const review = await client.review.create({
        data: {
          bookingId,
          reviewerId: reviewerUserId,
          revieweeId,
          rating,
          comment: trimmedComment,
        },
      });

      if (reviewerUserId === ownerUserId) {
        await recalculateCapsterReliability(booking.capsterId, client);
      }

      // Notifikasi ke reviewee bahwa ulasan baru telah diterima
      await createNotification(client, {
        userId: revieweeId,
        type: "REVIEW_RECEIVED",
        data: {
          shiftTitle: booking.shift.title,
          rating,
          shiftId: booking.shiftId,
          bookingId,
        },
      });

      realtimeContext = {
        ownerUserId,
        capsterUserId,
        shiftId: booking.shiftId,
      };

      return review;
    } catch (err: unknown) {
      // Prisma Unique Constraint Violation
      if (
        typeof err === "object" &&
        err !== null &&
        "code" in err &&
        (err as { code: string }).code === "P2002"
      ) {
        throw new DomainError(
          "ALREADY_PROCESSED",
          "Anda sudah memberikan ulasan untuk shift ini."
        );
      }
      throw err;
    }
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
    }
    return result;
  }
}

import { visibleReviewWhere } from "@/lib/queries/review-helpers";

export { visibleReviewWhere };

/**
 * Fungsi bersama untuk menghitung ringkasan rating dari hasil agregasi Prisma.
 * Dipakai oleh halaman profil (minReviews = 1) dan direktori capster (minReviews = 3).
 */
export function computeRatingFromAggregate(
  avgRating: number | null | undefined,
  totalReviews: number,
  minReviews: number = 1
): { averageRating: number | null; totalReviews: number } {
  if (avgRating === null || avgRating === undefined || totalReviews < minReviews) {
    return {
      averageRating: null,
      totalReviews,
    };
  }
  return {
    averageRating: Number(avgRating.toFixed(1)),
    totalReviews,
  };
}

/**
 * Mendapatkan rata-rata rating dan jumlah review untuk Capster:
 * Dihitung dari semua review yang ditulis oleh OWNER untuk capster tersebut dan tidak disembunyikan.
 */
export async function getCapsterRating(capsterUserId: string, minReviews: number = 1) {
  const aggregate = await prisma.review.aggregate({
    where: {
      revieweeId: capsterUserId,
      ...visibleReviewWhere,
      reviewer: { role: "OWNER" },
    },
    _avg: {
      rating: true,
    },
    _count: {
      rating: true,
    },
  });

  return computeRatingFromAggregate(aggregate._avg.rating, aggregate._count.rating, minReviews);
}

/**
 * Mendapatkan rata-rata rating dan jumlah review untuk Barbershop:
 * Dihitung dari review yang ditulis oleh Capster untuk shift milik barbershop tersebut dan tidak disembunyikan.
 */
export async function getBarbershopRating(shopId: string, minReviews: number = 1) {
  const shop = await prisma.barberProfile.findUnique({
    where: { id: shopId },
    select: { userId: true },
  });

  if (!shop) {
    return { averageRating: null, totalReviews: 0 };
  }

  const aggregate = await prisma.review.aggregate({
    where: {
      revieweeId: shop.userId,
      ...visibleReviewWhere,
      reviewer: { role: "CAPSTER" },
      booking: {
        shift: {
          shopId,
        },
      },
    },
    _avg: {
      rating: true,
    },
    _count: {
      rating: true,
    },
  });

  return computeRatingFromAggregate(aggregate._avg.rating, aggregate._count.rating, minReviews);
}


import crypto from "crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { DomainError } from "@/server/errors";
import { checkCapsterAvailabilityForDate } from "@/lib/availability";
import { formatDateId, parseWibTimeToUtc } from "@/lib/format";
import {
  rebookFavoriteCapsterSchema,
  toggleFavoriteCapsterSchema,
  type RebookFavoriteCapsterInput,
} from "@/lib/validations/offer";
import { createManyNotifications, createNotification } from "./notifications";
import { emitRealtimeEvent } from "@/server/realtime/event-bus";

export type PrismaTransaction = Prisma.TransactionClient;

export const MAX_FAVORITE_CAPSTERS_PER_SHOP = 50;

function generatePin(): string {
  return crypto.randomInt(1000, 10000).toString();
}

/**
 * Mengambil kumpulan capsterId favorit milik satu barbershop dalam satu query.
 */
export async function getFavoriteCapsterIdsSet(
  shopId: string,
  client: PrismaTransaction = prisma
): Promise<Set<string>> {
  const rows = await client.favoriteCapster.findMany({
    where: { shopId },
    select: { capsterId: true },
  });
  return new Set(rows.map((r) => r.capsterId));
}

/**
 * Toggle simpan/hapus capster ke daftar Capster Langganan (Favorite Roster) milik barbershop.
 * - Terisolasi per shopId.
 * - Maksimal 50 capster langganan per barbershop.
 * - Menolak capster dengan isProfileVisible = false atau akun tersuspend.
 */
export async function toggleFavoriteCapster(params: {
  shopId: string;
  capsterProfileId: string;
  note?: string;
}) {
  const parsed = toggleFavoriteCapsterSchema.safeParse({
    capsterProfileId: params.capsterProfileId,
    note: params.note,
  });
  if (!parsed.success) {
    throw new DomainError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message || "Data capster langganan tidak valid."
    );
  }

  return prisma.$transaction(async (tx) => {
    const lockedShop = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "BarberProfile" WHERE id = ${params.shopId} FOR UPDATE
    `;
    if (!lockedShop || lockedShop.length === 0) {
      throw new DomainError("NOT_FOUND", "Profil barbershop tidak ditemukan.");
    }

    const capster = await tx.capsterProfile.findUnique({
      where: { id: parsed.data.capsterProfileId },
      select: {
        id: true,
        isProfileVisible: true,
        user: { select: { suspendedAt: true } },
      },
    });

    if (!capster || capster.user.suspendedAt !== null) {
      throw new DomainError(
        "NOT_FOUND",
        "Profil capster tidak ditemukan atau sedang ditangguhkan."
      );
    }

    if (!capster.isProfileVisible) {
      throw new DomainError(
        "FORBIDDEN",
        "Profil capster sedang disembunyikan dari direktori."
      );
    }

    const existing = await tx.favoriteCapster.findUnique({
      where: {
        shopId_capsterId: {
          shopId: params.shopId,
          capsterId: capster.id,
        },
      },
      select: { id: true },
    });

    if (existing) {
      await tx.favoriteCapster.delete({
        where: { id: existing.id },
      });
      return {
        isFavorite: false,
        capsterProfileId: capster.id,
      };
    }

    const count = await tx.favoriteCapster.count({
      where: { shopId: params.shopId },
    });
    if (count >= MAX_FAVORITE_CAPSTERS_PER_SHOP) {
      throw new DomainError(
        "VALIDATION_ERROR",
        `Maksimal ${MAX_FAVORITE_CAPSTERS_PER_SHOP} capster langganan per barbershop.`
      );
    }

    await tx.favoriteCapster.create({
      data: {
        shopId: params.shopId,
        capsterId: capster.id,
        note: parsed.data.note?.trim() || null,
      },
    });

    return {
      isFavorite: true,
      capsterProfileId: capster.id,
    };
  });
}

/**
 * Mengirim maksimal 1 notifikasi ringkasan (in-app + Web Push) ke setiap Capster Langganan aktif
 * yang tersedia (minimal pada salah satu tanggal shift berdasarkan availableDays & blackoutDates).
 */
export async function notifyFavoriteCapstersForNewShifts(
  tx: PrismaTransaction,
  params: {
    shopId: string;
    shifts: { id: string; title: string; startAt: Date }[];
  }
): Promise<number> {
  if (params.shifts.length === 0) return 0;

  const [shop, favorites] = await Promise.all([
    tx.barberProfile.findUnique({
      where: { id: params.shopId },
      select: { shopName: true },
    }),
    tx.favoriteCapster.findMany({
      where: {
        shopId: params.shopId,
        capster: {
          isProfileVisible: true,
          user: { suspendedAt: null },
        },
      },
      select: {
        capster: {
          select: {
            userId: true,
            availableDays: true,
            blackoutDates: true,
          },
        },
      },
    }),
  ]);

  if (!shop || favorites.length === 0) return 0;

  const sortedShifts = [...params.shifts].sort(
    (a, b) => a.startAt.getTime() - b.startAt.getTime()
  );
  const firstShift = sortedShifts[0];
  const startDateWib = formatDateId(firstShift.startAt);

  const notifications = favorites
    .filter((fav) =>
      sortedShifts.some(
        (s) => checkCapsterAvailabilityForDate(fav.capster, s.startAt).isAvailableOnDate
      )
    )
    .map((fav) => ({
      userId: fav.capster.userId,
      type: "FAVORITE_SHOP_NEW_SHIFT" as const,
      data: {
        shopName: shop.shopName,
        shiftTitle: firstShift.title,
        shiftId: firstShift.id,
        shiftCount: sortedShifts.length,
        startDateWib,
      },
    }));

  if (notifications.length === 0) return 0;

  await createManyNotifications(tx, notifications);
  return notifications.length;
}

/**
 * 1-Click Rebook ("Panggil Lagi"):
 * Dalam satu transaksi atomik, membuat Shift baru (lengkap dengan checkInPin 4 digit baru)
 * sekaligus Booking berstatus INVITED untuk capster target dan mengirim notifikasi SHIFT_INVITATION.
 */
export async function rebookFavoriteCapster(params: {
  ownerUserId: string;
  barberProfileId: string;
  input: RebookFavoriteCapsterInput;
  now?: Date;
}) {
  const parsed = rebookFavoriteCapsterSchema.safeParse(params.input);
  if (!parsed.success) {
    throw new DomainError(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message || "Data panggil lagi tidak valid."
    );
  }

  const valid = parsed.data;
  const now = params.now ?? new Date();
  const shiftDate = parseWibTimeToUtc(valid.date, "00:00");
  const startAt = parseWibTimeToUtc(valid.date, valid.startTime);
  const endAt = parseWibTimeToUtc(valid.date, valid.endTime);

  if (endAt <= startAt) {
    throw new DomainError(
      "VALIDATION_ERROR",
      "Jam selesai shift harus lebih akhir dari jam mulai."
    );
  }

  if (startAt <= now) {
    throw new DomainError(
      "VALIDATION_ERROR",
      "Tanggal dan jam mulai shift tidak boleh berada di masa lalu."
    );
  }

  const txResult = await prisma.$transaction(async (tx) => {
    const shop = await tx.barberProfile.findUnique({
      where: { id: params.barberProfileId },
      select: { id: true, userId: true, shopName: true },
    });

    if (!shop || shop.userId !== params.ownerUserId) {
      throw new DomainError(
        "FORBIDDEN",
        "Anda tidak memiliki izin untuk memanggil capster pada barbershop ini."
      );
    }

    const capster = await tx.capsterProfile.findUnique({
      where: { id: valid.capsterProfileId },
      include: {
        user: { select: { id: true, name: true, suspendedAt: true } },
      },
    });

    if (!capster || capster.user.suspendedAt !== null) {
      throw new DomainError(
        "NOT_FOUND",
        "Profil capster tidak ditemukan atau sedang ditangguhkan."
      );
    }

    if (!capster.isProfileVisible) {
      throw new DomainError(
        "FORBIDDEN",
        "Profil capster sedang disembunyikan dari direktori."
      );
    }

    const conflicting = await tx.booking.findFirst({
      where: {
        capsterId: capster.id,
        status: { in: ["ACCEPTED", "AWAITING_PAYMENT"] },
        shift: {
          startAt: { lt: endAt },
          endAt: { gt: startAt },
        },
      },
      select: { id: true },
    });

    if (conflicting) {
      throw new DomainError(
        "INVALID_STATUS",
        "Capster sudah memiliki shift lain yang diterima pada jam yang bertabrakan."
      );
    }

    const shift = await tx.shift.create({
      data: {
        shopId: shop.id,
        title: valid.title,
        date: shiftDate,
        startTime: valid.startTime,
        endTime: valid.endTime,
        startAt,
        endAt,
        payType: "FLAT",
        payAmount: valid.payAmount,
        checkInPin: generatePin(),
        capsterCount: 1,
        minExperienceYears: valid.minExperienceYears ?? null,
        requiredSkills: valid.requiredSkills ?? [],
        notes: valid.notes?.trim() || null,
        status: "OPEN",
      },
    });

    const booking = await tx.booking.create({
      data: {
        shiftId: shift.id,
        capsterId: capster.id,
        status: "INVITED",
        notes: valid.notes?.trim() || null,
        invitedAt: now,
        respondedAt: null,
      },
    });

    await createNotification(tx, {
      userId: capster.user.id,
      type: "SHIFT_INVITATION",
      data: {
        shiftId: shift.id,
        bookingId: booking.id,
        shiftTitle: shift.title,
        actorName: shop.shopName,
      },
    });

    return { shift, booking, capsterUserId: capster.user.id };
  });

  const userIds = [params.ownerUserId, txResult.capsterUserId];
  emitRealtimeEvent({
    topic: "SHIFT_UPDATED",
    roles: ["CAPSTER", "OWNER", "ADMIN"],
    shiftId: txResult.shift.id,
  });
  emitRealtimeEvent({
    topic: "BOOKING_UPDATED",
    userIds,
    roles: ["ADMIN"],
    bookingId: txResult.booking.id,
    shiftId: txResult.shift.id,
  });
  emitRealtimeEvent({
    topic: "NOTIFICATION_UPDATED",
    userIds,
    roles: ["ADMIN"],
    bookingId: txResult.booking.id,
    shiftId: txResult.shift.id,
  });

  return { shift: txResult.shift, booking: txResult.booking };
}


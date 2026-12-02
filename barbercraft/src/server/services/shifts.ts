import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { DomainError } from "../errors";
import { getWibDateString, parseWibTimeToUtc } from "@/lib/format";
import {
  createBulkShiftsSchema,
  createShiftTemplateSchema,
  type CreateBulkShiftsInput,
  type CreateShiftInput,
  type CreateShiftTemplateInput,
} from "@/lib/validations/shift";
import { assertShiftTransition } from "../lifecycle";
import {
  createNotification,
  createManyNotifications,
  cleanupOldNotifications,
} from "./notifications";
import { recordEarning } from "./wallet";
import { recalculateCapsterReliability } from "./reliability";
import { notifyFavoriteCapstersForNewShifts } from "./favorites";
import { broadcastUrgentShift } from "./urgent";
import { isUrgentShift } from "@/lib/urgent";
import { emitRealtimeEvent } from "@/server/realtime/event-bus";

export type PrismaTransaction = Prisma.TransactionClient;

export const MAX_SHIFT_TEMPLATES_PER_SHOP = 10;

export function generateCheckInPin(): string {
  return crypto.randomInt(1000, 10000).toString();
}

/**
 * Sinkronisasi status shift berdasarkan kuota capsterCount dan booking:
 * - Jika shift sudah COMPLETED atau CANCELLED, status tidak boleh ditimpa kembali.
 * - Shift menjadi COMPLETED jika:
 *   1. Waktu shift sudah selesai (now >= shift.endAt).
 *   2. Semua booking yang pernah diterima (ACCEPTED, COMPLETED, NO_SHOW) sudah tidak ada yang berstatus ACCEPTED
 *      (semuanya sudah COMPLETED atau NO_SHOW).
 *   3. Setidaknya ada satu booking yang COMPLETED atau NO_SHOW (bukan shift kosong tanpa pemenuhan).
 *   Saat shift menjadi COMPLETED: semua booking PENDING yang tersisa otomatis diubah menjadi REJECTED
 *   dalam transaksi yang sama.
 * - Jika belum memenuhi syarat COMPLETED:
 *   - Jika acceptedCount >= shift.capsterCount -> BOOKED
 *   - Jika tidak -> OPEN
 */
export async function syncShiftStatus(
  tx: PrismaTransaction,
  shiftId: string
): Promise<"OPEN" | "BOOKED" | "COMPLETED" | "CANCELLED"> {
  const shift = await tx.shift.findUnique({
    where: { id: shiftId },
    select: {
      id: true,
      title: true,
      status: true,
      capsterCount: true,
      endAt: true,
      shop: { select: { userId: true } },
    },
  });

  if (!shift) {
    throw new DomainError("NOT_FOUND", "Shift tidak ditemukan.");
  }

  // Jika shift sudah COMPLETED atau CANCELLED, status tidak boleh ditimpa kembali
  if (shift.status === "COMPLETED" || shift.status === "CANCELLED") {
    return shift.status;
  }

  const now = new Date();
  const isShiftEnded = now >= new Date(shift.endAt);

  // Ambil hitungan booking berdasarkan status
  const acceptedCount = await tx.booking.count({
    where: { shiftId, status: "ACCEPTED" },
  });
  const completedCount = await tx.booking.count({
    where: { shiftId, status: "COMPLETED" },
  });
  const noShowCount = await tx.booking.count({
    where: { shiftId, status: "NO_SHOW" },
  });

  const totalFinishedAccepted = completedCount + noShowCount;

  // Syarat shift COMPLETED:
  // 1. now >= endAt
  // 2. Tidak ada booking ACCEPTED yang tersisa (acceptedCount === 0)
  // 3. Setidaknya satu booking sudah COMPLETED atau NO_SHOW (totalFinishedAccepted > 0)
  if (isShiftEnded && acceptedCount === 0 && totalFinishedAccepted > 0) {
    assertShiftTransition(shift.status, "COMPLETED");

    await tx.shift.update({
      where: { id: shiftId },
      data: { status: "COMPLETED" },
    });

    // Otomatis tolak semua booking PENDING yang tersisa dalam transaksi yang sama
    const pendingBookings = await tx.booking.findMany({
      where: { shiftId, status: "PENDING" },
      include: { capster: { select: { userId: true } } },
    });

    await tx.booking.updateMany({
      where: {
        shiftId,
        status: "PENDING",
      },
      data: {
        status: "REJECTED",
        cancelledAt: now,
        cancelledBy: "SYSTEM",
      },
    });

    // Kirim notifikasi ke pelamar PENDING yang ditolak
    if (pendingBookings.length > 0) {
      const notifs = pendingBookings.map((b) => ({
        userId: b.capster.userId,
        type: "APPLICANT_REJECTED" as const,
        data: {
          shiftTitle: shift.title,
          shiftId: shift.id,
          bookingId: b.id,
        },
      }));
      await createManyNotifications(tx, notifs);
    }

    // Notifikasi ke Owner bahwa shift selesai
    await createNotification(tx, {
      userId: shift.shop.userId,
      type: "SHIFT_COMPLETED",
      data: {
        shiftTitle: shift.title,
        shiftId: shift.id,
      },
    });

    return "COMPLETED";
  }

  let newStatus: "OPEN" | "BOOKED" = "OPEN";
  if (acceptedCount >= shift.capsterCount) {
    newStatus = "BOOKED";
  }

  if (shift.status !== newStatus) {
    assertShiftTransition(shift.status, newStatus);
    await tx.shift.update({
      where: { id: shiftId },
      data: { status: newStatus },
    });

    // Jika berubah menjadi BOOKED, beri notifikasi ke Owner bahwa shift penuh
    if (newStatus === "BOOKED") {
      await createNotification(tx, {
        userId: shift.shop.userId,
        type: "SHIFT_BOOKED",
        data: {
          shiftTitle: shift.title,
          shiftId: shift.id,
        },
      });
    }
  }

  return newStatus;
}

export interface CreateShiftParams {
  shopId: string;
  data: CreateShiftInput;
  now?: Date;
}

export async function createShift(
  params: CreateShiftParams,
  client: PrismaTransaction = prisma
) {
  const { shopId, data } = params;
  const now = params.now ?? new Date();

  if (
    typeof data.payAmount !== "number" ||
    !Number.isInteger(data.payAmount) ||
    data.payAmount <= 0
  ) {
    throw new DomainError("VALIDATION_ERROR", "Tarif per shift harus berupa bilangan bulat positif.");
  }

  const shiftDate = parseWibTimeToUtc(data.date, "00:00");
  const startAt = parseWibTimeToUtc(data.date, data.startTime);
  const endAt = parseWibTimeToUtc(data.date, data.endTime);

  if (endAt <= startAt) {
    throw new DomainError("VALIDATION_ERROR", "Jam selesai shift harus lebih akhir dari jam mulai.");
  }

  const shiftData = {
    shopId,
    title: data.title,
    date: shiftDate,
    startTime: data.startTime,
    endTime: data.endTime,
    startAt,
    endAt,
    payAmount: data.payAmount,
    checkInPin: generateCheckInPin(),
    capsterCount: data.capsterCount,
    minExperienceYears: data.minExperienceYears ?? null,
    requiredSkills: data.requiredSkills,
    notes: data.notes || null,
    status: "OPEN" as const,
  };

  const shouldUrgentBroadcast = isUrgentShift(startAt, now, "OPEN");

  let createdShift;
  if (data.notifyFavorites || shouldUrgentBroadcast) {
    const runWithTx = async (tx: PrismaTransaction) => {
      const created = await tx.shift.create({ data: shiftData });
      if (data.notifyFavorites) {
        await notifyFavoriteCapstersForNewShifts(tx, {
          shopId,
          shifts: [created],
        });
      }
      if (shouldUrgentBroadcast) {
        await broadcastUrgentShift(tx, { shiftId: created.id, now });
      }
      return (await tx.shift.findUnique({ where: { id: created.id } })) ?? created;
    };

    if (client === prisma) {
      createdShift = await prisma.$transaction(runWithTx);
    } else {
      return await runWithTx(client);
    }
  } else {
    createdShift = await client.shift.create({
      data: shiftData,
    });
  }

  if (client === prisma) {
    emitRealtimeEvent({
      topic: "SHIFT_UPDATED",
      roles: ["CAPSTER", "OWNER", "ADMIN"],
      shiftId: createdShift.id,
    });
    if (data.notifyFavorites || shouldUrgentBroadcast) {
      emitRealtimeEvent({
        topic: "NOTIFICATION_UPDATED",
        roles: ["CAPSTER"],
        shiftId: createdShift.id,
      });
    }
  }

  return createdShift;
}

export interface CreateBulkShiftsParams {
  shopId: string;
  data: CreateBulkShiftsInput;
  now?: Date;
}

/**
 * Membuat banyak Shift sekaligus (2..14 tanggal unik WIB) secara atomik dalam satu transaksi.
 */
export async function createBulkShifts(params: CreateBulkShiftsParams) {
  const parsed = createBulkShiftsSchema.safeParse(params.data);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message || "Data pembuatan banyak shift tidak valid.";
    throw new DomainError("VALIDATION_ERROR", firstIssue);
  }

  const valid = parsed.data;
  const todayWib = getWibDateString(params.now ?? new Date());
  const sortedDates = [...valid.dates].sort();

  for (const ymd of sortedDates) {
    if (ymd < todayWib) {
      throw new DomainError(
        "VALIDATION_ERROR",
        `Tanggal ${ymd} sudah terlewat dalam zona waktu WIB.`
      );
    }
  }

  const preparedRows = sortedDates.map((ymd) => {
    const shiftDate = parseWibTimeToUtc(ymd, "00:00");
    const startAt = parseWibTimeToUtc(ymd, valid.startTime);
    const endAt = parseWibTimeToUtc(ymd, valid.endTime);
    if (endAt <= startAt) {
      throw new DomainError(
        "VALIDATION_ERROR",
        "Jam selesai shift harus lebih akhir dari jam mulai."
      );
    }
    return {
      shopId: params.shopId,
      title: valid.title,
      date: shiftDate,
      startTime: valid.startTime,
      endTime: valid.endTime,
      startAt,
      endAt,
      payAmount: valid.payAmount,
      checkInPin: generateCheckInPin(),
      capsterCount: valid.capsterCount,
      minExperienceYears: valid.minExperienceYears ?? null,
      requiredSkills: valid.requiredSkills,
      notes: valid.notes?.trim() || null,
      status: "OPEN" as const,
    };
  });

  const now = params.now ?? new Date();
  let hasUrgent = false;

  const createdShifts = await prisma.$transaction(async (tx) => {
    const created = [];
    for (const row of preparedRows) {
      const shift = await tx.shift.create({ data: row });
      created.push(shift);
    }
    if (valid.notifyFavorites && created.length > 0) {
      await notifyFavoriteCapstersForNewShifts(tx, {
        shopId: params.shopId,
        shifts: created,
      });
    }
    for (const s of created) {
      if (isUrgentShift(s.startAt, now, "OPEN")) {
        hasUrgent = true;
        await broadcastUrgentShift(tx, { shiftId: s.id, now });
      }
    }
    return created;
  });

  if (createdShifts.length > 0) {
    emitRealtimeEvent({
      topic: "SHIFT_UPDATED",
      roles: ["CAPSTER", "OWNER", "ADMIN"],
      shiftId: createdShifts[0]?.id,
    });
    if (valid.notifyFavorites || hasUrgent) {
      emitRealtimeEvent({
        topic: "NOTIFICATION_UPDATED",
        roles: ["CAPSTER"],
        shiftId: createdShifts[0]?.id,
      });
    }
  }

  return createdShifts;
}

/**
 * Mengambil daftar Template Shift milik satu barbershop (terisolasi per shopId).
 */
export async function listShiftTemplates(shopId: string) {
  return await prisma.shiftTemplate.findMany({
    where: { shopId },
    orderBy: { createdAt: "desc" },
  });
}

/**
 * Membuat Template Shift baru untuk barbershop (maksimal 10 per barbershop).
 */
export async function createShiftTemplate(params: {
  shopId: string;
  data: CreateShiftTemplateInput;
}) {
  const parsed = createShiftTemplateSchema.safeParse(params.data);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message || "Data template shift tidak valid.";
    throw new DomainError("VALIDATION_ERROR", firstIssue);
  }

  const valid = parsed.data;
  const sampleStart = parseWibTimeToUtc("2026-01-01", valid.startTime);
  const sampleEnd = parseWibTimeToUtc("2026-01-01", valid.endTime);
  if (sampleEnd <= sampleStart) {
    throw new DomainError(
      "VALIDATION_ERROR",
      "Jam selesai pada template harus lebih akhir dari jam mulai."
    );
  }

  return await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "BarberProfile" WHERE id = ${params.shopId} FOR UPDATE
    `;
    if (!locked || locked.length === 0) {
      throw new DomainError("NOT_FOUND", "Profil barbershop tidak ditemukan.");
    }

    const existingCount = await tx.shiftTemplate.count({
      where: { shopId: params.shopId },
    });
    if (existingCount >= MAX_SHIFT_TEMPLATES_PER_SHOP) {
      throw new DomainError(
        "VALIDATION_ERROR",
        `Maksimal ${MAX_SHIFT_TEMPLATES_PER_SHOP} template shift per barbershop. Hapus salah satu template lama terlebih dahulu.`
      );
    }

    return await tx.shiftTemplate.create({
      data: {
        shopId: params.shopId,
        name: valid.name,
        title: valid.title,
        startTime: valid.startTime,
        endTime: valid.endTime,
        capsterCount: valid.capsterCount,
        payType: valid.payType,
        payAmount: valid.payAmount,
        requiredSkills: valid.requiredSkills,
        notes: valid.notes?.trim() || null,
      },
    });
  });
}

/**
 * Menghapus Template Shift dengan pengecekan kepemilikan ketat (anti-IDOR antar barbershop).
 */
export async function deleteShiftTemplate(params: {
  shopId: string;
  templateId: string;
}) {
  const template = await prisma.shiftTemplate.findUnique({
    where: { id: params.templateId },
    select: { id: true, shopId: true },
  });

  if (!template) {
    throw new DomainError("NOT_FOUND", "Template shift tidak ditemukan.");
  }

  if (template.shopId !== params.shopId) {
    throw new DomainError(
      "FORBIDDEN",
      "Anda tidak memiliki izin untuk menghapus template milik barbershop lain."
    );
  }

  await prisma.shiftTemplate.delete({
    where: { id: params.templateId },
  });

  return { id: params.templateId };
}

export interface CancelShiftParams {
  shiftId: string;
  ownerUserId: string;
  reason: string;
}

/**
 * Membatalkan seluruh shift oleh Owner:
 * - Mengunci baris shift dengan SELECT id FROM "Shift" WHERE id = $1 FOR UPDATE
 * - Memeriksa kepemilikan dan status awal (OPEN / BOOKED)
 * - Menolak pembatalan jika startAt shift sudah lewat
 * - Wajib memakai alasan pembatalan (5 sampai 200 karakter)
 * - Semua booking PENDING diubah ke REJECTED
 * - Semua booking ACCEPTED diubah ke CANCELLED (cancelledBy: OWNER, cancelledAt, cancelReason)
 * - Shift diubah ke CANCELLED (cancelledBy: OWNER, cancelledAt, cancelReason)
 */
export async function cancelShift(
  params: CancelShiftParams,
  tx?: PrismaTransaction
) {
  let affectedCapsterUserIds: string[] = [];

  const execute = async (client: PrismaTransaction) => {
    const { shiftId, ownerUserId, reason } = params;
    const trimmedReason = reason?.trim() || "";

    if (trimmedReason.length < 5 || trimmedReason.length > 200) {
      throw new DomainError(
        "VALIDATION_ERROR",
        "Alasan pembatalan shift wajib diisi antara 5 hingga 200 karakter."
      );
    }

    // 1. Kunci baris shift
    const locked = await client.$queryRaw<{ id: string }[]>`
      SELECT id FROM "Shift" WHERE id = ${shiftId} FOR UPDATE
    `;
    if (!locked || locked.length === 0) {
      throw new DomainError("NOT_FOUND", "Shift tidak ditemukan.");
    }

    const shift = await client.shift.findUnique({
      where: { id: shiftId },
      include: {
        shop: { select: { userId: true } },
      },
    });

    if (!shift) {
      throw new DomainError("NOT_FOUND", "Shift tidak ditemukan.");
    }

    // 2. Cek kepemilikan
    if (shift.shop.userId !== ownerUserId) {
      throw new DomainError("NOT_OWNER", "Anda tidak berhak membatalkan shift ini.");
    }

    // 3. Cek startAt sudah lewat
    const now = new Date();
    if (new Date(shift.startAt) <= now) {
      throw new DomainError(
        "INVALID_STATUS",
        "Shift yang sudah dimulai atau telah lewat tidak dapat dibatalkan."
      );
    }

    // 4. Cek transisi status shift
    assertShiftTransition(shift.status, "CANCELLED");

    const nowUtc = new Date();

    // Ambil semua capster yang terdaftar di shift ini untuk notifikasi
    const affectedBookings = await client.booking.findMany({
      where: {
        shiftId,
        status: { in: ["PENDING", "ACCEPTED"] },
      },
      include: {
        capster: { select: { userId: true } },
      },
    });

    // 5. Ubah semua booking PENDING menjadi REJECTED
    await client.booking.updateMany({
      where: {
        shiftId,
        status: "PENDING",
      },
      data: {
        status: "REJECTED",
        cancelReason: trimmedReason,
        cancelledAt: nowUtc,
        cancelledBy: "OWNER",
      },
    });

    // 6. Ubah semua booking ACCEPTED menjadi CANCELLED
    await client.booking.updateMany({
      where: {
        shiftId,
        status: "ACCEPTED",
      },
      data: {
        status: "CANCELLED",
        cancelReason: trimmedReason,
        cancelledAt: nowUtc,
        cancelledBy: "OWNER",
      },
    });

    // Kirim notifikasi pembatalan shift ke semua pelamar / capster
    if (affectedBookings.length > 0) {
      affectedCapsterUserIds = affectedBookings.map((b) => b.capster.userId);
      const notifs = affectedBookings.map((b) => ({
        userId: b.capster.userId,
        type: "SHIFT_CANCELLED" as const,
        data: {
          shiftTitle: shift.title,
          shiftId: shift.id,
          bookingId: b.id,
        },
      }));
      await createManyNotifications(client, notifs);
    }

    // 7. Ubah status Shift menjadi CANCELLED
    const updated = await client.shift.update({
      where: { id: shiftId },
      data: {
        status: "CANCELLED",
        cancelReason: trimmedReason,
        cancelledAt: nowUtc,
        cancelledBy: "OWNER",
      },
    });

    return updated;
  };

  if (tx) {
    return await execute(tx);
  } else {
    const result = await prisma.$transaction(execute);
    emitRealtimeEvent({
      topic: "SHIFT_UPDATED",
      roles: ["CAPSTER", "OWNER", "ADMIN"],
      shiftId: params.shiftId,
    });
    if (affectedCapsterUserIds.length > 0) {
      emitRealtimeEvent({
        topic: "BOOKING_UPDATED",
        userIds: [params.ownerUserId, ...affectedCapsterUserIds],
        roles: ["ADMIN"],
        shiftId: params.shiftId,
      });
      emitRealtimeEvent({
        topic: "NOTIFICATION_UPDATED",
        userIds: affectedCapsterUserIds,
        shiftId: params.shiftId,
      });
    }
    return result;
  }
}

export interface DeleteShiftParams {
  shiftId: string;
  shopId: string;
}

/**
 * Menghapus shift:
 * Sesuai aturan Phase 9: Shift yang punya booking apa pun tidak boleh dihapus; harus dibatalkan.
 * Hapus hanya untuk shift tanpa booking sama sekali.
 */
export async function deleteShift(
  params: DeleteShiftParams,
  tx?: PrismaTransaction
) {
  const execute = async (client: PrismaTransaction) => {
    // Kunci baris shift
    const locked = await client.$queryRaw<{ id: string }[]>`
      SELECT id FROM "Shift" WHERE id = ${params.shiftId} FOR UPDATE
    `;
    if (!locked || locked.length === 0) {
      throw new DomainError("NOT_FOUND", "Shift tidak ditemukan.");
    }

    const shift = await client.shift.findUnique({
      where: { id: params.shiftId },
      include: {
        bookings: { select: { id: true } },
      },
    });

    if (!shift) {
      throw new DomainError("NOT_FOUND", "Shift tidak ditemukan.");
    }

    if (shift.shopId !== params.shopId) {
      throw new DomainError("NOT_OWNER", "Anda tidak berhak menghapus shift ini.");
    }

    if (shift.bookings && shift.bookings.length > 0) {
      throw new DomainError(
        "INVALID_STATUS",
        "Shift yang sudah memiliki riwayat booking tidak boleh dihapus, silakan gunakan fitur batalkan shift."
      );
    }

    await client.shift.delete({
      where: { id: params.shiftId },
    });

    return { id: params.shiftId };
  };

  if (tx) {
    return await execute(tx);
  } else {
    const result = await prisma.$transaction(execute);
    emitRealtimeEvent({
      topic: "SHIFT_UPDATED",
      roles: ["CAPSTER", "OWNER", "ADMIN"],
      shiftId: params.shiftId,
    });
    return result;
  }
}

/**
 * expireUnfilledShifts:
 * Hanya shift berstatus OPEN dengan endAt lewat dan tanpa booking ACCEPTED.
 * Ubah ke CANCELLED (cancelledBy SYSTEM, alasan "Kedaluwarsa") dan tolak booking PENDING-nya.
 * Shift BOOKED, atau OPEN dengan sebagian booking ACCEPTED, tidak disentuh.
 * Harus idempotent.
 */
export async function expireUnfilledShifts() {
  const now = new Date();

  // Batalkan tawaran INVITED pada shift yang startAt sudah lewat
  await prisma.booking.updateMany({
    where: {
      status: "INVITED",
      shift: {
        startAt: { lte: now },
      },
    },
    data: {
      status: "CANCELLED",
      cancelledBy: "SYSTEM",
      cancelledAt: now,
      cancelReason: "Tawaran shift kedaluwarsa karena waktu mulai telah lewat.",
    },
  });

  // Cari shift OPEN yang endAt < now
  const candidates = await prisma.shift.findMany({
    where: {
      status: "OPEN",
      endAt: { lt: now },
    },
    select: {
      id: true,
      bookings: {
        select: {
          id: true,
          status: true,
        },
      },
    },
  });

  const expiredShiftIds: string[] = [];

  for (const item of candidates) {
    const hasAccepted = item.bookings.some((b) => b.status === "ACCEPTED");
    if (hasAccepted) {
      // Jangan sentuh shift dengan booking ACCEPTED
      continue;
    }

    try {
      let notifTargets: string[] = [];
      let expiredNow = false;
      await prisma.$transaction(async (tx) => {
        // Row lock shift
        const locked = await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM "Shift" WHERE id = ${item.id} FOR UPDATE
        `;
        if (!locked || locked.length === 0) return;

        const current = await tx.shift.findUnique({
          where: { id: item.id },
          include: {
            shop: { select: { userId: true } },
            bookings: {
              select: {
                id: true,
                status: true,
                capster: { select: { userId: true } },
              },
            },
          },
        });

        if (!current || current.status !== "OPEN") return;
        if (current.bookings.some((b) => b.status === "ACCEPTED")) return;

        const nowUtc = new Date();

        const pendingBookings = current.bookings.filter((b) => b.status === "PENDING");

        // Tolak booking PENDING
        await tx.booking.updateMany({
          where: {
            shiftId: item.id,
            status: "PENDING",
          },
          data: {
            status: "REJECTED",
            cancelReason: "Kedaluwarsa",
            cancelledAt: nowUtc,
            cancelledBy: "SYSTEM",
          },
        });

        // Batalkan shift
        await tx.shift.update({
          where: { id: item.id },
          data: {
            status: "CANCELLED",
            cancelReason: "Kedaluwarsa",
            cancelledAt: nowUtc,
            cancelledBy: "SYSTEM",
          },
        });

        // Notifikasi ke Owner bahwa shift kedaluwarsa
        await createNotification(tx, {
          userId: current.shop.userId,
          type: "SHIFT_EXPIRED",
          data: {
            shiftTitle: current.title,
            shiftId: current.id,
          },
        });

        // Notifikasi ke pelamar PENDING yang ditolak karena kedaluwarsa
        if (pendingBookings.length > 0) {
          const notifs = pendingBookings.map((b) => ({
            userId: b.capster.userId,
            type: "SHIFT_EXPIRED" as const,
            data: {
              shiftTitle: current.title,
              shiftId: current.id,
              bookingId: b.id,
            },
          }));
          await createManyNotifications(tx, notifs);
        }

        notifTargets = [
          current.shop.userId,
          ...pendingBookings.map((b) => b.capster.userId),
        ];
        expiredNow = true;
        expiredShiftIds.push(item.id);
      });

      if (expiredNow) {
        emitRealtimeEvent({
          topic: "SHIFT_UPDATED",
          roles: ["CAPSTER", "OWNER", "ADMIN"],
          shiftId: item.id,
        });
        emitRealtimeEvent({
          topic: "NOTIFICATION_UPDATED",
          userIds: notifTargets,
          shiftId: item.id,
        });
      }
    } catch (err) {
      console.error(`[expireUnfilledShifts] Gagal memproses shift ${item.id}:`, err);
    }
  }

  // Bersihkan notifikasi > 90 hari saat cron expire berjalan
  await cleanupOldNotifications(500);

  return {
    expiredCount: expiredShiftIds.length,
    expiredShiftIds,
  };
}


/**
 * Scheduled Cron Job Service: Auto-complete overdue bookings & shifts + check-in integration (Phase 9, 12, 19)
 * - Booking ACCEPTED dengan checkedInAt != null setelah endAt lewat -> langsung diselesaikan secara mulus (COMPLETED).
 * - Booking ACCEPTED dengan checkedInAt == null setelah endAt lewat (< 24 jam): kirim pengingat konfirmasi
 *   SHIFT_CHECKIN_MISSING ke Owner secara idempotent (maksimal 1x per booking).
 * - Booking ACCEPTED yang sudah melewati cutoff > 24 jam sejak endAt -> diselesaikan otomatis (kompatibel 100% Phase 9 & 12).
 * - NO_SHOW tidak pernah disentuh.
 */
export async function autoCompleteOverdueBookings(limit: number = 100) {
  const nowInitial = new Date();
  const cutoff = new Date(nowInitial.getTime() - 24 * 60 * 60 * 1000);

  // Cari shift yang endAt sudah lewat dan memiliki booking ACCEPTED
  const candidateShifts = await prisma.shift.findMany({
    where: {
      status: { in: ["OPEN", "BOOKED"] },
      endAt: { lte: nowInitial },
      bookings: {
        some: {
          status: "ACCEPTED",
        },
      },
    },
    select: {
      id: true,
    },
    take: limit,
  });

  let processedCount = 0;
  let missingCheckInNotified = 0;

  for (const candidate of candidateShifts) {
    try {
      let emittedOwnerId: string | null = null;
      let completedCapsterUserIds: string[] = [];
      let notifiedMissingOwner = false;

      await prisma.$transaction(async (tx) => {
        // 1. Kunci baris shift
        const locked = await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM "Shift" WHERE id = ${candidate.id} FOR UPDATE
        `;
        if (!locked || locked.length === 0) return;

        const shift = await tx.shift.findUnique({
          where: { id: candidate.id },
          include: {
            shop: { select: { userId: true } },
          },
        });
        if (!shift || shift.status === "COMPLETED" || shift.status === "CANCELLED") return;

        const now = new Date();
        if (now < new Date(shift.endAt)) return;

        const isPast24hCutoff = new Date(shift.endAt) <= cutoff;

        const acceptedBookings = await tx.booking.findMany({
          where: {
            shiftId: shift.id,
            status: "ACCEPTED",
          },
          include: {
            capster: {
              include: {
                user: { select: { id: true, name: true } },
              },
            },
          },
        });

        if (acceptedBookings.length === 0) return;

        // Booking yang siap diselesaikan: sudah lewat > 24 jam ATAU sudah memiliki bukti check-in objektif
        const bookingsToComplete = acceptedBookings.filter(
          (b) => isPast24hCutoff || b.checkedInAt !== null
        );
        // Booking yang baru selesai (< 24 jam) namun belum check-in -> kirim pengingat ke Owner (idempotent)
        const bookingsMissingCheckIn = acceptedBookings.filter(
          (b) => !isPast24hCutoff && b.checkedInAt === null
        );

        for (const missing of bookingsMissingCheckIn) {
          const alreadySent = await tx.notification.findFirst({
            where: {
              userId: shift.shop.userId,
              type: "SHIFT_CHECKIN_MISSING",
              data: {
                path: ["bookingId"],
                equals: missing.id,
              },
            },
            select: { id: true },
          });

          if (!alreadySent) {
            await createNotification(tx, {
              userId: shift.shop.userId,
              type: "SHIFT_CHECKIN_MISSING",
              data: {
                shiftId: shift.id,
                bookingId: missing.id,
                shiftTitle: shift.title,
                actorName: missing.capster.user.name,
              },
            });
            missingCheckInNotified++;
            notifiedMissingOwner = true;
            emittedOwnerId = shift.shop.userId;
          }
        }

        if (bookingsToComplete.length > 0) {
          await tx.booking.updateMany({
            where: {
              id: { in: bookingsToComplete.map((b) => b.id) },
              status: "ACCEPTED",
            },
            data: {
              status: "COMPLETED",
              completedAt: now,
            },
          });

          for (const b of bookingsToComplete) {
            const effectivePay = b.agreedPayAmount ?? shift.payAmount;
            await recordEarning(tx, {
              bookingId: b.id,
              shiftId: shift.id,
              capsterUserId: b.capster.userId,
              payAmount: effectivePay,
            });

            await createNotification(tx, {
              userId: b.capster.userId,
              type: "SHIFT_COMPLETED",
              data: {
                shiftTitle: shift.title,
                amount: effectivePay,
                shiftId: shift.id,
                bookingId: b.id,
              },
            });

            await recalculateCapsterReliability(b.capsterId, tx);
          }

          await syncShiftStatus(tx, shift.id);
          processedCount++;
          emittedOwnerId = shift.shop.userId;
          completedCapsterUserIds = bookingsToComplete.map((b) => b.capster.userId);
        }
      });

      if (completedCapsterUserIds.length > 0 && emittedOwnerId) {
        const targets = [emittedOwnerId, ...completedCapsterUserIds];
        emitRealtimeEvent({
          topic: "SHIFT_UPDATED",
          roles: ["CAPSTER", "OWNER", "ADMIN"],
          shiftId: candidate.id,
        });
        emitRealtimeEvent({
          topic: "BOOKING_UPDATED",
          userIds: targets,
          roles: ["ADMIN"],
          shiftId: candidate.id,
        });
        emitRealtimeEvent({
          topic: "PAYOUT_UPDATED",
          userIds: targets,
          roles: ["ADMIN"],
          shiftId: candidate.id,
        });
        emitRealtimeEvent({
          topic: "NOTIFICATION_UPDATED",
          userIds: targets,
          shiftId: candidate.id,
        });
      } else if (notifiedMissingOwner && emittedOwnerId) {
        emitRealtimeEvent({
          topic: "NOTIFICATION_UPDATED",
          userIds: [emittedOwnerId],
          shiftId: candidate.id,
        });
      }
    } catch (err) {
      console.error(`[autoCompleteOverdueBookings] Gagal memproses shift ${candidate.id}:`, err);
    }
  }

  return { processedShifts: processedCount, missingCheckInNotified };
}

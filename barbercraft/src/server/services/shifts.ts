import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { DomainError } from "../errors";
import { parseWibTimeToUtc } from "@/lib/format";
import type { CreateShiftInput } from "@/lib/validations/shift";
import { assertShiftTransition } from "../lifecycle";

export type PrismaTransaction = Prisma.TransactionClient;

/**
 * Sinkronisasi status shift berdasarkan kuota capsterCount dan booking yang ACCEPTED.
 */
export async function syncShiftStatus(
  tx: PrismaTransaction,
  shiftId: string
): Promise<"OPEN" | "BOOKED" | "COMPLETED" | "CANCELLED"> {
  const shift = await tx.shift.findUnique({
    where: { id: shiftId },
    select: {
      id: true,
      status: true,
      capsterCount: true,
    },
  });

  if (!shift) {
    throw new DomainError("NOT_FOUND", "Shift tidak ditemukan.");
  }

  // Jika shift sudah COMPLETED atau CANCELLED, status tidak boleh ditimpa kembali
  if (shift.status === "COMPLETED" || shift.status === "CANCELLED") {
    return shift.status;
  }

  const acceptedCount = await tx.booking.count({
    where: {
      shiftId,
      status: "ACCEPTED",
    },
  });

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
  }

  return newStatus;
}

export interface CreateShiftParams {
  shopId: string;
  data: CreateShiftInput;
}

export async function createShift(
  params: CreateShiftParams,
  client: PrismaTransaction = prisma
) {
  const { shopId, data } = params;
  const shiftDate = new Date(data.date);
  const startAt = parseWibTimeToUtc(shiftDate, data.startTime);
  const endAt = parseWibTimeToUtc(shiftDate, data.endTime);

  return await client.shift.create({
    data: {
      shopId,
      title: data.title,
      date: shiftDate,
      startTime: data.startTime,
      endTime: data.endTime,
      startAt,
      endAt,
      payAmount: data.payAmount,
      capsterCount: data.capsterCount,
      minExperienceYears: data.minExperienceYears ?? null,
      requiredSkills: data.requiredSkills,
      notes: data.notes || null,
      status: "OPEN",
    },
  });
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
    return await prisma.$transaction(execute);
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
    return await prisma.$transaction(execute);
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

    await prisma.$transaction(async (tx) => {
      // Row lock shift
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM "Shift" WHERE id = ${item.id} FOR UPDATE
      `;
      if (!locked || locked.length === 0) return;

      const current = await tx.shift.findUnique({
        where: { id: item.id },
        include: {
          bookings: { select: { id: true, status: true } },
        },
      });

      if (!current || current.status !== "OPEN") return;
      if (current.bookings.some((b) => b.status === "ACCEPTED")) return;

      const nowUtc = new Date();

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

      expiredShiftIds.push(item.id);
    });
  }

  return { expiredCount: expiredShiftIds.length, expiredShiftIds };
}

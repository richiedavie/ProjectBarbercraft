import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { DomainError } from "@/server/errors";
import { recordAuditLog } from "./audit";
import { createNotification } from "./notifications";
import { recalculateCapsterReliability } from "./reliability";
import { emitRealtimeEvent } from "@/server/realtime/event-bus";

export type PrismaTransaction = Prisma.TransactionClient;

/**
 * Menyetujui pengajuan KYC KTP Capster oleh Admin:
 * - Mengubah kycStatus -> VERIFIED, kycVerifiedAt -> now, kycRejectionReason -> null
 * - Menghitung ulang tier capster (membuka syarat MASTER_BARBER)
 * - Mencatat AuditLog (KYC_APPROVED)
 * - Mengirim notifikasi KYC_VERIFIED ke capster
 */
export async function approveCapsterKyc(
  params: { adminUserId: string; capsterProfileId: string },
  tx?: PrismaTransaction
) {
  const execute = async (client: PrismaTransaction) => {
    const admin = await client.user.findUnique({
      where: { id: params.adminUserId },
      select: { id: true, role: true, suspendedAt: true },
    });
    if (!admin || admin.role !== "ADMIN" || admin.suspendedAt !== null) {
      throw new DomainError("FORBIDDEN", "Hanya admin aktif yang dapat memverifikasi KYC.");
    }

    const locked = await client.$queryRaw<{ id: string }[]>`
      SELECT id FROM "CapsterProfile" WHERE id = ${params.capsterProfileId} FOR UPDATE
    `;
    if (!locked || locked.length === 0) {
      throw new DomainError("NOT_FOUND", "Profil capster tidak ditemukan.");
    }

    const capster = await client.capsterProfile.findUnique({
      where: { id: params.capsterProfileId },
      select: {
        id: true,
        userId: true,
        kycStatus: true,
        kycMediaId: true,
      },
    });
    if (!capster) {
      throw new DomainError("NOT_FOUND", "Profil capster tidak ditemukan.");
    }
    if (capster.kycStatus !== "PENDING") {
      throw new DomainError(
        "INVALID_STATUS",
        "Hanya pengajuan KYC berstatus PENDING yang dapat disetujui."
      );
    }

    const now = new Date();
    const updated = await client.capsterProfile.update({
      where: { id: capster.id },
      data: {
        kycStatus: "VERIFIED",
        kycVerifiedAt: now,
        kycRejectionReason: null,
      },
    });

    await recalculateCapsterReliability(capster.id, client);

    await recordAuditLog(
      {
        actorId: params.adminUserId,
        action: "KYC_APPROVED",
        entityType: "KYC",
        entityId: capster.id,
        metadata: {
          capsterUserId: capster.userId,
          kycMediaId: capster.kycMediaId,
        },
      },
      client
    );

    await createNotification(client, {
      userId: capster.userId,
      type: "KYC_VERIFIED",
      data: {},
    });

    return updated;
  };

  if (tx) {
    return await execute(tx);
  }
  const updated = await prisma.$transaction(execute);
  emitRealtimeEvent({
    topic: "KYC_UPDATED",
    userIds: [updated.userId],
    roles: ["ADMIN", "OWNER"],
  });
  emitRealtimeEvent({
    topic: "NOTIFICATION_UPDATED",
    userIds: [updated.userId],
    roles: ["ADMIN"],
  });
  return updated;
}

/**
 * Menolak pengajuan KYC KTP Capster oleh Admin dengan alasan wajib:
 * - Mengubah kycStatus -> REJECTED, kycRejectionReason -> reason, kycVerifiedAt -> null
 * - Menghitung ulang tier capster
 * - Mencatat AuditLog (KYC_REJECTED)
 * - Mengirim notifikasi KYC_REJECTED ke capster
 */
export async function rejectCapsterKyc(
  params: { adminUserId: string; capsterProfileId: string; reason: string },
  tx?: PrismaTransaction
) {
  const trimmedReason = params.reason?.trim() || "";
  if (trimmedReason.length < 5 || trimmedReason.length > 300) {
    throw new DomainError(
      "VALIDATION_ERROR",
      "Alasan penolakan KYC wajib diisi antara 5 hingga 300 karakter."
    );
  }

  const execute = async (client: PrismaTransaction) => {
    const admin = await client.user.findUnique({
      where: { id: params.adminUserId },
      select: { id: true, role: true, suspendedAt: true },
    });
    if (!admin || admin.role !== "ADMIN" || admin.suspendedAt !== null) {
      throw new DomainError("FORBIDDEN", "Hanya admin aktif yang dapat menolak KYC.");
    }

    const locked = await client.$queryRaw<{ id: string }[]>`
      SELECT id FROM "CapsterProfile" WHERE id = ${params.capsterProfileId} FOR UPDATE
    `;
    if (!locked || locked.length === 0) {
      throw new DomainError("NOT_FOUND", "Profil capster tidak ditemukan.");
    }

    const capster = await client.capsterProfile.findUnique({
      where: { id: params.capsterProfileId },
      select: {
        id: true,
        userId: true,
        kycStatus: true,
        kycMediaId: true,
      },
    });
    if (!capster) {
      throw new DomainError("NOT_FOUND", "Profil capster tidak ditemukan.");
    }
    if (capster.kycStatus !== "PENDING") {
      throw new DomainError(
        "INVALID_STATUS",
        "Hanya pengajuan KYC berstatus PENDING yang dapat ditolak."
      );
    }

    const updated = await client.capsterProfile.update({
      where: { id: capster.id },
      data: {
        kycStatus: "REJECTED",
        kycRejectionReason: trimmedReason,
        kycVerifiedAt: null,
      },
    });

    await recalculateCapsterReliability(capster.id, client);

    await recordAuditLog(
      {
        actorId: params.adminUserId,
        action: "KYC_REJECTED",
        entityType: "KYC",
        entityId: capster.id,
        metadata: {
          capsterUserId: capster.userId,
          kycMediaId: capster.kycMediaId,
          reason: trimmedReason,
        },
      },
      client
    );

    await createNotification(client, {
      userId: capster.userId,
      type: "KYC_REJECTED",
      data: {
        reason: trimmedReason,
      },
    });

    return updated;
  };

  if (tx) {
    return await execute(tx);
  }
  const updated = await prisma.$transaction(execute);
  emitRealtimeEvent({
    topic: "KYC_UPDATED",
    userIds: [updated.userId],
    roles: ["ADMIN", "OWNER"],
  });
  emitRealtimeEvent({
    topic: "NOTIFICATION_UPDATED",
    userIds: [updated.userId],
    roles: ["ADMIN"],
  });
  return updated;
}


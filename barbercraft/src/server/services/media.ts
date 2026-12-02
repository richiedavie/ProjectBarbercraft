import crypto from "crypto";
import sharp, { type Metadata } from "sharp";
import type { MediaKind, MediaVisibility, Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { defaultStorageDriver } from "@/server/storage/local";
import type { StorageDriver } from "@/server/storage/types";
import { recordAuditLog } from "@/server/services/audit";
import { NotificationDataSchema } from "@/lib/validations/notification";
import { emitRealtimeEvent } from "@/server/realtime/event-bus";

export const MAX_MEDIA_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_IMAGE_DIMENSION = 2000;
export const MAX_INPUT_PIXELS = 40_000_000; // 40 MP decompression bomb guard
export const UPLOAD_RATE_LIMIT_COUNT = 15;
export const UPLOAD_RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000; // 10 minutes

export const MEDIA_QUOTAS: Record<MediaKind, number> = {
  AVATAR: 1,
  PORTFOLIO: 8,
  CERTIFICATE: 5,
  SHOP_PHOTO: 5,
  KYC_ID: 1,
  PAYMENT_PROOF: 1000,
};

export type AllowedImageMime = "image/jpeg" | "image/png" | "image/webp";

export class MediaError extends Error {
  readonly code:
    | "INVALID_FILE"
    | "FILE_TOO_LARGE"
    | "UNSUPPORTED_TYPE"
    | "DECOMPRESSION_BOMB"
    | "RATE_LIMIT_EXCEEDED"
    | "QUOTA_EXCEEDED"
    | "FORBIDDEN"
    | "NOT_FOUND"
    | "INVALID_INPUT";
  readonly status: number;

  constructor(
    code: MediaError["code"],
    message: string,
    status: number
  ) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

/**
 * Deteksi tipe gambar dari magic bytes isi file (bukan ekstensi atau Content-Type).
 * Menolak SVG, GIF animasi, PDF, dan format lainnya.
 */
export function detectImageMimeFromMagicBytes(buf: Buffer): AllowedImageMime | null {
  if (buf.length < 12) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return "image/png";
  }

  // WebP: "RIFF" .... "WEBP"
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }

  return null;
}

/**
 * Tolak nama file dengan ekstensi ganda yang mencurigakan (mis. shell.php.jpg).
 */
export function hasSuspiciousDoubleExtension(filename?: string | null): boolean {
  if (!filename) return false;
  const base = filename.split(/[/\\]/).pop() ?? "";
  const dotCount = (base.match(/\./g) ?? []).length;
  return dotCount > 1;
}

export interface ProcessedImageResult {
  buffer: Buffer;
  mimeType: AllowedImageMime;
  width: number;
  height: number;
  sizeBytes: number;
}

/**
 * Validasi magic bytes, periksa dimensi sebelum decode penuh, terapkan orientasi EXIF (.rotate()),
 * resize maks 2000px, re-encode bersih, dan buang seluruh metadata EXIF/GPS.
 */
export async function validateAndProcessImage(
  inputBuffer: Buffer,
  originalFilename?: string | null
): Promise<ProcessedImageResult> {
  if (inputBuffer.length === 0) {
    throw new MediaError("INVALID_FILE", "File kosong tidak dapat diunggah.", 400);
  }
  if (inputBuffer.length > MAX_MEDIA_BYTES) {
    throw new MediaError("FILE_TOO_LARGE", "Ukuran file melebihi batas maksimal 5 MB.", 413);
  }
  if (hasSuspiciousDoubleExtension(originalFilename)) {
    throw new MediaError("INVALID_FILE", "Nama file dengan ekstensi ganda tidak diizinkan.", 400);
  }

  const detectedMime = detectImageMimeFromMagicBytes(inputBuffer);
  if (!detectedMime) {
    throw new MediaError(
      "UNSUPPORTED_TYPE",
      "Format file tidak didukung. Gunakan gambar JPEG, PNG, atau WebP yang valid.",
      400
    );
  }

  let metadata: Metadata;
  try {
    metadata = await sharp(inputBuffer, { limitInputPixels: MAX_INPUT_PIXELS }).metadata();
  } catch (err) {
    const msg = err instanceof Error ? err.message.toLowerCase() : "";
    if (msg.includes("pixel limit") || msg.includes("exceeds")) {
      throw new MediaError(
        "DECOMPRESSION_BOMB",
        "Dimensi gambar terlalu besar dan melebihi batas keamanan.",
        400
      );
    }
    throw new MediaError("INVALID_FILE", "File gambar rusak atau tidak valid.", 400);
  }

  if (
    !metadata.width ||
    !metadata.height ||
    metadata.width <= 0 ||
    metadata.height <= 0
  ) {
    throw new MediaError("INVALID_FILE", "Dimensi gambar tidak valid.", 400);
  }

  if (metadata.width * metadata.height > MAX_INPUT_PIXELS) {
    throw new MediaError(
      "DECOMPRESSION_BOMB",
      "Dimensi gambar terlalu besar dan melebihi batas keamanan.",
      400
    );
  }

  if ((metadata.pages ?? 1) > 1) {
    throw new MediaError("UNSUPPORTED_TYPE", "Gambar animasi tidak diizinkan.", 400);
  }

  const expectedFormat =
    detectedMime === "image/jpeg"
      ? "jpeg"
      : detectedMime === "image/png"
      ? "png"
      : "webp";
  if (metadata.format !== expectedFormat) {
    throw new MediaError("UNSUPPORTED_TYPE", "Isi gambar tidak sesuai dengan header format.", 400);
  }

  let pipeline = sharp(inputBuffer, { limitInputPixels: MAX_INPUT_PIXELS })
    .rotate() // Terapkan orientasi EXIF sebelum metadata dibuang
    .resize({
      width: MAX_IMAGE_DIMENSION,
      height: MAX_IMAGE_DIMENSION,
      fit: "inside",
      withoutEnlargement: true,
    });

  if (detectedMime === "image/jpeg") {
    pipeline = pipeline.jpeg({ quality: 85, mozjpeg: true });
  } else if (detectedMime === "image/png") {
    pipeline = pipeline.png({ compressionLevel: 9 });
  } else {
    pipeline = pipeline.webp({ quality: 85 });
  }

  const { data: outputBuffer, info } = await pipeline.toBuffer({ resolveWithObject: true });

  if (outputBuffer.length === 0 || outputBuffer.length > MAX_MEDIA_BYTES) {
    throw new MediaError("FILE_TOO_LARGE", "Hasil pemrosesan gambar melebihi batas 5 MB.", 413);
  }
  if (!info.width || !info.height || info.width <= 0 || info.height <= 0) {
    throw new MediaError("INVALID_FILE", "Dimensi hasil pemrosesan tidak valid.", 400);
  }

  return {
    buffer: outputBuffer,
    mimeType: detectedMime,
    width: info.width,
    height: info.height,
    sizeBytes: outputBuffer.length,
  };
}

export interface UploadMediaParams {
  userId: string;
  userRole: Role;
  kind: MediaKind;
  buffer: Buffer;
  originalFilename?: string | null;
  label?: string | null;
  storage?: StorageDriver;
}

export async function uploadUserMedia(params: UploadMediaParams) {
  const storage = params.storage ?? defaultStorageDriver;

  // Validasi peran per jenis media
  if (params.kind === "PORTFOLIO" || params.kind === "CERTIFICATE" || params.kind === "KYC_ID") {
    if (params.userRole !== "CAPSTER") {
      throw new MediaError("FORBIDDEN", "Hanya capster yang dapat mengunggah media ini.", 403);
    }
  } else if (params.kind === "SHOP_PHOTO") {
    if (params.userRole !== "OWNER" && params.userRole !== "ADMIN") {
      throw new MediaError("FORBIDDEN", "Hanya pengelola barbershop atau admin yang dapat mengunggah foto toko.", 403);
    }
  } else if (params.kind === "PAYMENT_PROOF") {
    if (params.userRole !== "OWNER" && params.userRole !== "ADMIN") {
      throw new MediaError("FORBIDDEN", "Hanya pengelola atau admin yang dapat mengunggah bukti pembayaran.", 403);
    }
  } else if (params.kind === "AVATAR") {
    if (params.userRole === "UNASSIGNED") {
      throw new MediaError("FORBIDDEN", "Selesaikan pilihan peran sebelum mengunggah avatar.", 403);
    }
  }

  const cleanLabel = params.label?.trim() || null;
  if (params.kind === "CERTIFICATE") {
    if (!cleanLabel || cleanLabel.length < 2 || cleanLabel.length > 100) {
      throw new MediaError(
        "INVALID_INPUT",
        "Nama sertifikat wajib diisi (2 hingga 100 karakter).",
        400
      );
    }
  }

  const visibility: MediaVisibility =
    params.kind === "CERTIFICATE" ||
    params.kind === "KYC_ID" ||
    params.kind === "PAYMENT_PROOF"
      ? "PRIVATE"
      : "PUBLIC_TO_LOGGED_IN";

  // Validasi & proses gambar di server sebelum masuk storage
  const processed = await validateAndProcessImage(params.buffer, params.originalFilename);

  const quarantineKey = crypto.randomUUID();
  const finalKey = crypto.randomUUID();

  await storage.putQuarantine(quarantineKey, processed.buffer);

  let promoted = false;
  try {
    const created = await prisma.$transaction(async (tx) => {
      // Kunci baris User untuk mencegah race condition kuota & rate limit
      const lockedUsers = await tx.$queryRaw<{ id: string; suspendedAt: Date | null }[]>`
        SELECT "id", "suspendedAt" FROM "User" WHERE "id" = ${params.userId} FOR UPDATE
      `;
      const lockedUser = lockedUsers[0];
      if (!lockedUser) {
        throw new MediaError("NOT_FOUND", "Pengguna tidak ditemukan.", 404);
      }
      if (lockedUser.suspendedAt) {
        throw new MediaError("FORBIDDEN", "Akun tersuspend tidak dapat mengunggah media.", 403);
      }

      // Batas laju dari database (termasuk baris yang sudah soft-delete)
      const windowStart = new Date(Date.now() - UPLOAD_RATE_LIMIT_WINDOW_MS);
      const recentCount = await tx.media.count({
        where: {
          ownerUserId: params.userId,
          createdAt: { gte: windowStart },
        },
      });
      if (recentCount >= UPLOAD_RATE_LIMIT_COUNT) {
        throw new MediaError(
          "RATE_LIMIT_EXCEEDED",
          "Batas unggah sementara tercapai (maksimal 15 file per 10 menit). Coba lagi nanti.",
          429
        );
      }

      // Cek kuota per jenis
      if (params.kind === "KYC_ID") {
        const capsterProfile = await tx.capsterProfile.findUnique({
          where: { userId: params.userId },
          select: { id: true, kycStatus: true },
        });
        if (!capsterProfile) {
          throw new MediaError("NOT_FOUND", "Profil capster tidak ditemukan.", 404);
        }
        if (
          capsterProfile.kycStatus === "PENDING" ||
          capsterProfile.kycStatus === "VERIFIED"
        ) {
          throw new MediaError(
            "FORBIDDEN",
            "Dokumen KYC terkunci saat sedang ditinjau atau sudah terverifikasi.",
            403
          );
        }

        await tx.media.updateMany({
          where: {
            ownerUserId: params.userId,
            kind: "KYC_ID",
            removedAt: null,
          },
          data: {
            removedAt: new Date(),
            removedById: params.userId,
            removeReason: "KYC_RESUBMITTED",
          },
        });
      } else if (params.kind === "AVATAR") {
        await tx.media.updateMany({
          where: {
            ownerUserId: params.userId,
            kind: "AVATAR",
            removedAt: null,
          },
          data: {
            removedAt: new Date(),
            removedById: params.userId,
            removeReason: "REPLACED",
          },
        });
      } else if (params.kind !== "PAYMENT_PROOF") {
        const activeCount = await tx.media.count({
          where: {
            ownerUserId: params.userId,
            kind: params.kind,
            removedAt: null,
          },
        });
        const quota = MEDIA_QUOTAS[params.kind];
        if (activeCount >= quota) {
          throw new MediaError(
            "QUOTA_EXCEEDED",
            `Kuota maksimal (${quota} file) untuk jenis ini telah tercapai.`,
            400
          );
        }
      }

      const maxSort = await tx.media.aggregate({
        where: {
          ownerUserId: params.userId,
          kind: params.kind,
          removedAt: null,
        },
        _max: { sortOrder: true },
      });
      const nextSortOrder = (maxSort._max.sortOrder ?? -1) + 1;

      await storage.promoteToFinal(quarantineKey, finalKey);
      promoted = true;

      const media = await tx.media.create({
        data: {
          ownerUserId: params.userId,
          kind: params.kind,
          storageKey: finalKey,
          mimeType: processed.mimeType,
          sizeBytes: processed.sizeBytes,
          width: processed.width,
          height: processed.height,
          label: cleanLabel,
          sortOrder: nextSortOrder,
          visibility,
        },
      });

      if (params.kind === "AVATAR") {
        await tx.user.update({
          where: { id: params.userId },
          data: { avatarUrl: `/api/media/${media.id}` },
        });
      }

      if (params.kind === "KYC_ID") {
        await tx.capsterProfile.update({
          where: { userId: params.userId },
          data: {
            kycStatus: "PENDING",
            kycMediaId: media.id,
            kycSubmittedAt: new Date(),
            kycRejectionReason: null,
          },
        });
      }

      return media;
    });

    if (params.kind === "KYC_ID") {
      emitRealtimeEvent({
        topic: "KYC_UPDATED",
        userIds: [params.userId],
        roles: ["ADMIN"],
      });
      emitRealtimeEvent({
        topic: "NOTIFICATION_UPDATED",
        roles: ["ADMIN"],
      });
    }

    return created;
  } catch (err) {
    if (promoted) {
      await storage.deleteFinal(finalKey).catch(() => undefined);
    } else {
      await storage.deleteQuarantine(quarantineKey).catch(() => undefined);
    }
    throw err;
  }
}

export async function getAuthorizedMediaForServing(
  mediaId: string,
  viewer: { id: string; role: Role; suspendedAt: Date | null } | null,
  storage: StorageDriver = defaultStorageDriver
) {
  const media = await prisma.media.findUnique({
    where: { id: mediaId },
  });

  if (!media || media.removedAt !== null) {
    throw new MediaError("NOT_FOUND", "Media tidak ditemukan.", 404);
  }

  if (media.kind !== "AVATAR" && (!viewer || viewer.suspendedAt)) {
    throw new MediaError("FORBIDDEN", "Anda harus masuk untuk melihat media ini.", 401);
  }

  if (media.visibility === "PRIVATE") {
    if (!viewer || viewer.suspendedAt) {
      throw new MediaError("FORBIDDEN", "Anda tidak memiliki izin melihat file privat ini.", 403);
    }

    if (media.kind === "PAYMENT_PROOF") {
      const isAdmin = viewer.role === "ADMIN";
      const isMediaOwner = media.ownerUserId === viewer.id;
      let isRelatedParty = isAdmin || isMediaOwner;

      if (!isRelatedParty) {
        const linkedTx = await prisma.transaction.findFirst({
          where: { proofMediaId: media.id },
          select: {
            userId: true,
            booking: {
              select: {
                shift: {
                  select: {
                    shop: { select: { userId: true } },
                  },
                },
              },
            },
          },
        });

        if (
          linkedTx &&
          (linkedTx.userId === viewer.id ||
            linkedTx.booking?.shift.shop.userId === viewer.id)
        ) {
          isRelatedParty = true;
        }
      }

      if (!isRelatedParty) {
        throw new MediaError("FORBIDDEN", "Anda tidak memiliki izin melihat bukti transfer ini.", 403);
      }
    } else if (media.ownerUserId !== viewer.id && viewer.role !== "ADMIN") {
      throw new MediaError("FORBIDDEN", "Anda tidak memiliki izin melihat file privat ini.", 403);
    }
  }

  const buffer = await storage.readFinal(media.storageKey).catch(() => null);
  if (!buffer) {
    throw new MediaError("NOT_FOUND", "File media tidak tersedia di penyimpanan.", 404);
  }

  if (
    media.kind === "KYC_ID" &&
    viewer &&
    viewer.role === "ADMIN" &&
    viewer.id !== media.ownerUserId
  ) {
    const capsterProfile = await prisma.capsterProfile.findUnique({
      where: { userId: media.ownerUserId },
      select: { id: true },
    });
    await recordAuditLog({
      actorId: viewer.id,
      action: "KYC_VIEWED",
      entityType: "KYC",
      entityId: capsterProfile?.id ?? media.ownerUserId,
      metadata: {
        mediaId: media.id,
        capsterUserId: media.ownerUserId,
      },
    });
  }

  return { media, buffer };
}

export async function reorderUserMedia(
  userId: string,
  kind: MediaKind,
  orderedIds: string[]
) {
  if (orderedIds.length === 0) {
    throw new MediaError("INVALID_INPUT", "Daftar urutan media tidak boleh kosong.", 400);
  }
  const uniqueIds = new Set(orderedIds);
  if (uniqueIds.size !== orderedIds.length) {
    throw new MediaError("INVALID_INPUT", "Daftar ID media mengandung duplikat.", 400);
  }

  return prisma.$transaction(async (tx) => {
    const items = await tx.media.findMany({
      where: {
        id: { in: orderedIds },
        ownerUserId: userId,
        kind,
        removedAt: null,
      },
      select: { id: true },
    });

    if (items.length !== orderedIds.length) {
      throw new MediaError(
        "FORBIDDEN",
        "Sebagian media tidak ditemukan, berbeda jenis, atau bukan milik Anda.",
        403
      );
    }

    for (let i = 0; i < orderedIds.length; i++) {
      await tx.media.update({
        where: { id: orderedIds[i] },
        data: { sortOrder: i },
      });
    }

    return { ok: true };
  });
}

export async function softDeleteOwnMedia(userId: string, mediaId: string) {
  return prisma.$transaction(async (tx) => {
    const media = await tx.media.findUnique({ where: { id: mediaId } });
    if (!media || media.removedAt !== null) {
      throw new MediaError("NOT_FOUND", "Media tidak ditemukan.", 404);
    }
    if (media.ownerUserId !== userId) {
      throw new MediaError("FORBIDDEN", "Anda tidak berhak menghapus media ini.", 403);
    }

    if (media.kind === "KYC_ID") {
      const capsterProfile = await tx.capsterProfile.findUnique({
        where: { userId },
        select: { kycStatus: true },
      });
      if (
        capsterProfile?.kycStatus === "PENDING" ||
        capsterProfile?.kycStatus === "VERIFIED"
      ) {
        throw new MediaError(
          "FORBIDDEN",
          "Dokumen KTP tidak dapat dihapus saat sedang ditinjau atau sudah terverifikasi.",
          403
        );
      }
    }

    const updated = await tx.media.update({
      where: { id: mediaId },
      data: {
        removedAt: new Date(),
        removedById: userId,
        removeReason: "OWNER_DELETED",
      },
    });

    if (media.kind === "AVATAR") {
      await tx.user.updateMany({
        where: { id: userId, avatarUrl: `/api/media/${mediaId}` },
        data: { avatarUrl: null },
      });
    }

    return updated;
  });
}

export async function adminRemoveMedia(
  adminId: string,
  mediaId: string,
  reason: string
) {
  const cleanReason = reason.trim();
  if (cleanReason.length < 3) {
    throw new MediaError("INVALID_INPUT", "Alasan penghapusan minimal 3 karakter.", 400);
  }

  const updatedMedia = await prisma.$transaction(async (tx) => {
    const admin = await tx.user.findUnique({
      where: { id: adminId },
      select: { id: true, role: true },
    });
    if (!admin || admin.role !== "ADMIN") {
      throw new MediaError("FORBIDDEN", "Hanya admin yang dapat memoderasi media.", 403);
    }

    const media = await tx.media.findUnique({
      where: { id: mediaId },
    });
    if (!media || media.removedAt !== null) {
      throw new MediaError("NOT_FOUND", "Media tidak ditemukan atau sudah dihapus.", 404);
    }

    const updated = await tx.media.update({
      where: { id: mediaId },
      data: {
        removedAt: new Date(),
        removedById: adminId,
        removeReason: cleanReason,
      },
    });

    if (media.kind === "AVATAR") {
      await tx.user.updateMany({
        where: {
          id: media.ownerUserId,
          avatarUrl: `/api/media/${media.id}`,
        },
        data: { avatarUrl: null },
      });
    }

    await recordAuditLog(
      {
        actorId: adminId,
        action: "MEDIA_REMOVED",
        entityType: "MEDIA",
        entityId: media.id,
        metadata: {
          ownerUserId: media.ownerUserId,
          kind: media.kind,
          reason: cleanReason,
        },
      },
      tx
    );

    const notifData = NotificationDataSchema.parse({
      mediaId: media.id,
      mediaKind: media.kind,
      mediaLabel: media.label ?? undefined,
      reason: cleanReason,
    });

    await tx.notification.create({
      data: {
        userId: media.ownerUserId,
        type: "MEDIA_REMOVED",
        data: notifData,
      },
    });

    return updated;
  });

  emitRealtimeEvent({
    topic: "REPORT_UPDATED",
    userIds: [updatedMedia.ownerUserId],
    roles: ["ADMIN"],
  });
  emitRealtimeEvent({
    topic: "NOTIFICATION_UPDATED",
    userIds: [updatedMedia.ownerUserId],
    roles: ["ADMIN"],
  });

  return updatedMedia;
}

/**
 * Soft-delete semua media aktif milik user (dipanggil sebelum menghapus akun user
 * agar file fisik tetap dibersihkan oleh cron karena cascade tidak menghapus file).
 */
export async function softDeleteAllUserMedia(userId: string, actorId: string) {
  return prisma.media.updateMany({
    where: {
      ownerUserId: userId,
      removedAt: null,
    },
    data: {
      removedAt: new Date(),
      removedById: actorId,
      removeReason: "USER_ACCOUNT_DELETED",
    },
  });
}

export async function cleanupRemovedAndQuarantineMedia(
  batchLimit = 50,
  quarantineMaxAgeMs = 60 * 60 * 1000,
  storage: StorageDriver = defaultStorageDriver
) {
  const pendingCleanup = await prisma.media.findMany({
    where: {
      removedAt: { not: null },
      cleanedAt: null,
    },
    orderBy: { removedAt: "asc" },
    take: batchLimit,
    select: { id: true, storageKey: true },
  });

  let cleanedMediaCount = 0;
  for (const item of pendingCleanup) {
    await storage.deleteFinal(item.storageKey);
    await prisma.media.updateMany({
      where: { id: item.id, cleanedAt: null },
      data: { cleanedAt: new Date() },
    });
    cleanedMediaCount++;
  }

  const staleQuarantineKeys = await storage.listStaleQuarantine(
    quarantineMaxAgeMs,
    batchLimit
  );
  let cleanedQuarantineCount = 0;
  for (const key of staleQuarantineKeys) {
    await storage.deleteQuarantine(key);
    cleanedQuarantineCount++;
  }

  return {
    cleanedMediaCount,
    cleanedQuarantineCount,
  };
}

export async function listUserActiveMedia(userId: string, kind?: MediaKind) {
  return prisma.media.findMany({
    where: {
      ownerUserId: userId,
      removedAt: null,
      ...(kind ? { kind } : {}),
    },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      kind: true,
      mimeType: true,
      sizeBytes: true,
      width: true,
      height: true,
      label: true,
      sortOrder: true,
      visibility: true,
      createdAt: true,
    },
  });
}

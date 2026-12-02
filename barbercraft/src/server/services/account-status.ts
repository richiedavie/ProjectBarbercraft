import { prisma } from "@/lib/prisma";
import { copy } from "@/lib/copy";
import { DomainError } from "@/server/errors";
import { defaultStorageDriver } from "@/server/storage/local";
import type { StorageDriver } from "@/server/storage/types";

/**
 * Dipanggil tepat setelah sign-in berhasil.
 * Jika akun ditangguhkan: semua sesi milik pengguna dihapus (termasuk sesi yang baru dibuat)
 * sehingga pengguna tidak pernah memegang sesi aktif.
 */
export async function revokeSessionsIfSuspended(
  userId: string
): Promise<{ suspended: boolean }> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { suspendedAt: true },
  });

  if (!user?.suspendedAt) {
    return { suspended: false };
  }

  await prisma.session.deleteMany({ where: { userId } });
  return { suspended: true };
}

/**
 * Menghapus seluruh sesi aktif pengguna di semua perangkat.
 */
export async function revokeAllUserSessions(
  userId: string
): Promise<{ revokedCount: number }> {
  const result = await prisma.session.deleteMany({
    where: { userId },
  });
  return { revokedCount: result.count };
}

/**
 * Menghapus atau menganonimkan akun Capster setelah verifikasi email akun.
 * - Ditolak jika email konfirmasi tidak cocok (case-insensitive).
 * - Ditolak jika masih ada booking ACCEPTED atau transaksi AWAITING_CONFIRMATION.
 * - Menghapus seluruh media milik pengguna dari penyimpanan.
 */
export async function deleteCapsterAccount(
  userId: string,
  confirmEmail: string,
  storage: StorageDriver = defaultStorageDriver
): Promise<{ mode: "HARD_DELETED" | "ANONYMIZED" }> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      role: true,
      capsterProfile: { select: { id: true } },
      media: { select: { storageKey: true } },
    },
  });

  if (!user || user.role !== "CAPSTER" || !user.capsterProfile) {
    throw new DomainError("FORBIDDEN", "Akses khusus Capster.");
  }

  const normalizedConfirm = confirmEmail.trim().toLowerCase();
  const normalizedUserEmail = user.email.trim().toLowerCase();
  if (!normalizedConfirm || normalizedConfirm !== normalizedUserEmail) {
    throw new DomainError(
      "VALIDATION_ERROR",
      copy.deleteAccount.emailMismatchError
    );
  }

  const profileId = user.capsterProfile.id;

  const [activeBookings, pendingPayouts] = await Promise.all([
    prisma.booking.count({
      where: { capsterId: profileId, status: "ACCEPTED" },
    }),
    prisma.transaction.count({
      where: { userId, status: "AWAITING_CONFIRMATION" },
    }),
  ]);

  if (activeBookings > 0) {
    throw new DomainError("INVALID_STATUS", copy.deleteAccount.activeBookingError);
  }
  if (pendingPayouts > 0) {
    throw new DomainError("INVALID_STATUS", copy.deleteAccount.pendingPayoutError);
  }

  const [auditCount, txCount, reportCount, reviewCount] = await Promise.all([
    prisma.auditLog.count({ where: { actorId: userId } }),
    prisma.transaction.count({ where: { userId } }),
    prisma.report.count({
      where: {
        OR: [{ reporterId: userId }, { booking: { capsterId: profileId } }],
      },
    }),
    prisma.review.count({
      where: { OR: [{ reviewerId: userId }, { revieweeId: userId }] },
    }),
  ]);

  const hasRestrictingHistory =
    auditCount > 0 || txCount > 0 || reportCount > 0 || reviewCount > 0;

  const mediaKeys = user.media.map((m) => m.storageKey);

  const mode = await prisma.$transaction(async (tx) => {
    if (!hasRestrictingHistory) {
      await tx.user.delete({ where: { id: userId } });
      return "HARD_DELETED" as const;
    }

    await Promise.all([
      tx.session.deleteMany({ where: { userId } }),
      tx.account.deleteMany({ where: { userId } }),
      tx.pushSubscription.deleteMany({ where: { userId } }),
      tx.notification.deleteMany({ where: { userId } }),
      tx.media.deleteMany({ where: { ownerUserId: userId } }),
      tx.favoriteCapster.deleteMany({ where: { capsterId: profileId } }),
    ]);

    await tx.capsterProfile.update({
      where: { id: profileId },
      data: {
        isAvailable: false,
        isProfileVisible: false,
        whatsapp: "-",
        skills: [],
        portfolio: [],
        certificates: [],
        city: null,
        latitude: null,
        longitude: null,
        kycMediaId: null,
        kycRejectionReason: null,
        payoutChannel: null,
        payoutPhoneEncrypted: null,
        payoutPhoneLast4: null,
        payoutAccountName: null,
      },
    });

    await tx.user.update({
      where: { id: userId },
      data: {
        email: `deleted-${userId}@deleted.raapid.local`,
        emailVerified: false,
        password: null,
        name: "Akun Dihapus",
        avatarUrl: null,
        phone: null,
        role: "UNASSIGNED",
        suspendedAt: new Date(),
        suspendedReason: "ACCOUNT_DELETED",
      },
    });

    return "ANONYMIZED" as const;
  });

  if (mediaKeys.length > 0) {
    await Promise.all(
      mediaKeys.map((key) => storage.deleteFinal(key).catch(() => undefined))
    );
  }

  return { mode };
}


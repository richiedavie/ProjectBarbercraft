import { prisma } from "@/lib/prisma";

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


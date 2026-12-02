import { cookies } from "next/headers";
import type { BarberProfile } from "@prisma/client";
import { getCurrentUser, type CurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { DomainError } from "./errors";

export const ACTIVE_BRANCH_COOKIE = "raapid_active_branch_id";

/**
 * Mengambil seluruh daftar cabang Raapid Barbershop yang aktif (tidak ditangguhkan),
 * diurutkan dari yang paling awal dibuat.
 */
export async function listActiveBranches(): Promise<
  Pick<BarberProfile, "id" | "userId" | "shopName" | "city">[]
> {
  return prisma.barberProfile.findMany({
    where: {
      user: {
        suspendedAt: null,
      },
    },
    select: {
      id: true,
      userId: true,
      shopName: true,
      city: true,
    },
    orderBy: { createdAt: "asc" },
  });
}

/**
 * Menentukan cabang aktif untuk halaman Dashboard Barbershop (/owner/*):
 * - Role OWNER: selalu menggunakan `user.barberProfile`.
 * - Role ADMIN: memilih cabang berdasarkan cookie `raapid_active_branch_id` -> `user.barberProfile` -> cabang pertama yang aktif.
 */
export async function resolveOwnerBranchContext(
  user: Pick<CurrentUser, "id" | "role" | "barberProfile"> | null
): Promise<BarberProfile | null> {
  if (!user) return null;

  if (user.role === "OWNER") {
    return user.barberProfile ?? null;
  }

  if (user.role !== "ADMIN") {
    return null;
  }

  let requestedBranchId: string | undefined;
  try {
    const cookieStore = await cookies();
    requestedBranchId = cookieStore.get(ACTIVE_BRANCH_COOKIE)?.value?.trim();
  } catch {
    // Di luar HTTP request scope (misalnya Vitest) abaikan pembacaan cookie
  }

  if (requestedBranchId) {
    const chosen = await prisma.barberProfile.findFirst({
      where: {
        id: requestedBranchId,
        user: { suspendedAt: null },
      },
    });
    if (chosen) {
      return chosen;
    }
  }

  if (user.barberProfile) {
    return user.barberProfile;
  }

  const firstBranch = await prisma.barberProfile.findFirst({
    where: {
      user: { suspendedAt: null },
    },
    orderBy: { createdAt: "asc" },
  });

  return firstBranch;
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) {
    throw new DomainError("UNAUTHORIZED");
  }
  if (user.suspendedAt) {
    throw new DomainError("FORBIDDEN", "Akun Anda sedang ditangguhkan. Silakan hubungi admin.");
  }
  return user;
}

export async function requireOwner() {
  const user = await requireUser();
  if (user.role !== "OWNER" && user.role !== "ADMIN") {
    throw new DomainError("FORBIDDEN", "Akses khusus pengelola barbershop atau admin.");
  }
  const profile = await resolveOwnerBranchContext(user);
  if (!profile) {
    throw new DomainError(
      "NOT_FOUND",
      "Profil cabang Raapid Barbershop belum tersedia. Lengkapi profil cabang terlebih dahulu."
    );
  }
  return {
    user,
    profile,
    ownerUserId: profile.userId,
    isAdminActing: user.role === "ADMIN",
  };
}

export async function requireCapster() {
  const user = await requireUser();
  if (user.role !== "CAPSTER") {
    throw new DomainError("FORBIDDEN", "Akses khusus Capster.");
  }
  if (!user.capsterProfile) {
    throw new DomainError("NOT_FOUND", "Profil capster tidak ditemukan.");
  }
  return {
    user,
    profile: user.capsterProfile,
  };
}

export async function requireAdmin() {
  const user = await requireUser();
  if (user.role !== "ADMIN") {
    throw new DomainError("FORBIDDEN", "Akses khusus Administrator.");
  }
  return user;
}

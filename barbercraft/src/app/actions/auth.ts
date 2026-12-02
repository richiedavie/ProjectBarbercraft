"use server";

import { headers } from "next/headers";
import { auth } from "@/lib/auth/better-auth";
import { runAction } from "@/server/action-helper";
import { requireUser, requireCapster } from "@/server/auth";
import { DomainError } from "@/server/errors";
import {
  deleteCapsterAccount,
  revokeAllUserSessions,
  revokeSessionsIfSuspended,
} from "@/server/services/account-status";
import {
  removePushSubscription,
  removeAllUserPushSubscriptions,
} from "@/server/services/push";
import type { ActionResult } from "@/server/types";

export interface LoginInput {
  email: string;
  password?: string;
}

/**
 * Server Action untuk login pengguna dengan email dan kata sandi asli.
 * Mengembalikan role pengguna untuk penentuan tujuan redirect di client.
 * Pesan error sengaja dibuat generik agar tidak membocorkan keberadaan email.
 */
export async function loginAction(
  input: LoginInput
): Promise<ActionResult<{ role: string }>> {
  return runAction(async () => {
    const email = input.email.trim().toLowerCase();
    const password = input.password || "";

    if (!email || !password) {
      throw new DomainError("VALIDATION_ERROR", "Email dan kata sandi wajib diisi.");
    }

    try {
      const h = await headers();
      const res = await auth.api.signInEmail({
        body: {
          email,
          password,
        },
        headers: h,
      });

      if (!res || !res.user) {
        throw new DomainError("UNAUTHORIZED", "Email atau kata sandi tidak valid.");
      }

      // Akun ditangguhkan: cabut sesi yang baru dibuat, arahkan ke /ditangguhkan
      const { suspended } = await revokeSessionsIfSuspended(res.user.id);
      if (suspended) {
        return { role: "SUSPENDED" };
      }

      const role = (res.user as { role?: string }).role || "UNASSIGNED";
      return { role };
    } catch (err) {
      if (err instanceof DomainError) throw err;
      // Respons generik agar aman dari user enumeration attack
      throw new DomainError("UNAUTHORIZED", "Email atau kata sandi tidak valid.");
    }
  });
}

/**
 * Server Action untuk logout:
 * Memanggil signOut Better Auth untuk menginvalidasi session di database dan menghapus cookie.
 */
export async function logoutAction(
  redirectTo?: string,
  pushEndpointOrFormData?: string | FormData
) {
  const pushEndpoint =
    typeof pushEndpointOrFormData === "string" ? pushEndpointOrFormData : undefined;
  try {
    const h = await headers();
    const session = await auth.api.getSession({ headers: h }).catch(() => null);
    if (session?.user?.id) {
      if (pushEndpoint) {
        await removePushSubscription({
          userId: session.user.id,
          endpoint: pushEndpoint,
        }).catch(() => {});
      } else {
        await removeAllUserPushSubscriptions(session.user.id).catch(() => {});
      }
    }
    await auth.api.signOut({
      headers: h,
    });
  } catch (err) {
    console.error("Gagal sign out dari Better Auth:", err);
  }

  const { revalidatePath } = await import("next/cache");
  revalidatePath("/", "layout");

  const { redirect } = await import("next/navigation");
  redirect(redirectTo || "/login");
}

/**
 * Server Action untuk mencabut seluruh sesi aktif pengguna pada semua perangkat ("Keluar dari Semua Perangkat").
 */
export async function revokeAllSessionsAction(): Promise<
  ActionResult<{ revokedCount: number }>
> {
  return runAction(async () => {
    const user = await requireUser();

    const { revokedCount } = await revokeAllUserSessions(user.id);
    await removeAllUserPushSubscriptions(user.id).catch(() => {});

    try {
      const h = await headers();
      await auth.api.signOut({ headers: h }).catch(() => {});
    } catch {
      // Abaikan jika dipanggil di luar request HTTP (mis. saat test unit)
    }

    try {
      const { revalidatePath } = await import("next/cache");
      revalidatePath("/", "layout");
    } catch {
      // Abaikan saat dipanggil di luar Next.js request context
    }

    return { revokedCount };
  });
}

/**
 * Server Action untuk menghapus/menganonimkan akun Capster secara permanen.
 * Memerlukan konfirmasi email akun yang sesuai.
 */
export async function deleteCapsterAccountAction(input: {
  confirmEmail: string;
}): Promise<ActionResult<{ mode: "HARD_DELETED" | "ANONYMIZED" }>> {
  return runAction(async () => {
    const { user } = await requireCapster();
    const result = await deleteCapsterAccount(user.id, input.confirmEmail);

    try {
      const h = await headers();
      await auth.api.signOut({ headers: h }).catch(() => {});
    } catch {
      // Abaikan jika dipanggil di luar request HTTP (mis. saat test unit)
    }

    try {
      const { revalidatePath } = await import("next/cache");
      revalidatePath("/", "layout");
    } catch {
      // Abaikan saat dipanggil di luar Next.js request context
    }

    return result;
  });
}

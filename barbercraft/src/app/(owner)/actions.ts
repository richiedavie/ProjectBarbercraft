"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { ACTIVE_BRANCH_COOKIE, requireAdmin } from "@/server/auth";
import { DomainError } from "@/server/errors";
import { runAction } from "@/server/action-helper";
import type { ActionResult } from "@/server/types";

/**
 * Mengganti cabang aktif yang dikelola oleh Admin pada Dashboard Barbershop (/owner/*).
 */
export async function switchActiveBranchAction(
  branchId: string
): Promise<ActionResult<{ branchId: string }>> {
  return runAction(async () => {
    await requireAdmin();

    const branch = await prisma.barberProfile.findFirst({
      where: {
        id: branchId,
        user: { suspendedAt: null },
      },
      select: { id: true },
    });

    if (!branch) {
      throw new DomainError("NOT_FOUND", "Cabang tidak ditemukan.");
    }

    const cookieStore = await cookies();
    cookieStore.set(ACTIVE_BRANCH_COOKIE, branch.id, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });

    revalidatePath("/owner", "layout");
    revalidatePath("/owner");
    revalidatePath("/owner/shift");
    revalidatePath("/owner/pelamar");
    revalidatePath("/owner/pembayaran");
    revalidatePath("/owner/barbershop");
    revalidatePath("/owner/analitik");
    revalidatePath("/owner/laporan-keuangan");

    return { branchId: branch.id };
  });
}

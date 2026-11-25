"use server";

import { revalidatePath } from "next/cache";
import { runAction } from "@/server/action-helper";
import { requireOwner } from "@/server/auth";
import { toggleFavoriteCapster } from "@/server/services/favorites";
import type { ActionResult } from "@/server/types";

export async function toggleFavoriteCapsterAction(
  capsterProfileId: string
): Promise<ActionResult<{ isFavorite: boolean; capsterProfileId: string }>> {
  return runAction(async () => {
    const { profile } = await requireOwner();
    const res = await toggleFavoriteCapster({
      shopId: profile.id,
      capsterProfileId,
    });

    revalidatePath("/owner/capster");
    revalidatePath(`/owner/capster/${capsterProfileId}`);
    revalidatePath("/owner/pelamar");
    revalidatePath("/owner/shift");
    return res;
  });
}


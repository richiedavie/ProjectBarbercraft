"use server";

import { revalidatePath } from "next/cache";
import { runAction } from "@/server/action-helper";
import { requireCapster } from "@/server/auth";
import { applyShift, cancelBookingByCapster } from "@/server/services/bookings";
import type { ActionResult } from "@/server/types";

export async function applyShiftAction(shiftId: string): Promise<ActionResult> {
  return runAction(async () => {
    const { profile } = await requireCapster();

    await applyShift({
      shiftId,
      capsterProfileId: profile.id,
    });

    revalidatePath("/capster");
    revalidatePath("/capster/lamaran");
    revalidatePath("/owner/pelamar");
    revalidatePath("/owner/shift");
  });
}

export async function cancelApplicationAction(params: {
  bookingId: string;
  reason?: string;
}): Promise<ActionResult> {
  return runAction(async () => {
    const { profile } = await requireCapster();

    await cancelBookingByCapster({
      bookingId: params.bookingId,
      capsterProfileId: profile.id,
      reason: params.reason,
    });

    revalidatePath("/capster");
    revalidatePath("/capster/lamaran");
    revalidatePath("/owner/pelamar");
    revalidatePath("/owner/shift");
  });
}

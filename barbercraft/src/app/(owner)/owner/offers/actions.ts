"use server";

import { revalidatePath } from "next/cache";
import { runAction } from "@/server/action-helper";
import { requireOwner } from "@/server/auth";
import { DomainError } from "@/server/errors";
import { inviteCapsterSchema, type RebookFavoriteCapsterInput } from "@/lib/validations/offer";
import { cancelShiftOffer, inviteCapsterToShift } from "@/server/services/offers";
import { rebookFavoriteCapster } from "@/server/services/favorites";
import type { ActionResult } from "@/server/types";

export async function inviteCapsterToShiftAction(input: {
  shiftId: string;
  capsterProfileId: string;
  notes?: string;
}): Promise<ActionResult<{ bookingId: string }>> {
  return runAction(async () => {
    const { user, profile: barberProfile } = await requireOwner();
    const parsed = inviteCapsterSchema.safeParse(input);
    if (!parsed.success) {
      throw new DomainError(
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message || "Data penawaran tidak valid."
      );
    }

    const booking = await inviteCapsterToShift({
      ownerUserId: user.id,
      barberProfileId: barberProfile.id,
      shiftId: parsed.data.shiftId,
      capsterProfileId: parsed.data.capsterProfileId,
      notes: parsed.data.notes,
    });

    revalidatePath(`/owner/capster/${parsed.data.capsterProfileId}`);
    revalidatePath("/owner/shift");
    revalidatePath("/capster/lamaran");
    return { bookingId: booking.id };
  });
}

export async function cancelShiftOfferAction(
  bookingId: string
): Promise<ActionResult<{ success: boolean }>> {
  return runAction(async () => {
    const { user, profile: barberProfile } = await requireOwner();
    await cancelShiftOffer({
      ownerUserId: user.id,
      barberProfileId: barberProfile.id,
      bookingId,
    });

    revalidatePath("/owner/shift");
    revalidatePath("/capster/lamaran");
    return { success: true };
  });
}

export async function rebookFavoriteCapsterAction(
  input: RebookFavoriteCapsterInput
): Promise<ActionResult<{ shiftId: string; bookingId: string }>> {
  return runAction(async () => {
    const { user, profile: barberProfile } = await requireOwner();
    const res = await rebookFavoriteCapster({
      ownerUserId: user.id,
      barberProfileId: barberProfile.id,
      input,
    });

    revalidatePath("/owner");
    revalidatePath("/owner/shift");
    revalidatePath("/owner/pelamar");
    revalidatePath("/owner/capster");
    revalidatePath(`/owner/capster/${input.capsterProfileId}`);
    revalidatePath("/capster");
    revalidatePath("/capster/lamaran");
    return { shiftId: res.shift.id, bookingId: res.booking.id };
  });
}


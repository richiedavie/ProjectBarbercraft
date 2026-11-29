"use server";

import { revalidatePath } from "next/cache";
import { runAction } from "@/server/action-helper";
import { requireCapster } from "@/server/auth";
import { applyShift, cancelBookingByCapster } from "@/server/services/bookings";
import { respondToShiftOffer } from "@/server/services/offers";
import { checkInBooking } from "@/server/services/checkin";
import type { CheckInShiftInput } from "@/lib/validations/checkin";
import type { ActionResult } from "@/server/types";

export async function applyShiftAction(
  input:
    | string
    | {
        shiftId: string;
        proposedPayAmount?: number | null;
        counterOfferReason?: string | null;
      }
): Promise<ActionResult> {
  return runAction(async () => {
    const { profile } = await requireCapster();
    const payload =
      typeof input === "string" ? { shiftId: input } : input;

    await applyShift({
      shiftId: payload.shiftId,
      capsterProfileId: profile.id,
      proposedPayAmount: payload.proposedPayAmount,
      counterOfferReason: payload.counterOfferReason,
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

export async function respondToShiftOfferAction(params: {
  bookingId: string;
  action: "ACCEPT" | "REJECT";
  proposedPayAmount?: number | null;
  counterOfferReason?: string | null;
}): Promise<ActionResult> {
  return runAction(async () => {
    const { user, profile } = await requireCapster();

    await respondToShiftOffer({
      capsterUserId: user.id,
      capsterProfileId: profile.id,
      bookingId: params.bookingId,
      action: params.action,
      proposedPayAmount: params.proposedPayAmount,
      counterOfferReason: params.counterOfferReason,
    });

    revalidatePath("/capster");
    revalidatePath("/capster/lamaran");
    revalidatePath("/owner/pelamar");
    revalidatePath("/owner/shift");
  });
}

export const respondInvitationAction = respondToShiftOfferAction;

export async function checkInShiftAction(
  input: CheckInShiftInput
): Promise<ActionResult<{ checkedInAt: string; checkInMethod: string | null }>> {
  return runAction(async () => {
    const { profile } = await requireCapster();

    const updated = await checkInBooking({
      capsterProfileId: profile.id,
      input,
    });

    revalidatePath("/capster/lamaran");
    revalidatePath("/owner/shift");
    revalidatePath("/owner/pelamar");

    return {
      checkedInAt: updated.checkedInAt ? updated.checkedInAt.toISOString() : new Date().toISOString(),
      checkInMethod: updated.checkInMethod,
    };
  });
}

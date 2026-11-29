"use server";

import { revalidatePath } from "next/cache";
import { runAction } from "@/server/action-helper";
import { requireOwner } from "@/server/auth";
import { acceptApplicant, rejectApplicant, cancelBookingByOwner, completeBooking, markBookingNoShow } from "@/server/services/bookings";
import { decideCounterOffer } from "@/server/services/negotiation";
import { markEarningPaid } from "@/server/services/wallet";
import type { ActionResult } from "@/server/types";

export async function acceptApplicantAction(
  bookingId: string
): Promise<ActionResult<{ bookingId: string; status: string }>> {
  return runAction(async () => {
    const { profile } = await requireOwner();

    const res = await acceptApplicant({
      bookingId,
      shopId: profile.id,
    });

    revalidatePath("/owner");
    revalidatePath("/owner/pelamar");
    revalidatePath("/owner/shift");
    revalidatePath("/capster");
    revalidatePath("/capster/lamaran");

    return { bookingId: res.id, status: res.status };
  });
}

export async function rejectApplicantAction(params: {
  bookingId: string;
  reason: string;
}): Promise<ActionResult> {
  return runAction(async () => {
    const { profile } = await requireOwner();

    await rejectApplicant({
      bookingId: params.bookingId,
      shopId: profile.id,
      reason: params.reason,
    });

    revalidatePath("/owner");
    revalidatePath("/owner/pelamar");
    revalidatePath("/owner/shift");
    revalidatePath("/capster");
    revalidatePath("/capster/lamaran");
  });
}

export async function cancelBookingOwnerAction(params: {
  bookingId: string;
  reason: string;
}): Promise<ActionResult> {
  return runAction(async () => {
    const { user } = await requireOwner();

    await cancelBookingByOwner({
      bookingId: params.bookingId,
      ownerUserId: user.id,
      reason: params.reason,
    });

    revalidatePath("/owner");
    revalidatePath("/owner/pelamar");
    revalidatePath("/owner/shift");
    revalidatePath("/capster");
    revalidatePath("/capster/lamaran");
  });
}


export async function completeBookingAction(bookingId: string): Promise<ActionResult> {
  return runAction(async () => {
    const { user } = await requireOwner();

    await completeBooking({
      bookingId,
      ownerUserId: user.id,
    });

    revalidatePath("/owner");
    revalidatePath("/owner/pelamar");
    revalidatePath("/owner/shift");
    revalidatePath("/capster");
    revalidatePath("/capster/lamaran");
  });
}

export async function markBookingNoShowAction(params: {
  bookingId: string;
  reason: string;
}): Promise<ActionResult> {
  return runAction(async () => {
    const { user } = await requireOwner();

    await markBookingNoShow({
      bookingId: params.bookingId,
      ownerUserId: user.id,
      reason: params.reason,
    });

    revalidatePath("/owner");
    revalidatePath("/owner/pelamar");
    revalidatePath("/owner/shift");
    revalidatePath("/capster");
    revalidatePath("/capster/lamaran");
  });
}

export async function markEarningPaidAction(params: {
  transactionId: string;
}): Promise<ActionResult> {
  return runAction(async () => {
    const { user } = await requireOwner();

    await markEarningPaid({
      transactionId: params.transactionId,
      ownerUserId: user.id,
    });

    revalidatePath("/owner");
    revalidatePath("/owner/pelamar");
    revalidatePath("/owner/shift");
    revalidatePath("/capster/dompet");
  });
}

export async function decideCounterOfferAction(params: {
  bookingId: string;
  decision: "ACCEPT" | "REJECT";
}): Promise<
  ActionResult<{
    bookingId: string;
    status: string;
    counterOfferStatus: "ACCEPTED" | "REJECTED";
    agreedPayAmount: number | null;
  }>
> {
  return runAction(async () => {
    const { profile } = await requireOwner();

    const res = await decideCounterOffer({
      bookingId: params.bookingId,
      shopId: profile.id,
      decision: params.decision,
    });

    revalidatePath("/owner");
    revalidatePath("/owner/pelamar");
    revalidatePath("/owner/shift");
    revalidatePath("/capster");
    revalidatePath("/capster/lamaran");

    return {
      bookingId: res.id,
      status: res.status,
      counterOfferStatus: res.counterOfferStatus,
      agreedPayAmount: res.agreedPayAmount,
    };
  });
}

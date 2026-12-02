"use server";

import { revalidatePath } from "next/cache";
import { runAction } from "@/server/action-helper";
import { requireOwner, requireCapster } from "@/server/auth";
import { createReview } from "@/server/services/reviews";
import type { ActionResult } from "@/server/types";

export interface SubmitReviewActionParams {
  bookingId: string;
  rating: number;
  comment?: string | null;
}

export async function submitOwnerReviewAction(
  params: SubmitReviewActionParams
): Promise<ActionResult> {
  return runAction(async () => {
    const { ownerUserId } = await requireOwner();

    await createReview({
      bookingId: params.bookingId,
      reviewerUserId: ownerUserId,
      rating: params.rating,
      comment: params.comment,
    });

    revalidatePath("/owner");
    revalidatePath("/owner/pelamar");
    revalidatePath("/owner/shift");
  });
}

export async function submitCapsterReviewAction(
  params: SubmitReviewActionParams
): Promise<ActionResult> {
  return runAction(async () => {
    const { user } = await requireCapster();

    await createReview({
      bookingId: params.bookingId,
      reviewerUserId: user.id,
      rating: params.rating,
      comment: params.comment,
    });

    revalidatePath("/capster");
    revalidatePath("/capster/lamaran");
    revalidatePath("/capster/shift");
  });
}


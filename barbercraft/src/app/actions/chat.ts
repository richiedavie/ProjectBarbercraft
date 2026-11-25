"use server";

import { revalidatePath } from "next/cache";
import { runAction } from "@/server/action-helper";
import { requireUser } from "@/server/auth";
import {
  sendBookingMessage,
  type BookingMessageDTO,
} from "@/server/services/chat";
import type { ActionResult } from "@/server/types";

export async function sendBookingMessageAction(
  bookingId: string,
  rawBody: string
): Promise<ActionResult<{ message: BookingMessageDTO }>> {
  return runAction(async () => {
    const user = await requireUser();
    const message = await sendBookingMessage({
      bookingId,
      senderId: user.id,
      rawBody,
    });

    revalidatePath("/owner/pelamar");
    revalidatePath("/owner/shift");
    revalidatePath("/capster/lamaran");

    return { message };
  });
}


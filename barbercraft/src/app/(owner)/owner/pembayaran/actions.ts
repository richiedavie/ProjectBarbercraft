"use server";

import { revalidatePath } from "next/cache";
import type { PaymentChannel } from "@prisma/client";
import { runAction } from "@/server/action-helper";
import { requireOwner } from "@/server/auth";
import {
  createOrSelectPaymentOrder,
  simulateSandboxPaymentPaid,
} from "@/server/services/payments";
import type { ActionResult } from "@/server/types";

export async function createPaymentOrderAction(params: {
  bookingId: string;
  channel: PaymentChannel;
}): Promise<
  ActionResult<{
    id: string;
    externalId: string;
    channel: PaymentChannel;
    shiftAmount: number;
    platformFee: number;
    totalAmount: number;
    qrString: string | null;
    checkoutUrl: string | null;
    expiresAt: string;
    status: string;
  }>
> {
  return runAction(async () => {
    const { user } = await requireOwner();

    const order = await createOrSelectPaymentOrder({
      bookingId: params.bookingId,
      ownerUserId: user.id,
      channel: params.channel,
    });

    revalidatePath(`/owner/pembayaran/${params.bookingId}`);
    revalidatePath("/owner/pelamar");

    return {
      id: order.id,
      externalId: order.externalId,
      channel: order.channel,
      shiftAmount: order.shiftAmount,
      platformFee: order.platformFee,
      totalAmount: order.totalAmount,
      qrString: order.qrString,
      checkoutUrl: order.checkoutUrl,
      expiresAt: order.expiresAt.toISOString(),
      status: order.status,
    };
  });
}

export async function simulateSandboxPaymentAction(
  bookingId: string
): Promise<ActionResult<{ ok: boolean }>> {
  return runAction(async () => {
    const { user } = await requireOwner();

    await simulateSandboxPaymentPaid({
      bookingId,
      ownerUserId: user.id,
    });

    revalidatePath(`/owner/pembayaran/${bookingId}`);
    revalidatePath("/owner/pelamar");
    revalidatePath("/owner/shift");
    revalidatePath("/capster/lamaran");
    revalidatePath("/capster/dompet");

    return { ok: true };
  });
}


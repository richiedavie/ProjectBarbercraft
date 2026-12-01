"use server";

import { revalidatePath } from "next/cache";
import type { PaymentChannel } from "@prisma/client";
import { runAction } from "@/server/action-helper";
import { requireOwner } from "@/server/auth";
import {
  createOrSelectPaymentOrder,
  generateQrCodeDataUrl,
  simulateSandboxPaymentPaid,
  syncPaymentOrderWithGateway,
} from "@/server/services/payments";
import {
  createBookingTip,
  simulateSandboxTipPaid,
} from "@/server/services/tips";
import { markTransactionPaid, type DirectPayoutMethod } from "@/server/services/wallet";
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
    qrDataUrl: string | null;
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

    const qrDataUrl = order.qrString
      ? await generateQrCodeDataUrl(order.qrString)
      : null;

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
      qrDataUrl,
      checkoutUrl: order.checkoutUrl,
      expiresAt: order.expiresAt.toISOString(),
      status: order.status,
    };
  });
}

export async function syncPaymentStatusAction(
  bookingId: string
): Promise<ActionResult<{ status: string; synced: boolean }>> {
  return runAction(async () => {
    const { user } = await requireOwner();

    const res = await syncPaymentOrderWithGateway(bookingId, {
      ownerUserId: user.id,
    });

    if (res.synced || res.status !== "PENDING") {
      revalidatePath(`/owner/pembayaran/${bookingId}`);
      revalidatePath("/owner/pelamar");
      revalidatePath("/owner/shift");
      revalidatePath("/capster/lamaran");
      revalidatePath("/capster/dompet");
    }

    return {
      status: res.status,
      synced: Boolean("synced" in res && res.synced),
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

export async function createBookingTipAction(params: {
  bookingId: string;
  amount: number;
  channel?: PaymentChannel | null;
}): Promise<
  ActionResult<{
    id: string;
    amount: number;
    status: string;
    channel: PaymentChannel | null;
    qrString: string | null;
    qrDataUrl: string | null;
    checkoutUrl: string | null;
  }>
> {
  return runAction(async () => {
    const { user } = await requireOwner();

    const tip = await createBookingTip({
      bookingId: params.bookingId,
      ownerUserId: user.id,
      amount: params.amount,
      channel: params.channel,
    });

    const qrDataUrl = tip.qrString
      ? await generateQrCodeDataUrl(tip.qrString)
      : null;

    revalidatePath("/owner/shift");
    revalidatePath("/owner/pelamar");
    revalidatePath("/capster/dompet");
    revalidatePath(`/invoice/${params.bookingId}`);

    return {
      id: tip.id,
      amount: tip.amount,
      status: tip.status,
      channel: tip.channel,
      qrString: tip.qrString,
      qrDataUrl,
      checkoutUrl: tip.checkoutUrl,
    };
  });
}

export async function simulateSandboxTipPaymentAction(
  bookingId: string
): Promise<ActionResult<{ ok: boolean }>> {
  return runAction(async () => {
    const { user } = await requireOwner();

    await simulateSandboxTipPaid({
      bookingId,
      ownerUserId: user.id,
    });

    revalidatePath("/owner/shift");
    revalidatePath("/owner/pelamar");
    revalidatePath("/capster/dompet");
    revalidatePath(`/invoice/${bookingId}`);

    return { ok: true };
  });
}

export async function markTransactionPaidAction(params: {
  transactionId: string;
  payoutMethod: DirectPayoutMethod;
  proofMediaId?: string | null;
  payoutNote?: string | null;
}): Promise<ActionResult<{ id: string; status: string }>> {
  return runAction(async () => {
    const { user } = await requireOwner();

    const updated = await markTransactionPaid({
      transactionId: params.transactionId,
      ownerUserId: user.id,
      payoutMethod: params.payoutMethod,
      proofMediaId: params.proofMediaId,
      payoutNote: params.payoutNote,
    });

    revalidatePath("/owner/pembayaran");
    revalidatePath("/owner/pelamar");
    revalidatePath("/owner/shift");
    revalidatePath("/owner/laporan-keuangan");
    revalidatePath("/capster/dompet");
    revalidatePath("/capster/laporan-keuangan");
    if (updated?.bookingId) {
      revalidatePath(`/invoice/${updated.bookingId}`);
    }

    return {
      id: updated.id,
      status: updated.status,
    };
  });
}

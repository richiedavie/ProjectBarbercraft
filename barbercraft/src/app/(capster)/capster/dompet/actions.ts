"use server";

import { revalidatePath } from "next/cache";
import { runAction } from "@/server/action-helper";
import { requireCapster } from "@/server/auth";
import {
  confirmPayoutReceived,
  disputePayout,
} from "@/server/services/wallet";
import type { ActionResult } from "@/server/types";

export async function confirmPayoutReceivedAction(params: {
  transactionId: string;
}): Promise<ActionResult<{ id: string; status: string; receiptNumber: string | null }>> {
  return runAction(async () => {
    const { user } = await requireCapster();

    const updated = await confirmPayoutReceived({
      transactionId: params.transactionId,
      capsterUserId: user.id,
    });

    revalidatePath("/capster/dompet");
    revalidatePath("/capster/laporan-keuangan");
    revalidatePath("/owner/pembayaran");
    revalidatePath("/owner/pelamar");
    revalidatePath("/owner/laporan-keuangan");
    if (updated.bookingId) {
      revalidatePath(`/invoice/${updated.bookingId}`);
    }

    return {
      id: updated.id,
      status: updated.status,
      receiptNumber: updated.receiptNumber ?? null,
    };
  });
}

export async function disputePayoutAction(params: {
  transactionId: string;
  disputeReason: string;
}): Promise<ActionResult<{ id: string; disputeReason: string | null }>> {
  return runAction(async () => {
    const { user } = await requireCapster();

    const updated = await disputePayout({
      transactionId: params.transactionId,
      capsterUserId: user.id,
      disputeReason: params.disputeReason,
    });

    revalidatePath("/capster/dompet");
    revalidatePath("/owner/pembayaran");
    revalidatePath("/admin/laporan");
    if (updated.bookingId) {
      revalidatePath(`/invoice/${updated.bookingId}`);
    }

    return {
      id: updated.id,
      disputeReason: updated.disputeReason ?? null,
    };
  });
}

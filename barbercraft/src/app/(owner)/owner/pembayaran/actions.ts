"use server";

import { revalidatePath } from "next/cache";
import { runAction } from "@/server/action-helper";
import { requireOwner } from "@/server/auth";
import { markTransactionPaid, type DirectPayoutMethod } from "@/server/services/wallet";
import type { ActionResult } from "@/server/types";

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

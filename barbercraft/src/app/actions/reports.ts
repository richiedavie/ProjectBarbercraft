"use server";

import { revalidatePath } from "next/cache";
import { runAction } from "@/server/action-helper";
import { requireUser } from "@/server/auth";
import { createReport } from "@/server/services/reports";
import type { ReportType } from "@prisma/client";
import type { ActionResult } from "@/server/types";

export interface SubmitReportInput {
  type: ReportType;
  message: string;
  bookingId?: string;
  transactionId?: string;
  reviewId?: string;
}

/**
 * Server Action: Mengajukan Laporan / Sengketa oleh pengguna aktif (Capster / Owner)
 */
export async function submitReportAction(
  input: SubmitReportInput
): Promise<ActionResult<{ reportId: string }>> {
  return runAction(async () => {
    const user = await requireUser();

    const report = await createReport({
      reporterUserId: user.id,
      type: input.type,
      message: input.message,
      bookingId: input.bookingId,
      transactionId: input.transactionId,
      reviewId: input.reviewId,
    });

    revalidatePath("/capster/dompet");
    revalidatePath("/capster/lamaran");
    revalidatePath("/capster/profil");
    revalidatePath("/owner/barbershop");
    return { reportId: report.id };
  });
}


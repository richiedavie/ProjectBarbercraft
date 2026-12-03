"use server";

import { revalidatePath } from "next/cache";
import { runAction } from "@/server/action-helper";
import { requireAdmin } from "@/server/auth";
import {
  reverseNoShowToCompleted,
  suspendUser,
  unsuspendUser,
  hideReview,
  unhideReview,
  createBranchOwnerByAdmin,
} from "@/server/services/admin";
import type { CreateBranchOwnerInput } from "@/lib/validations/profile";
import { updateReportStatus } from "@/server/services/reports";
import { adminRemoveMedia } from "@/server/services/media";
import { approveCapsterKyc, rejectCapsterKyc } from "@/server/services/kyc";
import { adminVerifyPayout, adminRejectPayoutProof } from "@/server/services/wallet";
import type { ActionResult } from "@/server/types";

/**
 * Admin Action: Membalikkan status NO_SHOW ke COMPLETED lewat sengketa
 */
export async function reverseNoShowAction(params: {
  reportId: string;
  resolutionNote: string;
}): Promise<ActionResult<{ success: boolean }>> {
  return runAction(async () => {
    const admin = await requireAdmin();

    await reverseNoShowToCompleted({
      reportId: params.reportId,
      adminUserId: admin.id,
      resolutionNote: params.resolutionNote,
    });

    revalidatePath("/admin/laporan");
    revalidatePath("/admin");
    return { success: true };
  });
}

/**
 * Admin Action: Menyelesaikan atau menolak laporan umum
 */
export async function updateReportStatusAction(params: {
  reportId: string;
  action: "RESOLVED" | "REJECTED";
  resolutionNote: string;
}): Promise<ActionResult<{ success: boolean }>> {
  return runAction(async () => {
    const admin = await requireAdmin();

    await updateReportStatus({
      reportId: params.reportId,
      adminUserId: admin.id,
      action: params.action,
      resolutionNote: params.resolutionNote,
    });

    revalidatePath("/admin/laporan");
    revalidatePath("/admin");
    return { success: true };
  });
}

/**
 * Admin Action: Menangguhkan user (Owner / Capster)
 */
export async function suspendUserAction(params: {
  targetUserId: string;
  reason: string;
}): Promise<ActionResult<{ success: boolean }>> {
  return runAction(async () => {
    const admin = await requireAdmin();

    await suspendUser({
      adminUserId: admin.id,
      targetUserId: params.targetUserId,
      reason: params.reason,
    });

    revalidatePath("/admin/pengguna");
    revalidatePath("/admin");
    return { success: true };
  });
}

/**
 * Admin Action: Membatalkan penangguhan user
 */
export async function unsuspendUserAction(params: {
  targetUserId: string;
}): Promise<ActionResult<{ success: boolean }>> {
  return runAction(async () => {
    const admin = await requireAdmin();

    await unsuspendUser({
      adminUserId: admin.id,
      targetUserId: params.targetUserId,
    });

    revalidatePath("/admin/pengguna");
    revalidatePath("/admin");
    return { success: true };
  });
}

/**
 * Admin Action: Menyembunyikan ulasan (moderasi)
 */
export async function hideReviewAction(params: {
  reviewId: string;
  reason: string;
}): Promise<ActionResult<{ success: boolean }>> {
  return runAction(async () => {
    const admin = await requireAdmin();

    await hideReview({
      adminUserId: admin.id,
      reviewId: params.reviewId,
      reason: params.reason,
    });

    revalidatePath("/admin/ulasan");
    revalidatePath("/admin");
    return { success: true };
  });
}

/**
 * Admin Action: Mengembalikan ulasan yang disembunyikan
 */
export async function unhideReviewAction(params: {
  reviewId: string;
}): Promise<ActionResult<{ success: boolean }>> {
  return runAction(async () => {
    const admin = await requireAdmin();

    await unhideReview({
      adminUserId: admin.id,
      reviewId: params.reviewId,
    });

    revalidatePath("/admin/ulasan");
    revalidatePath("/admin");
    return { success: true };
  });
}

/**
 * Admin Action: Menghapus media (moderasi) dengan alasan wajib + audit log
 */
export async function removeMediaAction(params: {
  mediaId: string;
  reason: string;
}): Promise<ActionResult<{ success: boolean }>> {
  return runAction(async () => {
    const admin = await requireAdmin();

    await adminRemoveMedia(admin.id, params.mediaId, params.reason);

    revalidatePath("/admin/media");
    revalidatePath("/admin/audit");
    revalidatePath("/admin");
    return { success: true };
  });
}

/**
 * Admin Action: Menyetujui pengajuan KYC KTP Capster
 */
export async function approveKycAction(params: {
  capsterProfileId: string;
}): Promise<ActionResult<{ success: boolean }>> {
  return runAction(async () => {
    const admin = await requireAdmin();

    await approveCapsterKyc({
      adminUserId: admin.id,
      capsterProfileId: params.capsterProfileId,
    });

    revalidatePath("/admin/kyc");
    revalidatePath("/admin/pengguna");
    revalidatePath("/admin/audit");
    revalidatePath("/admin");
    revalidatePath("/owner/capster");
    revalidatePath("/capster/profil");
    return { success: true };
  });
}

/**
 * Admin Action: Menolak pengajuan KYC KTP Capster dengan alasan wajib
 */
export async function rejectKycAction(params: {
  capsterProfileId: string;
  reason: string;
}): Promise<ActionResult<{ success: boolean }>> {
  return runAction(async () => {
    const admin = await requireAdmin();

    await rejectCapsterKyc({
      adminUserId: admin.id,
      capsterProfileId: params.capsterProfileId,
      reason: params.reason,
    });

    revalidatePath("/admin/kyc");
    revalidatePath("/admin/pengguna");
    revalidatePath("/admin/audit");
    revalidatePath("/admin");
    revalidatePath("/capster/profil");
    return { success: true };
  });
}

/**
 * Admin Action: Membuat akun Pengelola & Cabang Raapid Barbershop (OWNER + BarberProfile)
 */
export async function createBranchOwnerAction(
  input: CreateBranchOwnerInput
): Promise<ActionResult<{ userId: string; branchId: string; shopName: string }>> {
  return runAction(async () => {
    const admin = await requireAdmin();

    const created = await createBranchOwnerByAdmin({
      ...input,
      adminUserId: admin.id,
    });

    revalidatePath("/admin/pengguna");
    revalidatePath("/admin/audit");
    revalidatePath("/admin");
    revalidatePath("/owner");
    revalidatePath("/owner/barbershop");
    revalidatePath("/");

    return {
      userId: created.userId,
      branchId: created.branchId,
      shopName: created.shopName,
    };
  });
}

/**
 * Admin Action: Mengonfirmasi dan mengesahkan bukti pembayaran menjadi lunas
 */
export async function adminVerifyPayoutAction(params: {
  transactionId: string;
  verificationNote?: string | null;
}): Promise<ActionResult<{ id: string; status: string; receiptNumber: string | null }>> {
  return runAction(async () => {
    const admin = await requireAdmin();

    const updated = await adminVerifyPayout({
      transactionId: params.transactionId,
      adminUserId: admin.id,
      verificationNote: params.verificationNote,
    });

    revalidatePath("/admin/pembayaran");
    revalidatePath("/admin/laporan");
    revalidatePath("/admin");
    revalidatePath("/owner/pembayaran");
    revalidatePath("/owner/laporan-keuangan");
    revalidatePath("/capster/dompet");
    revalidatePath("/capster/laporan-keuangan");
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

/**
 * Admin Action: Menolak bukti pembayaran dan meminta pengelola mengunggah ulang
 */
export async function adminRejectPayoutProofAction(params: {
  transactionId: string;
  reason: string;
}): Promise<ActionResult<{ id: string; status: string }>> {
  return runAction(async () => {
    const admin = await requireAdmin();

    const updated = await adminRejectPayoutProof({
      transactionId: params.transactionId,
      adminUserId: admin.id,
      reason: params.reason,
    });

    revalidatePath("/admin/pembayaran");
    revalidatePath("/admin/laporan");
    revalidatePath("/admin");
    revalidatePath("/owner/pembayaran");
    revalidatePath("/capster/dompet");
    if (updated.bookingId) {
      revalidatePath(`/invoice/${updated.bookingId}`);
    }

    return {
      id: updated.id,
      status: updated.status,
    };
  });
}


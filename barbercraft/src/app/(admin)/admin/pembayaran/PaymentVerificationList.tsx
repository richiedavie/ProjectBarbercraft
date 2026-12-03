"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Clock, FileImage, X } from "lucide-react";
import { FilterChip } from "@/components/shared/Chips";
import { copy } from "@/lib/copy";
import { formatDateId, formatDateTimeWib, formatRupiah } from "@/lib/format";
import {
  adminRejectPayoutProofAction,
  adminVerifyPayoutAction,
} from "@/app/(admin)/admin/actions";
import type { AdminPaymentVerificationsData } from "@/lib/queries/admin";

type FilterKey = "AWAITING_CONFIRMATION" | "COMPLETED" | "PENDING" | "ALL";

export function PaymentVerificationList({
  data,
}: {
  data: AdminPaymentVerificationsData;
}) {
  const router = useRouter();
  const [filter, setFilter] = React.useState<FilterKey>("AWAITING_CONFIRMATION");
  const [rejectingId, setRejectingId] = React.useState<string | null>(null);
  const [rejectReason, setRejectReason] = React.useState("");
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [successMsg, setSuccessMsg] = React.useState<string | null>(null);
  const [previewProofUrl, setPreviewProofUrl] = React.useState<string | null>(null);

  const filtered = React.useMemo(() => {
    if (filter === "ALL") return data.items;
    return data.items.filter((item) => item.status === filter);
  }, [data.items, filter]);

  async function handleVerify(transactionId: string) {
    setError(null);
    setSuccessMsg(null);
    setBusyId(transactionId);
    try {
      const res = await adminVerifyPayoutAction({ transactionId });
      if (!res.ok) {
        setError(res.error || "Gagal mengesahkan pembayaran.");
        return;
      }
      setSuccessMsg("Pembayaran berhasil diverifikasi dan disahkan lunas.");
      router.refresh();
    } catch {
      setError("Terjadi kesalahan saat mengesahkan pembayaran.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleRejectSubmit(e: React.FormEvent, transactionId: string) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (rejectReason.trim().length < 5) {
      setError("Alasan penolakan wajib diisi minimal 5 karakter.");
      return;
    }

    setBusyId(transactionId);
    try {
      const res = await adminRejectPayoutProofAction({
        transactionId,
        reason: rejectReason.trim(),
      });
      if (!res.ok) {
        setError(res.error || "Gagal menolak bukti pembayaran.");
        return;
      }
      setRejectingId(null);
      setRejectReason("");
      setSuccessMsg("Bukti pembayaran ditolak dan dikembalikan ke pengelola cabang.");
      router.refresh();
    } catch {
      setError("Terjadi kesalahan saat menolak bukti pembayaran.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      {error && (
        <div className="p-3.5 rounded-[8px] border border-[#C0392B] bg-[#FFF9F0] text-[#C0392B] text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-3.5 rounded-[8px] border border-[#0F5C3A] bg-[#FFF9F0] text-[#0F5C3A] text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <FilterChip
          label={`Menunggu Verifikasi (${data.awaitingCount})`}
          active={filter === "AWAITING_CONFIRMATION"}
          onClick={() => setFilter("AWAITING_CONFIRMATION")}
        />
        <FilterChip
          label={`Lunas (${data.completedCount})`}
          active={filter === "COMPLETED"}
          onClick={() => setFilter("COMPLETED")}
        />
        <FilterChip
          label={`Belum Dibayar / Ditolak (${data.pendingCount})`}
          active={filter === "PENDING"}
          onClick={() => setFilter("PENDING")}
        />
        <FilterChip
          label={`Semua (${data.items.length})`}
          active={filter === "ALL"}
          onClick={() => setFilter("ALL")}
        />
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-10 text-center text-sm text-[#5C5C5C]">
          {filter === "AWAITING_CONFIRMATION"
            ? copy.adminPayments.emptyAwaiting
            : copy.adminPayments.emptyAll}
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((tx) => {
            const isAwaiting = tx.status === "AWAITING_CONFIRMATION";
            const isCompleted = tx.status === "COMPLETED";
            const isPendingRejected = tx.status === "PENDING" && Boolean(tx.disputeReason);

            return (
              <div
                key={tx.id}
                className="bg-white border border-[#E6DFD3] rounded-[12px] p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-extrabold text-[#1B1B1B]">
                        {tx.shopName}
                      </span>
                      <span className="text-xs text-[#5C5C5C]">• {tx.capsterName}</span>
                      {isCompleted ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] border border-[#0F5C3A] bg-[#FFF9F0] text-[#0F5C3A] text-[11px] font-bold">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>{copy.payroll.statusCompleted}</span>
                        </span>
                      ) : isAwaiting ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] border border-[#F26B21] bg-[#FFF9F0] text-[#F26B21] text-[11px] font-bold">
                          <Clock className="w-3 h-3" />
                          <span>{copy.payroll.invoiceAwaitingTitle}</span>
                        </span>
                      ) : isPendingRejected ? (
                        <span className="px-2 py-0.5 rounded-[6px] border border-[#C0392B] bg-[#FFF9F0] text-[#C0392B] text-[11px] font-bold">
                          {copy.payroll.statusProofRejected}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-[6px] border border-[#E6DFD3] bg-[#FFF9F0] text-[#5C5C5C] text-[11px] font-bold">
                          {copy.payroll.statusPending}
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-[#5C5C5C]">
                      {tx.shiftTitle}
                      {tx.shiftDate ? ` • ${formatDateId(tx.shiftDate)}` : ""}
                      {tx.payoutMethod
                        ? ` • ${
                            tx.payoutMethod === "CASH"
                              ? copy.payroll.methodCash
                              : copy.payroll.methodTransfer
                          }`
                        : ""}
                    </p>

                    <p className="text-xs text-[#5C5C5C]">
                      {tx.markedPaidAt
                        ? `Bukti dikirim: ${formatDateTimeWib(tx.markedPaidAt)}`
                        : `Dibuat: ${formatDateTimeWib(tx.createdAt)}`}
                      {tx.paidAt ? ` • Disahkan: ${formatDateTimeWib(tx.paidAt)}` : ""}
                    </p>

                    {tx.payoutNote && (
                      <p className="text-xs text-[#1B1B1B]">
                        Catatan: <strong>{tx.payoutNote}</strong>
                      </p>
                    )}

                    {tx.disputeReason && (
                      <p className="text-xs text-[#C0392B] font-semibold">
                        {isPendingRejected
                          ? `${copy.payroll.adminRejectionReasonLabel}: ${tx.disputeReason}`
                          : `Sanggahan Capster: ${tx.disputeReason}`}
                      </p>
                    )}
                  </div>

                  <div className="sm:text-right space-y-2 shrink-0">
                    <p className="text-lg font-extrabold text-[#F26B21]">
                      {formatRupiah(tx.amount)}
                    </p>
                    {tx.receiptNumber && (
                      <p className="text-[11px] font-mono text-[#5C5C5C]">
                        {tx.receiptNumber}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#E6DFD3]">
                  {tx.proofMediaId && (
                    <button
                      type="button"
                      onClick={() => setPreviewProofUrl(`/api/media/${tx.proofMediaId}`)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] border border-[#E6DFD3] bg-[#FFF9F0] hover:border-[#1B1B1B] text-xs font-bold text-[#1B1B1B] cursor-pointer"
                    >
                      <FileImage className="w-3.5 h-3.5" />
                      <span>{copy.payroll.viewProofBtn}</span>
                    </button>
                  )}

                  {tx.bookingId && (
                    <Link
                      href={`/invoice/${tx.bookingId}`}
                      className="px-3 py-1.5 rounded-[8px] border border-[#E6DFD3] bg-white hover:border-[#1B1B1B] text-xs font-bold text-[#1B1B1B]"
                    >
                      {copy.adminPayments.openInvoiceBtn}
                    </Link>
                  )}

                  {isAwaiting && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === tx.id}
                        onClick={() => handleVerify(tx.id)}
                        className="px-3.5 py-1.5 rounded-[8px] bg-[#0F5C3A] hover:bg-[#0c492e] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        {busyId === tx.id
                          ? copy.payroll.adminVerifyingBtn
                          : copy.payroll.adminVerifyBtn}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === tx.id}
                        onClick={() => {
                          setRejectingId(rejectingId === tx.id ? null : tx.id);
                          setRejectReason("");
                        }}
                        className="px-3.5 py-1.5 rounded-[8px] border border-[#C0392B] bg-white text-[#C0392B] hover:bg-[#FFF9F0] text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        {copy.payroll.adminRejectBtn}
                      </button>
                    </>
                  )}
                </div>

                {rejectingId === tx.id && (
                  <form
                    onSubmit={(e) => handleRejectSubmit(e, tx.id)}
                    className="p-4 rounded-[10px] border border-[#C0392B] bg-[#FFF9F0] space-y-3"
                  >
                    <label className="block text-xs font-bold text-[#C0392B]">
                      {copy.payroll.adminRejectReasonLabel}
                    </label>
                    <textarea
                      rows={2}
                      maxLength={500}
                      required
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder={copy.payroll.adminRejectReasonPlaceholder}
                      className="w-full p-3 rounded-[8px] border border-[#E6DFD3] bg-white text-xs text-[#1B1B1B] focus:outline-none focus:border-[#C0392B]"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setRejectingId(null);
                          setRejectReason("");
                        }}
                        className="px-3.5 py-2 rounded-[8px] border border-[#E6DFD3] bg-white text-xs font-bold text-[#1B1B1B] cursor-pointer"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        disabled={busyId === tx.id}
                        className="px-4 py-2 rounded-[8px] bg-[#C0392B] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        {busyId === tx.id
                          ? copy.payroll.adminRejectingBtn
                          : copy.payroll.adminRejectSubmitBtn}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            );
          })}
        </div>
      )}

      {previewProofUrl && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E6DFD3] rounded-[12px] max-w-lg w-full p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E6DFD3] pb-3">
              <h3 className="text-sm font-bold text-[#1B1B1B]">
                {copy.payroll.viewProofBtn}
              </h3>
              <button
                type="button"
                onClick={() => setPreviewProofUrl(null)}
                className="p-1 rounded-[6px] border border-[#E6DFD3] text-[#5C5C5C] hover:text-[#1B1B1B] cursor-pointer"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-[#FFF9F0] border border-[#E6DFD3] rounded-[8px] p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewProofUrl}
                alt="Bukti Transfer Pembayaran"
                className="max-h-[70vh] w-auto mx-auto object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileImage,
  Upload,
  X,
} from "lucide-react";
import { copy } from "@/lib/copy";
import { formatDateTimeWib, formatRupiah } from "@/lib/format";
import { markTransactionPaidAction } from "@/app/(owner)/owner/pembayaran/actions";
import {
  adminRejectPayoutProofAction,
  adminVerifyPayoutAction,
} from "@/app/(admin)/admin/actions";
import {
  confirmPayoutReceivedAction,
  disputePayoutAction,
} from "@/app/(capster)/capster/dompet/actions";

interface InvoicePaymentActionPanelProps {
  transactionId: string;
  bookingId: string;
  viewMode: "OWNER" | "CAPSTER" | "ADMIN";
  transactionStatus: string | null;
  paymentStatus: "PAID" | "AWAITING_CONFIRMATION" | "PENDING" | "CANCELLED";
  payoutMethod: string | null;
  payoutNote: string | null;
  proofMediaId: string | null;
  markedPaidAt: string | null;
  paidAt: string | null;
  confirmedByCapsterAt: string | null;
  disputeReason: string | null;
  amount: number;
}

const MAX_PROOF_BYTES = 5 * 1024 * 1024;

export function InvoicePaymentActionPanel({
  transactionId,
  viewMode,
  transactionStatus,
  payoutMethod,
  payoutNote,
  proofMediaId,
  markedPaidAt,
  paidAt,
  confirmedByCapsterAt,
  disputeReason,
  amount,
}: InvoicePaymentActionPanelProps) {
  const router = useRouter();

  // Form state for submitting payment proof (Owner / Admin)
  const [selectedMethod, setSelectedMethod] = React.useState<"TRANSFER" | "CASH">("TRANSFER");
  const [note, setNote] = React.useState("");
  const [uploadedMediaId, setUploadedMediaId] = React.useState<string | null>(null);
  const [uploadedPreviewUrl, setUploadedPreviewUrl] = React.useState<string | null>(null);
  const [uploadedFilename, setUploadedFilename] = React.useState<string | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);

  // Admin verify / reject state
  const [showRejectForm, setShowRejectForm] = React.useState(false);
  const [rejectReason, setRejectReason] = React.useState("");

  // Capster confirm / dispute state
  const [showDisputeForm, setShowDisputeForm] = React.useState(false);
  const [disputeInput, setDisputeInput] = React.useState("");

  // Shared UI state
  const [error, setError] = React.useState<string | null>(null);
  const [successMsg, setSuccessMsg] = React.useState<string | null>(null);
  const [previewModalUrl, setPreviewModalUrl] = React.useState<string | null>(null);

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setError(null);
    setSuccessMsg(null);
    if (file.size > MAX_PROOF_BYTES) {
      setError("Ukuran file bukti pembayaran maksimal 5 MB.");
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("kind", "PAYMENT_PROOF");
      formData.append("file", file);

      const res = await fetch("/api/media/upload", {
        method: "POST",
        body: formData,
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Gagal mengunggah bukti pembayaran.");
        return;
      }

      setUploadedMediaId(json.media.id);
      setUploadedPreviewUrl(json.media.url);
      setUploadedFilename(file.name);
    } catch {
      setError("Terjadi kesalahan jaringan saat mengunggah bukti pembayaran.");
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmitProof(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (selectedMethod === "TRANSFER" && !uploadedMediaId) {
      setError("Pembayaran Transfer Bank / E-Wallet wajib melampirkan foto bukti transfer.");
      return;
    }
    if (selectedMethod === "CASH" && note.trim().length < 3) {
      setError("Pembayaran tunai di gerai wajib menyertakan catatan penyerahan (minimal 3 karakter).");
      return;
    }

    setSubmitting(true);
    try {
      const res = await markTransactionPaidAction({
        transactionId,
        payoutMethod: selectedMethod,
        proofMediaId: uploadedMediaId,
        payoutNote: note.trim() || null,
      });
      if (!res.ok) {
        setError(res.error || "Gagal mengirim bukti pembayaran.");
        return;
      }
      setSuccessMsg("Bukti pembayaran berhasil dikirim. Menunggu verifikasi.");
      router.refresh();
    } catch {
      setError("Terjadi kesalahan saat mengirim bukti pembayaran.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAdminVerify() {
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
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
      setSubmitting(false);
    }
  }

  async function handleAdminReject(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (rejectReason.trim().length < 5) {
      setError("Alasan penolakan wajib diisi minimal 5 karakter.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await adminRejectPayoutProofAction({
        transactionId,
        reason: rejectReason.trim(),
      });
      if (!res.ok) {
        setError(res.error || "Gagal menolak bukti pembayaran.");
        return;
      }
      setShowRejectForm(false);
      setRejectReason("");
      setSuccessMsg("Bukti pembayaran ditolak. Pengelola diminta mengunggah ulang.");
      router.refresh();
    } catch {
      setError("Terjadi kesalahan saat menolak bukti pembayaran.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCapsterConfirm() {
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      const res = await confirmPayoutReceivedAction({ transactionId });
      if (!res.ok) {
        setError(res.error || "Gagal mengonfirmasi penerimaan dana.");
        return;
      }
      setSuccessMsg("Penerimaan dana berhasil dikonfirmasi.");
      router.refresh();
    } catch {
      setError("Terjadi kesalahan saat mengonfirmasi penerimaan dana.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCapsterDispute(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (disputeInput.trim().length < 10) {
      setError("Alasan sanggahan wajib diisi minimal 10 karakter.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await disputePayoutAction({
        transactionId,
        disputeReason: disputeInput.trim(),
      });
      if (!res.ok) {
        setError(res.error || "Gagal mengirim sanggahan.");
        return;
      }
      setShowDisputeForm(false);
      setDisputeInput("");
      setSuccessMsg("Sanggahan berhasil dikirim ke Pengelola dan Admin.");
      router.refresh();
    } catch {
      setError("Terjadi kesalahan saat mengirim sanggahan.");
    } finally {
      setSubmitting(false);
    }
  }

  const methodLabel =
    payoutMethod === "CASH"
      ? copy.payroll.methodCash
      : payoutMethod === "TRANSFER"
      ? copy.payroll.methodTransfer
      : "-";

  return (
    <section className="bg-white border border-[#E6DFD3] rounded-[12px] p-6 space-y-5 print:hidden">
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

      {/* 1. Status PENDING: Form Kirim Bukti Pembayaran (Owner / Admin) */}
      {transactionStatus === "PENDING" && (viewMode === "OWNER" || viewMode === "ADMIN") && (
        <div className="space-y-4">
          {disputeReason && (
            <div className="p-3.5 rounded-[8px] border border-[#C0392B] bg-[#FFF9F0] text-[#C0392B] space-y-1">
              <p className="text-xs font-extrabold uppercase tracking-wide">
                {copy.payroll.adminRejectionReasonLabel}
              </p>
              <p className="text-xs font-medium">{disputeReason}</p>
            </div>
          )}

          <div>
            <h2 className="text-base font-extrabold text-[#1B1B1B]">
              {copy.payroll.invoicePanelTitle}
            </h2>
            <p className="text-xs text-[#5C5C5C] mt-1">
              {copy.payroll.invoicePanelSubtitle}
            </p>
          </div>

          <form onSubmit={handleSubmitProof} className="space-y-4">
            <div className="space-y-2">
              <label className="block text-xs font-bold text-[#1B1B1B]">
                {copy.invoice.paymentMethodLabel}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setSelectedMethod("TRANSFER")}
                  className={`p-3 rounded-[10px] border text-xs font-bold text-left cursor-pointer ${
                    selectedMethod === "TRANSFER"
                      ? "border-[#F26B21] bg-[#FFF9F0] text-[#1B1B1B]"
                      : "border-[#E6DFD3] bg-white text-[#5C5C5C]"
                  }`}
                >
                  {copy.payroll.methodTransfer}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedMethod("CASH")}
                  className={`p-3 rounded-[10px] border text-xs font-bold text-left cursor-pointer ${
                    selectedMethod === "CASH"
                      ? "border-[#F26B21] bg-[#FFF9F0] text-[#1B1B1B]"
                      : "border-[#E6DFD3] bg-white text-[#5C5C5C]"
                  }`}
                >
                  {copy.payroll.methodCash}
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold text-[#1B1B1B]">
                {selectedMethod === "TRANSFER"
                  ? copy.payroll.uploadProofLabel
                  : copy.payroll.uploadProofOptionalLabel}
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="hidden"
              />
              <div className="flex items-center gap-3 flex-wrap">
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-[8px] border border-[#E6DFD3] bg-[#FFF9F0] hover:border-[#1B1B1B] text-xs font-bold text-[#1B1B1B] cursor-pointer disabled:opacity-50"
                >
                  <Upload className="w-4 h-4" />
                  <span>
                    {uploading
                      ? "Mengunggah..."
                      : "Pilih Foto Bukti (JPG/PNG/WEBP, Maks 5MB)"}
                  </span>
                </button>
                {uploadedMediaId && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F5C3A]">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{uploadedFilename || "Bukti terunggah"}</span>
                  </span>
                )}
              </div>
              {uploadedPreviewUrl && (
                <div className="mt-2 border border-[#E6DFD3] rounded-[8px] bg-[#FFF9F0] p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={uploadedPreviewUrl}
                    alt="Pratinjau bukti pembayaran"
                    className="max-h-48 w-auto mx-auto object-contain"
                  />
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#1B1B1B]">
                {selectedMethod === "CASH"
                  ? copy.payroll.cashNoteLabel
                  : "Catatan Pembayaran (Opsional)"}
              </label>
              <textarea
                rows={2}
                maxLength={300}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={
                  selectedMethod === "CASH"
                    ? copy.payroll.cashNotePlaceholder
                    : copy.payroll.transferNotePlaceholder
                }
                required={selectedMethod === "CASH"}
                className="w-full p-3 rounded-[8px] border border-[#E6DFD3] bg-white text-xs text-[#1B1B1B] focus:outline-none focus:border-[#F26B21]"
              />
            </div>

            <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#E6DFD3] flex-wrap">
              <p className="text-xs text-[#5C5C5C]">
                Total Tagihan:{" "}
                <strong className="text-[#1B1B1B]">{formatRupiah(amount)}</strong>
              </p>
              <button
                type="submit"
                disabled={submitting || uploading}
                className="px-5 py-2.5 rounded-[8px] bg-[#F26B21] hover:bg-[#d95b17] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {submitting ? copy.payroll.submittingBtn : copy.payroll.invoiceSubmitBtn}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 1b. Status PENDING untuk Capster */}
      {transactionStatus === "PENDING" && viewMode === "CAPSTER" && (
        <div className="p-4 rounded-[10px] border border-[#E6DFD3] bg-[#FFF9F0] space-y-1">
          <div className="flex items-center gap-2 text-xs font-bold text-[#1B1B1B]">
            <Clock className="w-4 h-4 text-[#F26B21]" />
            <span>Menunggu Pengelola Mengirim Bukti Pembayaran</span>
          </div>
          {disputeReason && (
            <p className="text-xs text-[#C0392B] font-semibold pt-1">
              {copy.payroll.adminRejectionReasonLabel}: {disputeReason}
            </p>
          )}
        </div>
      )}

      {/* 2. Status AWAITING_CONFIRMATION */}
      {transactionStatus === "AWAITING_CONFIRMATION" && (
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] border border-[#F26B21] bg-[#FFF9F0] text-[#F26B21] text-[11px] font-extrabold">
                <Clock className="w-3.5 h-3.5" />
                <span>{copy.payroll.invoiceAwaitingTitle}</span>
              </span>
              <p className="text-xs text-[#5C5C5C] mt-2">
                {copy.payroll.invoiceAwaitingSubtitle}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-[10px] border border-[#E6DFD3] bg-[#FFF9F0] text-xs">
            <div>
              <span className="text-[#5C5C5C] block">Metode Pembayaran</span>
              <strong className="text-[#1B1B1B]">{methodLabel}</strong>
            </div>
            <div>
              <span className="text-[#5C5C5C] block">Waktu Kirim Bukti</span>
              <strong className="text-[#1B1B1B]">
                {markedPaidAt ? formatDateTimeWib(markedPaidAt) : "-"}
              </strong>
            </div>
            {payoutNote && (
              <div className="sm:col-span-2">
                <span className="text-[#5C5C5C] block">Catatan Pembayaran</span>
                <strong className="text-[#1B1B1B]">{payoutNote}</strong>
              </div>
            )}
          </div>

          {disputeReason && (
            <div className="p-3.5 rounded-[8px] border border-[#C0392B] bg-[#FFF9F0] text-[#C0392B] space-y-1">
              <p className="text-xs font-extrabold uppercase tracking-wide">
                {copy.payroll.statusDisputed}
              </p>
              <p className="text-xs font-medium">{disputeReason}</p>
            </div>
          )}

          {proofMediaId && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#1B1B1B]">
                  Bukti Pembayaran Terlampir
                </span>
                <button
                  type="button"
                  onClick={() => setPreviewModalUrl(`/api/media/${proofMediaId}`)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] border border-[#E6DFD3] bg-[#FFF9F0] hover:border-[#1B1B1B] text-xs font-bold text-[#1B1B1B] cursor-pointer"
                >
                  <FileImage className="w-3.5 h-3.5" />
                  <span>{copy.payroll.viewProofBtn}</span>
                </button>
              </div>
              <div className="border border-[#E6DFD3] rounded-[8px] bg-[#FFF9F0] p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/media/${proofMediaId}`}
                  alt="Bukti Transfer Pembayaran"
                  className="max-h-56 w-auto mx-auto object-contain"
                />
              </div>
            </div>
          )}

          {/* Panel Verifikasi Khusus ADMIN */}
          {viewMode === "ADMIN" && (
            <div className="pt-3 border-t border-[#E6DFD3] space-y-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleAdminVerify}
                  className="px-4 py-2.5 rounded-[8px] bg-[#0F5C3A] hover:bg-[#0c492e] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {submitting
                    ? copy.payroll.adminVerifyingBtn
                    : copy.payroll.adminVerifyBtn}
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setShowRejectForm((prev) => !prev)}
                  className="px-4 py-2.5 rounded-[8px] border border-[#C0392B] bg-white text-[#C0392B] hover:bg-[#FFF9F0] text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {copy.payroll.adminRejectBtn}
                </button>
              </div>

              {showRejectForm && (
                <form
                  onSubmit={handleAdminReject}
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
                      onClick={() => setShowRejectForm(false)}
                      className="px-3.5 py-2 rounded-[8px] border border-[#E6DFD3] bg-white text-xs font-bold text-[#1B1B1B] cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-4 py-2 rounded-[8px] bg-[#C0392B] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      {submitting
                        ? copy.payroll.adminRejectingBtn
                        : copy.payroll.adminRejectSubmitBtn}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* Panel Konfirmasi Khusus CAPSTER */}
          {viewMode === "CAPSTER" && (
            <div className="pt-3 border-t border-[#E6DFD3] space-y-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleCapsterConfirm}
                  className="px-4 py-2.5 rounded-[8px] bg-[#0F5C3A] hover:bg-[#0c492e] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {submitting
                    ? copy.payroll.submittingBtn
                    : copy.payroll.capsterConfirmBtn}
                </button>
                {!disputeReason && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => setShowDisputeForm((prev) => !prev)}
                    className="px-4 py-2.5 rounded-[8px] border border-[#C0392B] bg-white text-[#C0392B] hover:bg-[#FFF9F0] text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {copy.payroll.capsterDisputeBtn}
                  </button>
                )}
              </div>

              {showDisputeForm && (
                <form
                  onSubmit={handleCapsterDispute}
                  className="p-4 rounded-[10px] border border-[#C0392B] bg-[#FFF9F0] space-y-3"
                >
                  <label className="block text-xs font-bold text-[#C0392B]">
                    {copy.payroll.disputeModalHelper}
                  </label>
                  <textarea
                    rows={2}
                    maxLength={500}
                    required
                    value={disputeInput}
                    onChange={(e) => setDisputeInput(e.target.value)}
                    placeholder="Jelaskan kendala dana belum masuk (minimal 10 karakter)..."
                    className="w-full p-3 rounded-[8px] border border-[#E6DFD3] bg-white text-xs text-[#1B1B1B] focus:outline-none focus:border-[#C0392B]"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowDisputeForm(false)}
                      className="px-3.5 py-2 rounded-[8px] border border-[#E6DFD3] bg-white text-xs font-bold text-[#1B1B1B] cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-4 py-2 rounded-[8px] bg-[#C0392B] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      {submitting
                        ? copy.payroll.submittingBtn
                        : copy.payroll.disputeSubmitBtn}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      )}

      {/* 3. Status COMPLETED */}
      {transactionStatus === "COMPLETED" && (
        <div className="p-4 rounded-[10px] border border-[#0F5C3A] bg-[#FFF9F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-extrabold text-[#0F5C3A]">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{copy.payroll.invoiceCompletedTitle}</span>
            </div>
            <p className="text-xs text-[#5C5C5C]">
              {copy.payroll.invoiceCompletedSubtitle}
              {paidAt ? ` (${formatDateTimeWib(paidAt)})` : ""}
              {confirmedByCapsterAt
                ? ` • ${copy.directSlip.statusConfirmedCapster}`
                : payoutNote?.includes("Diverifikasi Admin")
                ? ` • ${copy.directSlip.statusVerifiedAdmin}`
                : ""}
            </p>
          </div>
          {proofMediaId && (
            <button
              type="button"
              onClick={() => setPreviewModalUrl(`/api/media/${proofMediaId}`)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] border border-[#E6DFD3] bg-white hover:border-[#1B1B1B] text-xs font-bold text-[#1B1B1B] cursor-pointer shrink-0"
            >
              <FileImage className="w-3.5 h-3.5" />
              <span>{copy.payroll.viewProofBtn}</span>
            </button>
          )}
        </div>
      )}

      {/* Flat Modal Preview Bukti Transfer */}
      {previewModalUrl && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E6DFD3] rounded-[12px] max-w-lg w-full p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E6DFD3] pb-3">
              <h3 className="text-sm font-bold text-[#1B1B1B]">
                {copy.payroll.viewProofBtn}
              </h3>
              <button
                type="button"
                onClick={() => setPreviewModalUrl(null)}
                className="p-1 rounded-[6px] border border-[#E6DFD3] text-[#5C5C5C] hover:text-[#1B1B1B] cursor-pointer"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-[#FFF9F0] border border-[#E6DFD3] rounded-[8px] p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewModalUrl}
                alt="Bukti Transfer Pembayaran"
                className="max-h-[70vh] w-auto mx-auto object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

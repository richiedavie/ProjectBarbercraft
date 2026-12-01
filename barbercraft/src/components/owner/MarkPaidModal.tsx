"use client";

import * as React from "react";
import { X, Upload, CheckCircle2, AlertCircle } from "lucide-react";
import { copy } from "@/lib/copy";
import { formatRupiah } from "@/lib/format";
import { markTransactionPaidAction } from "@/app/(owner)/owner/pembayaran/actions";

interface MarkPaidModalProps {
  isOpen: boolean;
  onClose: () => void;
  transactionId: string;
  capsterName: string;
  shiftTitle: string;
  amount: number;
  onSuccess?: () => void;
}

const MAX_PROOF_BYTES = 5 * 1024 * 1024;

export function MarkPaidModal({
  isOpen,
  onClose,
  transactionId,
  capsterName,
  shiftTitle,
  amount,
  onSuccess,
}: MarkPaidModalProps) {
  const [payoutMethod, setPayoutMethod] = React.useState<"TRANSFER" | "CASH">("TRANSFER");
  const [payoutNote, setPayoutNote] = React.useState("");
  const [proofMediaId, setProofMediaId] = React.useState<string | null>(null);
  const [proofUrl, setProofUrl] = React.useState<string | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setError(null);
    if (file.size > MAX_PROOF_BYTES) {
      setError("Ukuran file bukti transfer maksimal 5 MB.");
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
        setError(json.error || "Gagal mengunggah bukti transfer.");
        return;
      }

      setProofMediaId(json.media.id);
      setProofUrl(json.media.url);
    } catch {
      setError("Terjadi kesalahan jaringan saat mengunggah bukti transfer.");
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (payoutMethod === "TRANSFER" && !proofMediaId) {
      setError("Pembayaran Transfer wajib melampirkan foto bukti transfer.");
      return;
    }
    if (payoutMethod === "CASH" && payoutNote.trim().length < 3) {
      setError("Pembayaran Tunai wajib mengisi catatan penyerahan minimal 3 karakter.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await markTransactionPaidAction({
        transactionId,
        payoutMethod,
        proofMediaId,
        payoutNote: payoutNote.trim() || null,
      });
      if (!res.ok) {
        setError(res.error || "Gagal menandai pembayaran.");
        return;
      }
      onSuccess?.();
      onClose();
    } catch {
      setError("Terjadi kesalahan saat menyimpan konfirmasi pembayaran.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-white border border-[#E6DFD3] rounded-[12px] w-full max-w-lg p-6 space-y-5">
        <div className="flex items-start justify-between gap-3 border-b border-[#E6DFD3] pb-4">
          <div>
            <h2 className="text-lg font-bold text-[#1B1B1B]">{copy.payroll.modalTitle}</h2>
            <p className="text-xs text-[#5C5C5C] mt-1">{copy.payroll.modalSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-[8px] border border-[#E6DFD3] text-[#5C5C5C] hover:text-[#1B1B1B] cursor-pointer"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3.5 rounded-[10px] border border-[#E6DFD3] bg-[#FFF9F0] flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold text-[#1B1B1B]">{capsterName}</p>
            <p className="text-[11px] text-[#5C5C5C]">{shiftTitle}</p>
          </div>
          <p className="text-base font-extrabold text-[#F26B21]">{formatRupiah(amount)}</p>
        </div>

        {error && (
          <div className="p-3 rounded-[8px] border border-[#C0392B] bg-[#FFF9F0] text-[#C0392B] text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <label className="block text-xs font-bold text-[#1B1B1B]">Metode Pembayaran</label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setPayoutMethod("TRANSFER")}
                className={`p-3 rounded-[10px] border text-xs font-bold text-left cursor-pointer transition-colors ${
                  payoutMethod === "TRANSFER"
                    ? "border-[#F26B21] bg-[#FFF9F0] text-[#1B1B1B]"
                    : "border-[#E6DFD3] bg-white text-[#5C5C5C]"
                }`}
              >
                {copy.payroll.methodTransfer}
              </button>
              <button
                type="button"
                onClick={() => setPayoutMethod("CASH")}
                className={`p-3 rounded-[10px] border text-xs font-bold text-left cursor-pointer transition-colors ${
                  payoutMethod === "CASH"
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
              {payoutMethod === "TRANSFER"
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
                <span>{uploading ? "Mengunggah..." : "Pilih Foto Bukti (JPG/PNG/WebP)"}</span>
              </button>
              {proofMediaId && (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0F5C3A]">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Bukti terunggah</span>
                </span>
              )}
            </div>
            {proofUrl && (
              <div className="mt-2 border border-[#E6DFD3] rounded-[8px] overflow-hidden bg-[#FFF9F0] p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={proofUrl}
                  alt="Pratinjau bukti transfer"
                  className="max-h-40 w-auto mx-auto object-contain"
                />
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-[#1B1B1B]">
              {payoutMethod === "CASH"
                ? copy.payroll.cashNoteLabel
                : "Catatan Pembayaran (Opsional)"}
            </label>
            <textarea
              rows={2}
              maxLength={300}
              value={payoutNote}
              onChange={(e) => setPayoutNote(e.target.value)}
              placeholder={
                payoutMethod === "CASH"
                  ? copy.payroll.cashNotePlaceholder
                  : copy.payroll.transferNotePlaceholder
              }
              required={payoutMethod === "CASH"}
              className="w-full p-3 rounded-[8px] border border-[#E6DFD3] bg-white text-xs text-[#1B1B1B] focus:outline-none focus:border-[#F26B21]"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-[#E6DFD3]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-[8px] border border-[#E6DFD3] bg-white text-xs font-bold text-[#1B1B1B] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting || uploading}
              className="px-5 py-2.5 rounded-[8px] bg-[#0F5C3A] hover:bg-[#0c492e] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {submitting ? copy.payroll.submittingBtn : copy.payroll.submitPaidBtn}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

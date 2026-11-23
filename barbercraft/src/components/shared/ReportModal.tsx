"use client";

import React, { useState } from "react";
import { submitReportAction } from "@/app/actions/reports";
import { copy } from "@/lib/copy";
import type { ReportType } from "@prisma/client";

interface ReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  type: ReportType;
  bookingId?: string;
  transactionId?: string;
  reviewId?: string;
  helperText?: string;
}

export function ReportModal({
  isOpen,
  onClose,
  title,
  type,
  bookingId,
  transactionId,
  reviewId,
  helperText,
}: ReportModalProps) {
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (message.trim().length < 10 || message.trim().length > 500) {
      setErrorMsg("Pesan laporan harus terdiri dari 10 hingga 500 karakter.");
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const res = await submitReportAction({
      type,
      message,
      bookingId,
      transactionId,
      reviewId,
    });

    if (res.ok) {
      setSuccessMsg(copy.reports.successMsg);
      setTimeout(() => {
        onClose();
        window.location.reload();
      }, 1500);
    } else {
      setErrorMsg(res.error || "Gagal mengirimkan laporan.");
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
      <div className="bg-white border border-neutral-200 rounded-lg max-w-md w-full p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-neutral-900">{title}</h3>
          <button
            onClick={onClose}
            className="text-neutral-400 hover:text-neutral-600 text-sm font-semibold"
          >
            ✕
          </button>
        </div>

        {helperText && (
          <p className="text-xs text-neutral-600 bg-neutral-50 p-2.5 rounded border border-neutral-200">
            {helperText}
          </p>
        )}

        {successMsg ? (
          <div className="text-xs text-emerald-700 bg-emerald-50 p-3 rounded border border-emerald-200">
            {successMsg}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-neutral-700 mb-1">
                Keterangan / Alasan (10 - 500 karakter):
              </label>
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={4}
                className="w-full text-sm border border-neutral-300 rounded p-2.5 focus:outline-none focus:border-neutral-900"
                placeholder="Jelaskan secara rinci situasi yang Anda alami..."
                required
              />
            </div>

            {errorMsg && (
              <div className="text-xs text-red-600 bg-red-50 p-2 rounded">
                {errorMsg}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="px-4 py-2 text-xs font-medium border border-neutral-300 text-neutral-700 rounded hover:bg-neutral-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-4 py-2 text-xs font-medium bg-[#1B1B1B] text-white rounded hover:bg-neutral-800 disabled:opacity-50"
              >
                {isSubmitting ? "Mengirim..." : "Kirim Laporan"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}


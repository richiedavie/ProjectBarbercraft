"use client";

import * as React from "react";
import { AlertCircle } from "lucide-react";
import { copy } from "@/lib/copy";

interface CancelReasonModalProps {
  isOpen: boolean;
  title?: string;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  confirmLabel?: string;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void> | void;
  isPending?: boolean;
}

export function CancelReasonModal({
  isOpen,
  title = copy.cancelModal.title,
  reasonLabel = copy.cancelModal.reasonLabel,
  reasonPlaceholder = copy.cancelModal.reasonPlaceholder,
  confirmLabel = copy.cancelModal.confirmBtn,
  onClose,
  onConfirm,
  isPending = false,
}: CancelReasonModalProps) {
  if (!isOpen) return null;

  return (
    <CancelReasonModalContent
      title={title}
      reasonLabel={reasonLabel}
      reasonPlaceholder={reasonPlaceholder}
      confirmLabel={confirmLabel}
      onClose={onClose}
      onConfirm={onConfirm}
      isPending={isPending}
    />
  );
}

function CancelReasonModalContent({
  title,
  reasonLabel,
  reasonPlaceholder,
  confirmLabel,
  onClose,
  onConfirm,
  isPending,
}: {
  title: string;
  reasonLabel: string;
  reasonPlaceholder: string;
  confirmLabel: string;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void> | void;
  isPending: boolean;
}) {
  const [reason, setReason] = React.useState("");
  const [validationError, setValidationError] = React.useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = reason.trim();
    if (trimmed.length < 5 || trimmed.length > 200) {
      setValidationError("Alasan harus antara 5 hingga 200 karakter.");
      return;
    }
    setValidationError(null);
    onConfirm(trimmed);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
      <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-6 w-full max-w-md shadow-none animate-in fade-in duration-150">
        <h2 className="text-lg font-bold text-[#1B1B1B]">{title}</h2>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="cancel-reason"
              className="block text-xs font-semibold text-[#5C5C5C] mb-1.5"
            >
              {reasonLabel}
            </label>
            <textarea
              id="cancel-reason"
              rows={3}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (validationError) setValidationError(null);
              }}
              placeholder={reasonPlaceholder}
              className="w-full text-sm p-3 rounded-[8px] border border-[#E6DFD3] focus:border-[#F26B21] focus:outline-none resize-none"
              disabled={isPending}
              maxLength={200}
            />
            <div className="flex justify-between items-center text-[11px] text-[#5C5C5C] mt-1">
              <span>Minimal 5 karakter</span>
              <span>{reason.length}/200</span>
            </div>
          </div>

          {validationError && (
            <div className="p-2.5 rounded-[6px] bg-[#C0392B]/10 border border-[#C0392B]/20 text-[#C0392B] text-xs flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{validationError}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E6DFD3]">
            <button
              type="button"
              onClick={onClose}
              disabled={isPending}
              className="px-4 py-2 text-xs font-bold text-[#5C5C5C] hover:text-[#1B1B1B] border border-[#E6DFD3] rounded-[8px] transition-colors cursor-pointer disabled:opacity-50"
            >
              {copy.cancelModal.cancelBtn}
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="px-4 py-2 text-xs font-bold text-white bg-[#C0392B] hover:bg-[#A93226] rounded-[8px] transition-colors cursor-pointer disabled:opacity-50"
            >
              {isPending ? "Memproses..." : confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}


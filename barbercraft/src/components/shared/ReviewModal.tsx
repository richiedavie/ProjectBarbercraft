"use client";

import React, { useState, useTransition } from "react";
import { StarRatingInput } from "./StarRating";
import { copy } from "@/lib/copy";

interface ReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  bookingId: string;
  role: "OWNER" | "CAPSTER";
  onSubmitReview: (params: { bookingId: string; rating: number; comment?: string }) => Promise<{ success: boolean; error?: string }>;
}

export function ReviewModal({
  isOpen,
  onClose,
  bookingId,
  role,
  onSubmitReview,
}: ReviewModalProps) {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const trimmedComment = comment.trim();
    if (trimmedComment.length > 0 && (trimmedComment.length < 5 || trimmedComment.length > 500)) {
      setErrorMessage("Komentar harus berisi antara 5 hingga 500 karakter jika diisi.");
      return;
    }

    startTransition(async () => {
      const res = await onSubmitReview({
        bookingId,
        rating,
        comment: trimmedComment || undefined,
      });

      if (!res.success) {
        setErrorMessage(res.error || "Gagal mengirim ulasan.");
      } else {
        onClose();
      }
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-md bg-white rounded-xl border border-neutral-200 p-6">
        <h3 className="text-base font-semibold text-[#1B1B1B] mb-1">
          {copy.reviews.reviewTitle}
        </h3>
        <p className="text-xs text-neutral-500 mb-4">
          {role === "OWNER"
            ? "Beri ulasan dan penilaian atas hasil kerja capster untuk shift ini."
            : "Beri ulasan dan penilaian atas pengalaman shift Anda di barbershop ini."}
        </p>

        {errorMessage && (
          <div className="mb-4 p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-600">
            {errorMessage}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1.5">
              {copy.reviews.ratingLabel}
            </label>
            <StarRatingInput value={rating} onChange={setRating} />
          </div>

          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1">
              {copy.reviews.commentLabel}
            </label>
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={copy.reviews.commentPlaceholder}
              rows={3}
              maxLength={500}
              className="w-full rounded-lg border border-neutral-300 p-2.5 text-xs text-[#1B1B1B] focus:border-neutral-900 focus:outline-none"
            />
            <div className="text-right text-[10px] text-neutral-400 mt-0.5">
              {comment.trim().length}/500 karakter
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-neutral-100">
            <button
              type="button"
              disabled={isPending}
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg border border-neutral-300 text-xs font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-50"
            >
              {copy.reviews.cancelBtn}
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="px-4 py-1.5 rounded-lg bg-[#1B1B1B] text-xs font-medium text-white hover:bg-neutral-800 disabled:opacity-50"
            >
              {isPending ? "Mengirim..." : copy.reviews.submitBtn}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}


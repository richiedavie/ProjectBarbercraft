"use client";

import React, { useState } from "react";
import { toggleProfileVisibilityAction } from "@/app/actions/profile";
import { copy } from "@/lib/copy";

interface VisibilityToggleCardProps {
  initialVisible: boolean;
}

export function VisibilityToggleCard({ initialVisible }: VisibilityToggleCardProps) {
  const [isVisible, setIsVisible] = useState(initialVisible);
  const [isPending, setIsPending] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleToggle = async () => {
    const nextValue = !isVisible;
    setIsPending(true);
    setFeedback(null);

    const res = await toggleProfileVisibilityAction(nextValue);
    setIsPending(false);

    if (res.ok) {
      setIsVisible(res.data.isProfileVisible);
      setFeedback(
        res.data.isProfileVisible
          ? "Profil Anda sekarang tampil di direktori capster."
          : "Profil Anda disembunyikan dari direktori capster."
      );
    } else {
      setFeedback(res.error || "Gagal memperbarui visibilitas profil.");
    }
  };

  return (
    <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5 sm:p-6 space-y-3">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-bold text-[#1B1B1B]">
            {copy.capsterProfile.visibilityTitle}
          </h2>
          <p className="text-xs text-[#5C5C5C] mt-1">
            {copy.capsterProfile.visibilityHint}
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={isVisible}
          aria-label={copy.capsterProfile.visibilityToggleLabel}
          disabled={isPending}
          onClick={handleToggle}
          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer disabled:opacity-50 ${
            isVisible
              ? "bg-[#1B1B1B] border-[#1B1B1B]"
              : "bg-[#E6DFD3] border-[#E6DFD3]"
          }`}
        >
          <span
            className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
              isVisible ? "translate-x-6" : "translate-x-1"
            }`}
          />
        </button>
      </div>

      <div className="text-xs font-semibold text-[#1B1B1B]">
        {copy.capsterProfile.visibilityToggleLabel}:{" "}
        <span className={isVisible ? "text-[#0F5C3A]" : "text-[#5C5C5C]"}>
          {isVisible ? "Aktif" : "Tersembunyi"}
        </span>
      </div>

      {feedback && (
        <p className="text-xs text-[#5C5C5C]">{feedback}</p>
      )}
    </div>
  );
}


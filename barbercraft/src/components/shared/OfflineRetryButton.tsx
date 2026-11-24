"use client";

import { copy } from "@/lib/copy";

export function OfflineRetryButton() {
  return (
    <button
      type="button"
      onClick={() => window.location.reload()}
      className="px-5 py-2.5 rounded-[10px] bg-[#F26B21] text-white text-sm font-bold hover:opacity-90 cursor-pointer"
    >
      {copy.pwa.retryBtn}
    </button>
  );
}


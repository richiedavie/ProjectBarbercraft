"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Bookmark } from "lucide-react";
import { toggleFavoriteCapsterAction } from "@/app/(owner)/owner/capster/actions";
import { copy } from "@/lib/copy";
import { cn } from "@/lib/utils";

interface FavoriteCapsterButtonProps {
  capsterProfileId: string;
  initialIsFavorite: boolean;
  compact?: boolean;
  className?: string;
}

export function FavoriteCapsterButton({
  capsterProfileId,
  initialIsFavorite,
  compact = false,
  className,
}: FavoriteCapsterButtonProps) {
  const router = useRouter();
  const [override, setOverride] = React.useState<{ base: boolean; value: boolean } | null>(null);
  const [isPending, setIsPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const isFavorite =
    override && override.base === initialIsFavorite ? override.value : initialIsFavorite;

  const handleToggle = async () => {
    if (isPending) return;
    setError(null);
    setIsPending(true);

    const res = await toggleFavoriteCapsterAction(capsterProfileId);
    setIsPending(false);

    if (!res.ok) {
      setError(res.error || "Gagal memperbarui status langganan.");
      return;
    }

    setOverride({ base: initialIsFavorite, value: res.data.isFavorite });
    router.refresh();
  };

  return (
    <div className={cn("inline-flex flex-col items-start gap-1", className)}>
      <button
        type="button"
        onClick={handleToggle}
        disabled={isPending}
        aria-pressed={isFavorite}
        className={cn(
          "inline-flex items-center justify-center gap-1.5 rounded-[8px] border text-xs font-bold transition-colors cursor-pointer disabled:opacity-60",
          compact ? "px-3 py-1.5" : "px-4 py-2",
          isFavorite
            ? "border-[#F26B21] bg-[#FFF9F0] text-[#F26B21]"
            : "border-[#E6DFD3] bg-white text-[#1B1B1B] hover:border-[#F26B21]"
        )}
      >
        <Bookmark
          className={cn("w-3.5 h-3.5 shrink-0", isFavorite && "fill-[#F26B21] text-[#F26B21]")}
        />
        <span>
          {isPending
            ? copy.favorites.savingBtn
            : isFavorite
            ? copy.favorites.savedBtn
            : copy.favorites.saveBtn}
        </span>
      </button>
      {error && <span className="text-[11px] font-medium text-[#C0392B]">{error}</span>}
    </div>
  );
}


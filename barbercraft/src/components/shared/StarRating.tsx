import React from "react";
import { Star } from "lucide-react";
import { copy } from "@/lib/copy";

interface StarRatingDisplayProps {
  rating: number | null;
  totalReviews?: number;
  className?: string;
  starSize?: number;
}

export function StarRatingDisplay({
  rating,
  totalReviews,
  className = "",
  starSize = 14,
}: StarRatingDisplayProps) {
  if (rating === null || rating === undefined || totalReviews === 0) {
    return (
      <span className={`text-xs text-neutral-500 font-medium ${className}`}>
        {copy.reviews.noReviews}
      </span>
    );
  }

  return (
    <div className={`inline-flex items-center gap-1.5 text-xs font-medium text-[#1B1B1B] ${className}`}>
      <div className="flex items-center">
        {[1, 2, 3, 4, 5].map((star) => (
          <Star
            key={star}
            size={starSize}
            className={
              star <= Math.round(rating)
                ? "fill-[#1B1B1B] text-[#1B1B1B]"
                : "text-neutral-300"
            }
          />
        ))}
      </div>
      <span className="font-semibold">{rating.toFixed(1)}</span>
      {totalReviews !== undefined && (
        <span className="text-neutral-500">({totalReviews})</span>
      )}
    </div>
  );
}

interface StarRatingInputProps {
  value: number;
  onChange: (value: number) => void;
  starSize?: number;
}

export function StarRatingInput({
  value,
  onChange,
  starSize = 24,
}: StarRatingInputProps) {
  return (
    <div className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          onClick={() => onChange(star)}
          className="p-1 hover:opacity-80 transition-opacity focus:outline-none"
        >
          <Star
            size={starSize}
            className={
              star <= value
                ? "fill-[#1B1B1B] text-[#1B1B1B]"
                : "text-neutral-300 hover:text-neutral-400"
            }
          />
        </button>
      ))}
    </div>
  );
}


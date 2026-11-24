"use client";

import React, { useState } from "react";
import { StarRatingDisplay } from "@/components/shared/StarRating";
import { ReportStatusBadge } from "@/components/shared/ReportStatusBadge";
import { ReportModal } from "@/components/shared/ReportModal";
import { formatDateId } from "@/lib/format";
import { copy } from "@/lib/copy";
import type { ReceivedReviewItem } from "@/lib/queries/reviews";

interface ReceivedReviewsSectionProps {
  title: string;
  reviews: ReceivedReviewItem[];
}

export function ReceivedReviewsSection({ title, reviews }: ReceivedReviewsSectionProps) {
  const [selectedReviewId, setSelectedReviewId] = useState<string | null>(null);

  return (
    <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-6 space-y-4">
      <h2 className="text-base font-bold text-[#1B1B1B] border-b border-[#E6DFD3] pb-2">
        {title}
      </h2>

      {reviews.length === 0 ? (
        <p className="text-sm text-[#5C5C5C]">{copy.reviewsAboutMe.empty}</p>
      ) : (
        <div className="divide-y divide-[#E6DFD3]">
          {reviews.map((review) => (
            <div key={review.id} className="py-4 first:pt-0 last:pb-0 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <StarRatingDisplay rating={review.rating} />
                  <span className="text-xs font-bold text-[#1B1B1B]">
                    {review.authorLabel}
                  </span>
                  <span className="text-xs text-[#5C5C5C]">
                    • {review.shiftTitle}
                  </span>
                </div>
                <span className="text-xs text-[#5C5C5C]">
                  {formatDateId(review.createdAt)}
                </span>
              </div>

              <p className="text-sm text-[#1B1B1B] leading-relaxed">
                {review.comment || copy.reviewsAboutMe.noComment}
              </p>

              <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                <ReportStatusBadge status={review.latestReportStatus} />
                {review.latestReportStatus !== "OPEN" && (
                  <button
                    type="button"
                    onClick={() => setSelectedReviewId(review.id)}
                    className="text-xs font-semibold text-[#C0392B] hover:underline ml-auto"
                  >
                    {copy.reports.reportReviewBtn}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <ReportModal
        isOpen={Boolean(selectedReviewId)}
        onClose={() => setSelectedReviewId(null)}
        title={copy.reports.reviewAbuseTitle}
        type="REVIEW_ABUSE"
        reviewId={selectedReviewId ?? undefined}
        helperText={copy.reports.reviewAbuseHelper}
      />
    </div>
  );
}


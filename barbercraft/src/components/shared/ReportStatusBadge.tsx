import React from "react";
import { copy } from "@/lib/copy";

interface ReportStatusBadgeProps {
  status: "OPEN" | "RESOLVED" | "REJECTED" | null | undefined;
}

export function ReportStatusBadge({ status }: ReportStatusBadgeProps) {
  if (!status) return null;

  if (status === "OPEN") {
    return (
      <span className="inline-flex items-center text-[11px] font-semibold px-2 py-0.5 rounded-[6px] bg-[#FDE8D8] text-[#D85812] border border-[#F26B21]/30">
        {copy.reports.statusOpen}
      </span>
    );
  }

  if (status === "RESOLVED") {
    return (
      <span className="inline-flex items-center text-[11px] font-semibold px-2 py-0.5 rounded-[6px] bg-[#0F5C3A]/10 text-[#0F5C3A] border border-[#0F5C3A]/20">
        {copy.reports.statusResolved}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center text-[11px] font-semibold px-2 py-0.5 rounded-[6px] bg-neutral-100 text-[#5C5C5C] border border-[#E6DFD3]">
      {copy.reports.statusRejected}
    </span>
  );
}


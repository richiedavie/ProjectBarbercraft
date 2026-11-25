import * as React from "react";
import { ShieldCheck, Award } from "lucide-react";
import type { CapsterTier, KycStatus } from "@prisma/client";
import { copy } from "@/lib/copy";

export function KycVerifiedBadge({
  kycStatus,
  compact = false,
}: {
  kycStatus?: KycStatus | string | null;
  compact?: boolean;
}) {
  if (kycStatus !== "VERIFIED") return null;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-[6px] border border-[#0F5C3A] bg-[#FFF9F0] text-[#0F5C3A] font-bold shrink-0 ${
        compact ? "px-2 py-0.5 text-[10px]" : "px-2.5 py-0.5 text-[11px]"
      }`}
    >
      <ShieldCheck className={compact ? "w-3 h-3" : "w-3.5 h-3.5"} />
      <span>{copy.kyc.verifiedBadge}</span>
    </span>
  );
}

export function CapsterTierBadge({
  tier,
  compact = false,
}: {
  tier?: CapsterTier | string | null;
  compact?: boolean;
}) {
  const resolved = (tier ?? "MITRA_BARU") as CapsterTier;
  const label = copy.tiers[resolved] ?? copy.tiers.MITRA_BARU;

  let styleClass = "border-[#E6DFD3] bg-[#FFF9F0] text-[#5C5C5C]";
  if (resolved === "MASTER_BARBER") {
    styleClass = "border-[#F26B21] bg-[#F26B21] text-white";
  } else if (resolved === "CAPSTER_TERPERCAYA") {
    styleClass = "border-[#0F5C3A] bg-[#0F5C3A] text-white";
  } else if (resolved === "MITRA_AKTIF") {
    styleClass = "border-[#1B1B1B] bg-white text-[#1B1B1B]";
  }

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-[6px] border font-bold shrink-0 ${styleClass} ${
        compact ? "px-2 py-0.5 text-[10px]" : "px-2.5 py-0.5 text-[11px]"
      }`}
    >
      <Award className={compact ? "w-3 h-3" : "w-3.5 h-3.5"} />
      <span>{label}</span>
    </span>
  );
}


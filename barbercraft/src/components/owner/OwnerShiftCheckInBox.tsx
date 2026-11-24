"use client";

import * as React from "react";
import { Check, Copy, Eye, EyeOff } from "lucide-react";
import { formatTimeFromDate } from "@/lib/format";
import { copy } from "@/lib/copy";

interface AcceptedCheckInInfo {
  id: string;
  capsterName: string;
  checkedInAt: Date | string | null;
  checkInMethod: "GEO" | "PIN" | "ADMIN_OVERRIDE" | null;
}

interface OwnerShiftCheckInBoxProps {
  checkInPin: string;
  acceptedBookings: AcceptedCheckInInfo[];
}

export function OwnerShiftCheckInBox({
  checkInPin,
  acceptedBookings,
}: OwnerShiftCheckInBoxProps) {
  const [revealed, setRevealed] = React.useState(false);
  const [copied, setCopied] = React.useState(false);

  if (acceptedBookings.length === 0) {
    return null;
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(checkInPin);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setRevealed(true);
    }
  };

  const getMethodLabel = (method: AcceptedCheckInInfo["checkInMethod"]) => {
    if (method === "GEO") return copy.checkIn.methodGeo;
    if (method === "PIN") return copy.checkIn.methodPin;
    return copy.checkIn.methodAdminOverride;
  };

  return (
    <div className="mt-3.5 p-3.5 rounded-[10px] bg-[#FFF9F0] border border-[#E6DFD3] space-y-2.5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <span className="text-[11px] font-bold uppercase text-[#5C5C5C] block">
            {copy.checkIn.pinBoxLabel}
          </span>
          <span className="font-mono text-base font-bold tracking-widest text-[#1B1B1B]">
            {revealed ? checkInPin : "••••"}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setRevealed((v) => !v)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] border border-[#E6DFD3] bg-white text-[11px] font-bold text-[#1B1B1B] cursor-pointer"
          >
            {revealed ? (
              <>
                <EyeOff className="w-3.5 h-3.5" />
                <span>{copy.checkIn.hidePinBtn}</span>
              </>
            ) : (
              <>
                <Eye className="w-3.5 h-3.5" />
                <span>{copy.checkIn.showPinBtn}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] border border-[#E6DFD3] bg-white text-[11px] font-bold text-[#1B1B1B] cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#0F5C3A]" />
                <span className="text-[#0F5C3A]">{copy.checkIn.copiedPinMsg}</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>{copy.checkIn.copyPinBtn}</span>
              </>
            )}
          </button>
        </div>
      </div>

      <div className="pt-2 border-t border-[#E6DFD3] space-y-1.5">
        {acceptedBookings.map((b) => {
          const checkedDate = b.checkedInAt ? new Date(b.checkedInAt) : null;
          return (
            <div
              key={b.id}
              className="flex items-center justify-between gap-2 text-xs flex-wrap"
            >
              <span className="font-semibold text-[#1B1B1B] truncate">
                {b.capsterName}
              </span>
              {checkedDate ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] bg-white border border-[#0F5C3A] text-[#0F5C3A] text-[11px] font-bold">
                  {copy.checkIn.ownerCheckedInBadge(
                    formatTimeFromDate(checkedDate),
                    getMethodLabel(b.checkInMethod)
                  )}
                </span>
              ) : (
                <span className="inline-flex items-center px-2 py-0.5 rounded-[6px] bg-white border border-[#E6DFD3] text-[#5C5C5C] text-[11px] font-semibold">
                  {copy.checkIn.waitingCheckInBadge}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}


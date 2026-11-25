"use client";

import * as React from "react";
import { Check, Eye, EyeOff, X } from "lucide-react";
import { approveKycAction, rejectKycAction } from "@/app/(admin)/admin/actions";
import { copy } from "@/lib/copy";
import { formatDateTimeWib } from "@/lib/format";
import { CapsterTierBadge } from "@/components/shared/CapsterBadges";

export interface AdminKycItem {
  id: string;
  userId: string;
  kycMediaId: string | null;
  kycSubmittedAt: string | null;
  tier: string;
  completedShiftsCount: number;
  reliabilityScore: number;
  user: {
    id: string;
    name: string;
    email: string;
  };
}

export function AdminKycReviewClient({
  initialItems,
}: {
  initialItems: AdminKycItem[];
}) {
  const [items, setItems] = React.useState(initialItems);
  const [visibleImages, setVisibleImages] = React.useState<Record<string, boolean>>({});
  const [rejectReasons, setRejectReasons] = React.useState<Record<string, string>>({});
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  async function handleApprove(id: string) {
    setError(null);
    setBusyId(id);
    const res = await approveKycAction({ capsterProfileId: id });
    setBusyId(null);
    if (!res.ok) {
      setError(res.error || "Gagal menyetujui KYC.");
      return;
    }
    setItems((prev) => prev.filter((item) => item.id !== id));
  }

  async function handleReject(id: string) {
    const reason = (rejectReasons[id] ?? "").trim();
    if (reason.length < 5) {
      setError("Alasan penolakan KYC minimal 5 karakter.");
      return;
    }
    setError(null);
    setBusyId(id);
    const res = await rejectKycAction({ capsterProfileId: id, reason });
    setBusyId(null);
    if (!res.ok) {
      setError(res.error || "Gagal menolak KYC.");
      return;
    }
    setItems((prev) => prev.filter((item) => item.id !== id));
  }

  return (
    <div className="space-y-4">
      {error && (
        <div className="p-3 rounded-[8px] border border-[#C0392B] bg-white text-xs font-medium text-[#C0392B]">
          {error}
        </div>
      )}

      {items.length === 0 ? (
        <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-8 text-center text-sm text-[#5C5C5C]">
          {copy.kyc.adminEmpty}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {items.map((item) => {
            const isImgVisible = Boolean(visibleImages[item.id]);
            return (
              <div
                key={item.id}
                className="bg-white border border-[#E6DFD3] rounded-[12px] p-5 space-y-4 flex flex-col"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-[#1B1B1B]">{item.user.name}</h2>
                    <p className="text-xs text-[#5C5C5C]">{item.user.email}</p>
                    <p className="text-[11px] text-[#5C5C5C] mt-1">
                      Diajukan:{" "}
                      {item.kycSubmittedAt
                        ? formatDateTimeWib(item.kycSubmittedAt)
                        : "-"}
                    </p>
                  </div>
                  <CapsterTierBadge tier={item.tier} compact />
                </div>

                {item.kycMediaId && (
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() =>
                        setVisibleImages((prev) => ({
                          ...prev,
                          [item.id]: !prev[item.id],
                        }))
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] border border-[#E6DFD3] bg-[#FFF9F0] text-xs font-bold text-[#1B1B1B] cursor-pointer"
                    >
                      {isImgVisible ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5" />
                          <span>{copy.kyc.hideKtpBtn}</span>
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5" />
                          <span>{copy.kyc.viewKtpBtn}</span>
                        </>
                      )}
                    </button>

                    {isImgVisible && (
                      <div className="border border-[#E6DFD3] rounded-[10px] overflow-hidden bg-[#FFF9F0]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={`/api/media/${item.kycMediaId}`}
                          alt={`KTP ${item.user.name}`}
                          className="w-full max-h-64 object-contain"
                        />
                      </div>
                    )}
                  </div>
                )}

                <div className="space-y-2 pt-2 border-t border-[#E6DFD3] mt-auto">
                  <label className="block text-xs font-bold text-[#1B1B1B]">
                    {copy.kyc.rejectReasonLabel}
                  </label>
                  <input
                    type="text"
                    value={rejectReasons[item.id] ?? ""}
                    onChange={(e) =>
                      setRejectReasons((prev) => ({
                        ...prev,
                        [item.id]: e.target.value,
                      }))
                    }
                    placeholder={copy.kyc.rejectReasonPlaceholder}
                    className="w-full rounded-[8px] border border-[#E6DFD3] bg-[#FFF9F0] px-3 py-2 text-xs text-[#1B1B1B]"
                  />

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => handleReject(item.id)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[8px] border border-[#C0392B] bg-white text-[#C0392B] text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>{copy.kyc.rejectBtn}</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => handleApprove(item.id)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[8px] bg-[#0F5C3A] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{copy.kyc.approveBtn}</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}


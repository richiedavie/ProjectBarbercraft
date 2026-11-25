"use client";

import * as React from "react";
import { Lock, ShieldCheck, Upload, AlertCircle, Clock } from "lucide-react";
import type { CapsterTier, KycStatus } from "@prisma/client";
import { copy } from "@/lib/copy";
import { CapsterTierBadge, KycVerifiedBadge } from "@/components/shared/CapsterBadges";

interface KycVerificationCardProps {
  initialStatus: KycStatus;
  initialMediaId: string | null;
  initialRejectionReason: string | null;
  tier: CapsterTier;
}

const MAX_CLIENT_BYTES = 5 * 1024 * 1024;

export function KycVerificationCard({
  initialStatus,
  initialMediaId,
  initialRejectionReason,
  tier,
}: KycVerificationCardProps) {
  const [status, setStatus] = React.useState<KycStatus>(initialStatus);
  const [mediaId, setMediaId] = React.useState<string | null>(initialMediaId);
  const [rejectionReason, setRejectionReason] = React.useState<string | null>(
    initialRejectionReason
  );
  const [uploading, setUploading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [showPreview, setShowPreview] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const canUpload = status === "UNVERIFIED" || status === "REJECTED";

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setError(null);
    if (file.size > MAX_CLIENT_BYTES) {
      setError("Ukuran file melebihi batas maksimal 5 MB.");
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("kind", "KYC_ID");
      formData.append("file", file);

      const res = await fetch("/api/media/upload", {
        method: "POST",
        body: formData,
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Gagal mengunggah foto KTP.");
        return;
      }

      setStatus("PENDING");
      setMediaId(json.media.id);
      setRejectionReason(null);
    } catch {
      setError("Terjadi kesalahan jaringan saat mengunggah dokumen KTP.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[#1B1B1B]">{copy.kyc.sectionTitle}</h2>
          <p className="text-xs text-[#5C5C5C] mt-1">{copy.kyc.sectionHint}</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <CapsterTierBadge tier={tier} />
          <KycVerifiedBadge kycStatus={status} />
        </div>
      </div>

      {/* Status Box */}
      <div className="p-3.5 rounded-[8px] border border-[#E6DFD3] bg-[#FFF9F0] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold">
          {status === "VERIFIED" && (
            <>
              <ShieldCheck className="w-4 h-4 text-[#0F5C3A]" />
              <span className="text-[#0F5C3A]">{copy.kyc.statusVerified}</span>
            </>
          )}
          {status === "PENDING" && (
            <>
              <Clock className="w-4 h-4 text-[#F26B21]" />
              <span className="text-[#F26B21]">{copy.kyc.statusPending}</span>
            </>
          )}
          {status === "REJECTED" && (
            <>
              <AlertCircle className="w-4 h-4 text-[#C0392B]" />
              <span className="text-[#C0392B]">{copy.kyc.statusRejected}</span>
            </>
          )}
          {status === "UNVERIFIED" && (
            <>
              <Lock className="w-4 h-4 text-[#5C5C5C]" />
              <span className="text-[#5C5C5C]">{copy.kyc.statusUnverified}</span>
            </>
          )}
        </div>

        {mediaId && (
          <button
            type="button"
            onClick={() => setShowPreview((p) => !p)}
            className="text-xs font-bold text-[#1B1B1B] underline cursor-pointer self-start sm:self-auto"
          >
            {showPreview ? copy.kyc.hideKtpBtn : copy.kyc.viewKtpBtn}
          </button>
        )}
      </div>

      {status === "REJECTED" && rejectionReason && (
        <div className="p-3 rounded-[8px] border border-[#C0392B] bg-white text-xs text-[#C0392B]">
          <strong>{copy.kyc.rejectionReasonLabel}:</strong> {rejectionReason}
        </div>
      )}

      {status === "PENDING" && (
        <p className="text-xs text-[#5C5C5C]">{copy.kyc.lockedPendingHint}</p>
      )}
      {status === "VERIFIED" && (
        <p className="text-xs text-[#0F5C3A] font-medium">{copy.kyc.lockedVerifiedHint}</p>
      )}

      {showPreview && mediaId && (
        <div className="border border-[#E6DFD3] rounded-[10px] overflow-hidden bg-[#FFF9F0] max-w-sm">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/api/media/${mediaId}`}
            alt={copy.kyc.sectionTitle}
            className="w-full h-auto object-contain"
          />
        </div>
      )}

      {error && (
        <div className="p-3 rounded-[8px] border border-[#C0392B] bg-white text-xs font-medium text-[#C0392B]">
          {error}
        </div>
      )}

      {canUpload && (
        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileSelect}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-[8px] bg-[#F26B21] hover:bg-[#D85812] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{uploading ? copy.kyc.uploadingBtn : copy.kyc.uploadBtn}</span>
          </button>
        </div>
      )}
    </div>
  );
}


"use client";

import * as React from "react";
import { Wallet } from "lucide-react";
import { updateCapsterPayoutAccountAction } from "@/app/actions/profile";
import { copy } from "@/lib/copy";

interface PayoutAccountCardProps {
  initialChannel: "DANA" | "GOPAY" | null;
  initialAccountName: string | null;
  initialMaskedPhone: string | null;
}

export function PayoutAccountCard({
  initialChannel,
  initialAccountName,
  initialMaskedPhone,
}: PayoutAccountCardProps) {
  const [channel, setChannel] = React.useState<"DANA" | "GOPAY">(
    initialChannel ?? "DANA"
  );
  const [accountName, setAccountName] = React.useState(initialAccountName ?? "");
  const [phone, setPhone] = React.useState("");
  const [savedSummary, setSavedSummary] = React.useState<{
    channel: "DANA" | "GOPAY";
    accountName: string;
    maskedPhone: string;
  } | null>(
    initialChannel && initialAccountName && initialMaskedPhone
      ? {
          channel: initialChannel,
          accountName: initialAccountName,
          maskedPhone: initialMaskedPhone,
        }
      : null
  );
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(null);

    const res = await updateCapsterPayoutAccountAction({
      payoutChannel: channel,
      payoutAccountName: accountName.trim(),
      payoutPhone: phone.trim(),
    });
    setSaving(false);

    if (!res.ok) {
      setError(res.error || "Gagal menyimpan akun pencairan.");
      return;
    }

    if (res.data.payoutChannel && res.data.payoutAccountName) {
      setSavedSummary({
        channel: res.data.payoutChannel,
        accountName: res.data.payoutAccountName,
        maskedPhone: res.data.maskedPhone,
      });
    }
    setPhone("");
    setSuccess(copy.escrow.payoutSavedMsg);
  };

  return (
    <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5 sm:p-6 space-y-4">
      <div className="flex items-start gap-2.5">
        <Wallet className="w-4 h-4 text-[#F26B21] shrink-0 mt-0.5" />
        <div>
          <h2 className="text-sm font-bold text-[#1B1B1B]">
            {copy.escrow.payoutCardTitle}
          </h2>
          <p className="text-xs text-[#5C5C5C] mt-0.5">{copy.escrow.payoutCardHint}</p>
        </div>
      </div>

      {savedSummary && (
        <div className="p-3.5 rounded-[10px] bg-[#FFF9F0] border border-[#0F5C3A] text-xs flex items-center justify-between gap-2 flex-wrap">
          <span className="text-[#5C5C5C] font-medium">
            {copy.escrow.payoutCurrentLabel}:
          </span>
          <span className="font-bold text-[#0F5C3A]">
            {savedSummary.channel} • {savedSummary.accountName} ({savedSummary.maskedPhone})
          </span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label className="block text-xs font-bold text-[#1B1B1B] uppercase">
            {copy.escrow.payoutChannelLabel}
          </label>
          <div className="inline-grid grid-cols-2 gap-1.5 p-1 rounded-[10px] bg-[#FFF9F0] border border-[#E6DFD3]">
            {(["DANA", "GOPAY"] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setChannel(opt)}
                className={`px-4 py-2 rounded-[8px] text-xs font-bold cursor-pointer ${
                  channel === opt ? "bg-[#1B1B1B] text-white" : "text-[#1B1B1B]"
                }`}
              >
                {opt === "DANA" ? "DANA" : "GoPay"}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-[#1B1B1B] uppercase mb-1.5">
              {copy.escrow.payoutAccountNameLabel}
            </label>
            <input
              type="text"
              value={accountName}
              onChange={(e) => setAccountName(e.target.value)}
              placeholder={copy.escrow.payoutAccountNamePlaceholder}
              required
              minLength={2}
              maxLength={80}
              className="w-full h-11 px-3.5 rounded-[8px] border border-[#E6DFD3] bg-[#FFF9F0] text-sm text-[#1B1B1B] outline-none focus:border-[#F26B21]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#1B1B1B] uppercase mb-1.5">
              {copy.escrow.payoutPhoneLabel}
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder={copy.escrow.payoutPhonePlaceholder}
              required
              className="w-full h-11 px-3.5 rounded-[8px] border border-[#E6DFD3] bg-[#FFF9F0] text-sm text-[#1B1B1B] outline-none focus:border-[#F26B21]"
            />
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-[8px] border border-[#C0392B] bg-[#FFF9F0] text-xs font-medium text-[#C0392B]">
            {error}
          </div>
        )}
        {success && (
          <div className="p-3 rounded-[8px] border border-[#0F5C3A] bg-[#FFF9F0] text-xs font-medium text-[#0F5C3A]">
            {success}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-[10px] bg-[#F26B21] hover:bg-[#D85812] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
          >
            {saving ? copy.escrow.payoutSavingBtn : copy.escrow.payoutSaveBtn}
          </button>
        </div>
      </form>
    </div>
  );
}


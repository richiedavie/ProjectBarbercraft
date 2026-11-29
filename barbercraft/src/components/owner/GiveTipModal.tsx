"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { X, Gift, AlertCircle, CheckCircle2 } from "lucide-react";
import type { PaymentChannel } from "@prisma/client";
import {
  createBookingTipAction,
  simulateSandboxTipPaymentAction,
} from "@/app/(owner)/owner/pembayaran/actions";
import { copy } from "@/lib/copy";
import { formatRupiah } from "@/lib/format";

interface GiveTipModalProps {
  bookingId: string;
  capsterName: string;
  shiftTitle: string;
  compact?: boolean;
}

const QUICK_AMOUNTS = [10000, 20000, 50000];
const CHANNELS: PaymentChannel[] = ["QRIS", "DANA", "GOPAY"];

export function GiveTipModal({
  bookingId,
  capsterName,
  shiftTitle,
  compact = false,
}: GiveTipModalProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = React.useState(false);
  const [amount, setAmount] = React.useState<number>(20000);
  const [channel, setChannel] = React.useState<PaymentChannel>("QRIS");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [pendingQr, setPendingQr] = React.useState<{
    qrDataUrl: string | null;
    qrString: string | null;
    checkoutUrl: string | null;
  } | null>(null);
  const [paidDone, setPaidDone] = React.useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const res = await createBookingTipAction({
      bookingId,
      amount,
      channel,
    });
    setBusy(false);

    if (!res.ok) {
      setError(res.error || "Gagal memproses tip.");
      return;
    }

    if (res.data?.status === "PAID" || res.data?.status === "DISBURSED") {
      setPaidDone(true);
      router.refresh();
    } else if (res.data) {
      setPendingQr({
        qrDataUrl: res.data.qrDataUrl,
        qrString: res.data.qrString,
        checkoutUrl: res.data.checkoutUrl,
      });
    }
  }

  async function handleSimulateSandbox() {
    setError(null);
    setBusy(true);
    const res = await simulateSandboxTipPaymentAction(bookingId);
    setBusy(false);
    if (!res.ok) {
      setError(res.error || "Gagal menyimulasikan tip lunas.");
      return;
    }
    setPendingQr(null);
    setPaidDone(true);
    router.refresh();
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setIsOpen(true);
          setError(null);
        }}
        className={`inline-flex items-center gap-1.5 rounded-[8px] border border-[#0F5C3A] bg-white hover:bg-[#FFF9F0] text-[#0F5C3A] font-bold cursor-pointer ${
          compact ? "px-2.5 py-1 text-[11px]" : "px-3.5 py-1.5 text-xs"
        }`}
      >
        <Gift className={compact ? "w-3 h-3" : "w-3.5 h-3.5"} />
        <span>{copy.tips.giveTipBtn}</span>
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-50 bg-[#1B1B1B]/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-[#E6DFD3] rounded-[12px] p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-[#1B1B1B]">
                  {copy.tips.modalTitle}
                </h3>
                <p className="text-xs text-[#5C5C5C] mt-0.5">
                  {capsterName} • {shiftTitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1 rounded-[6px] border border-[#E6DFD3] text-[#1B1B1B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-2.5 rounded-[8px] border border-[#0F5C3A] bg-[#FFF9F0] text-xs font-medium text-[#0F5C3A]">
              {copy.tips.modalSubtitle}
            </div>

            {error && (
              <div className="p-2.5 rounded-[8px] border border-[#C0392B] bg-[#FFF9F0] text-xs text-[#C0392B] flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {paidDone ? (
              <div className="p-4 rounded-[10px] border border-[#0F5C3A] bg-[#FFF9F0] space-y-2 text-center">
                <CheckCircle2 className="w-6 h-6 text-[#0F5C3A] mx-auto" />
                <p className="text-sm font-bold text-[#0F5C3A]">
                  {copy.tips.tipSentBadge(formatRupiah(amount))}
                </p>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="mt-2 px-4 py-2 rounded-[8px] bg-[#1B1B1B] text-white text-xs font-bold cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            ) : pendingQr ? (
              <div className="space-y-3 text-center">
                {pendingQr.qrDataUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={pendingQr.qrDataUrl}
                    alt="QRIS Tip"
                    className="w-44 h-44 mx-auto border border-[#E6DFD3] rounded-[8px]"
                  />
                )}
                {pendingQr.checkoutUrl && (
                  <a
                    href={pendingQr.checkoutUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block px-4 py-2 rounded-[8px] bg-[#1B1B1B] text-white text-xs font-bold"
                  >
                    Buka Tautan Pembayaran
                  </a>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSimulateSandbox}
                  className="w-full py-2.5 rounded-[8px] bg-[#0F5C3A] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {copy.tips.simulatePaidBtn}
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-[#1B1B1B] mb-1.5">
                    {copy.tips.quickAmountLabel}
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {QUICK_AMOUNTS.map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setAmount(val)}
                        className={`py-2 rounded-[8px] border text-xs font-bold cursor-pointer ${
                          amount === val
                            ? "border-[#F26B21] bg-[#FFF9F0] text-[#F26B21]"
                            : "border-[#E6DFD3] bg-white text-[#1B1B1B]"
                        }`}
                      >
                        {formatRupiah(val)}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#1B1B1B] mb-1">
                    {copy.tips.customAmountLabel}
                  </label>
                  <input
                    type="number"
                    min={5000}
                    max={1000000}
                    step={1000}
                    value={amount}
                    onChange={(e) => setAmount(Number(e.target.value) || 0)}
                    className="w-full h-10 px-3 rounded-[8px] border border-[#E6DFD3] bg-[#FFF9F0] text-sm text-[#1B1B1B]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#1B1B1B] mb-1.5">
                    {copy.tips.channelLabel}
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {CHANNELS.map((ch) => (
                      <button
                        key={ch}
                        type="button"
                        onClick={() => setChannel(ch)}
                        className={`py-2 rounded-[8px] border text-xs font-bold cursor-pointer ${
                          channel === ch
                            ? "border-[#1B1B1B] bg-[#1B1B1B] text-white"
                            : "border-[#E6DFD3] bg-white text-[#1B1B1B]"
                        }`}
                      >
                        {ch}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    className="px-4 py-2 rounded-[8px] border border-[#E6DFD3] text-xs font-bold text-[#1B1B1B] cursor-pointer"
                  >
                    {copy.tips.cancelBtn}
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2 rounded-[8px] bg-[#F26B21] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {busy ? copy.tips.submittingBtn : copy.tips.submitBtn}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}

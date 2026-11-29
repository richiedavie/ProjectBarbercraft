"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { Check, CheckCircle2, Copy, Clock, QrCode, RefreshCw, Wallet } from "lucide-react";
import type { PaymentChannel } from "@prisma/client";
import {
  createPaymentOrderAction,
  simulateSandboxPaymentAction,
  syncPaymentStatusAction,
} from "@/app/(owner)/owner/pembayaran/actions";
import { copy } from "@/lib/copy";
import { formatDateId, formatDateTimeWib, formatRupiah, formatTimeRange } from "@/lib/format";

interface PaymentOrderDTO {
  id: string;
  externalId: string;
  channel: PaymentChannel;
  shiftAmount: number;
  platformFee: number;
  totalAmount: number;
  status: string;
  qrString: string | null;
  qrDataUrl?: string | null;
  checkoutUrl: string | null;
  expiresAt: string;
  paidAt: string | null;
}

interface OwnerPaymentViewProps {
  bookingId: string;
  bookingStatus: string;
  shiftTitle: string;
  shiftDate: string;
  shiftStartAt: string;
  shiftEndAt: string;
  capsterName: string;
  shiftAmount: number;
  platformFee: number;
  totalAmount: number;
  initialOrder: PaymentOrderDTO | null;
  isSandbox: boolean;
}

const CHANNELS: { id: PaymentChannel; label: string; desc: string }[] = [
  { id: "QRIS", label: "QRIS", desc: "Scan QR langsung dari e-wallet / m-banking" },
  { id: "DANA", label: "DANA", desc: "Bayar cepat lewat akun DANA" },
  { id: "GOPAY", label: "GoPay", desc: "Bayar cepat lewat akun GoPay" },
];

function formatCountdown(msRemaining: number): string {
  if (msRemaining <= 0) return "00:00:00";
  const totalSec = Math.floor(msRemaining / 1000);
  const hh = String(Math.floor(totalSec / 3600)).padStart(2, "0");
  const mm = String(Math.floor((totalSec % 3600) / 60)).padStart(2, "0");
  const ss = String(totalSec % 60).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

export function OwnerPaymentView({
  bookingId,
  bookingStatus,
  shiftTitle,
  shiftDate,
  shiftStartAt,
  shiftEndAt,
  capsterName,
  shiftAmount,
  platformFee,
  totalAmount,
  initialOrder,
  isSandbox,
}: OwnerPaymentViewProps) {
  const router = useRouter();
  const [selectedChannel, setSelectedChannel] = React.useState<PaymentChannel>(
    initialOrder?.channel ?? "QRIS"
  );
  const [order, setOrder] = React.useState<PaymentOrderDTO | null>(initialOrder);
  const [clientQr, setClientQr] = React.useState<{
    qrString: string;
    dataUrl: string;
  } | null>(null);
  const [status, setStatus] = React.useState(bookingStatus);
  const [creating, setCreating] = React.useState(false);
  const [checking, setChecking] = React.useState(false);
  const [simulating, setSimulating] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [nowMs, setNowMs] = React.useState(() => Date.now());

  const isPaid = status === "ACCEPTED" || status === "COMPLETED" || order?.status === "PAID";
  const isExpired = status === "CANCELLED" || order?.status === "EXPIRED";

  // Hitung mundur batas waktu bayar
  React.useEffect(() => {
    if (!order || isPaid || isExpired) return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [order, isPaid, isExpired]);

  // Render QRIS secara lokal di client jika belum ada qrDataUrl dari server
  React.useEffect(() => {
    const qrStr = order?.qrString;
    if (!qrStr || order?.qrDataUrl) {
      return;
    }
    let active = true;
    QRCode.toDataURL(qrStr, {
      width: 240,
      margin: 2,
      color: { dark: "#1B1B1B", light: "#FFFFFF" },
    })
      .then((url) => {
        if (active) setClientQr({ qrString: qrStr, dataUrl: url });
      })
      .catch(() => {
        // fallback ke ikon QR + string QRIS
      });
    return () => {
      active = false;
    };
  }, [order?.qrString, order?.qrDataUrl]);

  const localQrDataUrl =
    order?.qrDataUrl ??
    (order?.qrString && clientQr?.qrString === order.qrString ? clientQr.dataUrl : null);

  const handleCreateOrder = async () => {
    setCreating(true);
    setError(null);
    setNotice(null);

    const res = await createPaymentOrderAction({
      bookingId,
      channel: selectedChannel,
    });
    setCreating(false);

    if (!res.ok) {
      setError(res.error || "Gagal membuat tagihan pembayaran.");
      return;
    }

    setOrder({
      ...res.data,
      paidAt: null,
    });
  };

  const handleCheckStatus = async () => {
    setChecking(true);
    setError(null);
    setNotice(null);

    const res = await syncPaymentStatusAction(bookingId);
    setChecking(false);

    if (!res.ok) {
      setError(res.error || "Gagal memeriksa status pembayaran.");
      return;
    }

    if (res.data.status === "PAID") {
      setStatus("ACCEPTED");
      setOrder((prev) =>
        prev ? { ...prev, status: "PAID", paidAt: new Date().toISOString() } : prev
      );
      router.refresh();
    } else if (res.data.status === "EXPIRED") {
      setStatus("CANCELLED");
      setOrder((prev) => (prev ? { ...prev, status: "EXPIRED" } : prev));
      router.refresh();
    } else {
      setNotice(copy.escrow.statusStillPendingMsg);
    }
  };

  const handleSimulatePaid = async () => {
    setSimulating(true);
    setError(null);
    setNotice(null);

    const res = await simulateSandboxPaymentAction(bookingId);
    setSimulating(false);

    if (!res.ok) {
      setError(res.error || "Gagal menyimulasikan pembayaran sandbox.");
      return;
    }

    setStatus("ACCEPTED");
    setOrder((prev) =>
      prev ? { ...prev, status: "PAID", paidAt: new Date().toISOString() } : prev
    );
    router.refresh();
  };

  const handleCopyQr = async () => {
    if (!order?.qrString) return;
    try {
      await navigator.clipboard.writeText(order.qrString);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const msRemaining = order ? new Date(order.expiresAt).getTime() - nowMs : 0;

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold text-[#1B1B1B]">
          {copy.escrow.paymentPageTitle}
        </h1>
        <p className="text-sm text-[#5C5C5C] mt-1">
          {copy.escrow.paymentPageSubtitle}
        </p>
      </div>

      {/* Ringkasan Shift & Rincian Biaya */}
      <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-6 space-y-4">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <p className="text-xs font-bold uppercase text-[#5C5C5C]">Detail Shift</p>
            <h2 className="text-base font-bold text-[#1B1B1B] mt-0.5">{shiftTitle}</h2>
            <p className="text-xs text-[#5C5C5C] mt-1">
              Capster: <strong className="text-[#1B1B1B]">{capsterName}</strong> •{" "}
              {formatDateId(shiftDate)} ({formatTimeRange(new Date(shiftStartAt), new Date(shiftEndAt))})
            </p>
          </div>
          {order && !isPaid && !isExpired && (
            <div className="text-xs text-[#5C5C5C] space-y-1 bg-[#FFF9F0] border border-[#E6DFD3] px-3 py-2 rounded-[8px]">
              <div className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#F26B21]" />
                <span>
                  {copy.escrow.expiresAtLabel}:{" "}
                  <strong className="text-[#1B1B1B]">{formatDateTimeWib(order.expiresAt)}</strong>
                </span>
              </div>
              <div className="font-mono text-[11px] font-bold text-[#F26B21]">
                {copy.escrow.countdownLabel}: {formatCountdown(msRemaining)}
              </div>
            </div>
          )}
        </div>

        <div className="pt-4 border-t border-[#E6DFD3] space-y-2 text-sm">
          <div className="flex justify-between text-[#5C5C5C]">
            <span>{copy.escrow.shiftAmountLabel}</span>
            <span className="font-semibold text-[#1B1B1B]">
              {formatRupiah(order?.shiftAmount ?? shiftAmount)}
            </span>
          </div>
          <div className="flex justify-between text-[#5C5C5C]">
            <span>{copy.escrow.platformFeeLabel}</span>
            <span className="font-semibold text-[#1B1B1B]">
              {formatRupiah(order?.platformFee ?? platformFee)}
            </span>
          </div>
          <div className="flex justify-between pt-2 border-t border-[#E6DFD3] text-base font-extrabold text-[#1B1B1B]">
            <span>{copy.escrow.totalAmountLabel}</span>
            <span className="text-[#F26B21]">
              {formatRupiah(order?.totalAmount ?? totalAmount)}
            </span>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-[10px] border border-[#C0392B] bg-[#FFF9F0] text-xs font-medium text-[#C0392B]">
          {error}
        </div>
      )}

      {notice && (
        <div className="p-4 rounded-[10px] border border-[#E6DFD3] bg-[#FFF9F0] text-xs font-medium text-[#1B1B1B]">
          {notice}
        </div>
      )}

      {/* Status PAID */}
      {isPaid && (
        <div className="bg-white border border-[#0F5C3A] rounded-[12px] p-6 space-y-3">
          <div className="flex items-center gap-2 text-[#0F5C3A]">
            <CheckCircle2 className="w-5 h-5" />
            <h3 className="text-base font-bold">{copy.escrow.paidBannerTitle}</h3>
          </div>
          <p className="text-sm text-[#5C5C5C]">{copy.escrow.paidBannerDesc}</p>
          <div className="flex items-center gap-3 pt-2 flex-wrap">
            <Link
              href={`/invoice/${bookingId}`}
              className="px-4 py-2.5 rounded-[10px] bg-[#0F5C3A] text-white text-xs font-bold"
            >
              {copy.invoice.viewBtn}
            </Link>
            <Link
              href="/owner/shift"
              className="px-4 py-2.5 rounded-[10px] bg-[#1B1B1B] text-white text-xs font-bold"
            >
              Ke Daftar Shift
            </Link>
            <Link
              href="/owner/pelamar"
              className="px-4 py-2.5 rounded-[10px] border border-[#E6DFD3] text-[#1B1B1B] text-xs font-bold"
            >
              Ke Daftar Pelamar
            </Link>
          </div>
        </div>
      )}

      {/* Status EXPIRED */}
      {isExpired && !isPaid && (
        <div className="bg-white border border-[#C0392B] rounded-[12px] p-6 space-y-3">
          <h3 className="text-base font-bold text-[#C0392B]">
            {copy.escrow.expiredBannerTitle}
          </h3>
          <p className="text-sm text-[#5C5C5C]">{copy.escrow.expiredBannerDesc}</p>
          <Link
            href="/owner/pelamar"
            className="inline-block px-4 py-2.5 rounded-[10px] border border-[#E6DFD3] text-[#1B1B1B] text-xs font-bold"
          >
            Kembali ke Pelamar
          </Link>
        </div>
      )}

      {/* Pilihan Metode Pembayaran (QRIS / DANA / GoPay saja) */}
      {!isPaid && !isExpired && (
        <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-6 space-y-5">
          <div>
            <h3 className="text-sm font-bold text-[#1B1B1B]">
              {copy.escrow.selectMethodTitle}
            </h3>
            <p className="text-xs text-[#5C5C5C] mt-0.5">
              {copy.escrow.allowedChannelsHint}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {CHANNELS.map((ch) => {
              const active = selectedChannel === ch.id;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setSelectedChannel(ch.id)}
                  className={`p-4 rounded-[10px] border text-left cursor-pointer transition-colors ${
                    active
                      ? "border-[#F26B21] bg-[#FFF9F0]"
                      : "border-[#E6DFD3] bg-white hover:border-[#1B1B1B]"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {ch.id === "QRIS" ? (
                      <QrCode className="w-4 h-4 text-[#F26B21]" />
                    ) : (
                      <Wallet className="w-4 h-4 text-[#F26B21]" />
                    )}
                    <span className="text-sm font-bold text-[#1B1B1B]">{ch.label}</span>
                  </div>
                  <p className="text-[11px] text-[#5C5C5C] mt-1">{ch.desc}</p>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleCreateOrder}
            disabled={creating}
            className="w-full py-3 rounded-[10px] bg-[#F26B21] hover:bg-[#D85812] text-white text-sm font-bold disabled:opacity-50 cursor-pointer"
          >
            {creating ? copy.escrow.creatingOrderBtn : copy.escrow.createOrderBtn}
          </button>

          {/* Instruksi Tagihan Aktif */}
          {order && order.status === "PENDING" && (
            <div className="pt-5 border-t border-[#E6DFD3] space-y-4">
              {order.channel === "QRIS" && order.qrString ? (
                <div className="p-4 rounded-[10px] bg-[#FFF9F0] border border-[#E6DFD3] space-y-3">
                  <p className="text-xs font-semibold text-[#1B1B1B]">
                    {copy.escrow.qrisInstructions}
                  </p>
                  <div className="p-4 rounded-[8px] bg-white border border-[#E6DFD3] flex flex-col items-center gap-3">
                    {localQrDataUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={localQrDataUrl}
                        alt="QRIS Pembayaran BarberCraft"
                        width={220}
                        height={220}
                        className="w-52 h-52 border border-[#E6DFD3] rounded-[8px] bg-white p-1"
                      />
                    ) : (
                      <div className="w-52 h-52 border border-[#E6DFD3] rounded-[8px] flex flex-col items-center justify-center bg-white text-[#1B1B1B]">
                        <QrCode className="w-20 h-20" strokeWidth={1.5} />
                        <span className="text-[10px] font-mono font-bold mt-1">
                          Membuat QRIS...
                        </span>
                      </div>
                    )}
                    <p className="text-[11px] font-mono text-[#5C5C5C] break-all text-center max-w-full">
                      {order.qrString}
                    </p>
                    <button
                      type="button"
                      onClick={handleCopyQr}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] border border-[#E6DFD3] bg-[#FFF9F0] text-xs font-bold text-[#1B1B1B] cursor-pointer"
                    >
                      {copied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#0F5C3A]" />
                          <span className="text-[#0F5C3A]">Kode QR Tersalin</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Salin String QRIS</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-[10px] bg-[#FFF9F0] border border-[#E6DFD3] space-y-3">
                  <p className="text-xs font-semibold text-[#1B1B1B]">
                    {copy.escrow.ewalletInstructions(order.channel)}
                  </p>
                  {order.checkoutUrl && !isSandbox && (
                    <a
                      href={order.checkoutUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-block px-4 py-2.5 rounded-[8px] bg-[#1B1B1B] text-white text-xs font-bold"
                    >
                      {copy.escrow.openCheckoutBtn(order.channel)}
                    </a>
                  )}
                </div>
              )}

              {/* Kontrol Status Gateway (Xendit vs Sandbox) */}
              {!isSandbox ? (
                <div className="flex items-center justify-between gap-3 flex-wrap pt-1">
                  <button
                    type="button"
                    onClick={handleCheckStatus}
                    disabled={checking}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[8px] border border-[#1B1B1B] bg-white text-[#1B1B1B] hover:bg-[#FFF9F0] text-xs font-bold disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${checking ? "animate-spin" : ""}`} />
                    <span>
                      {checking ? copy.escrow.checkingStatusBtn : copy.escrow.checkStatusBtn}
                    </span>
                  </button>
                </div>
              ) : (
                <div className="p-4 rounded-[10px] bg-white border border-[#1B1B1B] space-y-2.5">
                  <p className="text-xs font-bold text-[#1B1B1B]">
                    Mode Sandbox Aktif (Pengembangan Lokal)
                  </p>
                  <p className="text-xs text-[#5C5C5C]">
                    Klik tombol di bawah untuk menyimulasikan webhook pembayaran lunas dari gateway sandbox.
                  </p>
                  <button
                    type="button"
                    onClick={handleSimulatePaid}
                    disabled={simulating}
                    className="px-4 py-2.5 rounded-[8px] bg-[#0F5C3A] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                  >
                    {simulating
                      ? copy.escrow.sandboxSimulatingBtn
                      : copy.escrow.sandboxSimulateBtn}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

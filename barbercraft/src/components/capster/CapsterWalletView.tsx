"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { TrendingUp, Clock, CheckCircle2, Info, FileImage, AlertCircle, X } from "lucide-react";
import { StatCard } from "@/components/shared/StatCard";
import { EmptyState } from "@/components/shared/EmptyState";
import { formatRupiah, formatDateId, formatDateTimeWib } from "@/lib/format";
import { copy } from "@/lib/copy";
import { ReportModal } from "@/components/shared/ReportModal";
import { ReportStatusBadge } from "@/components/shared/ReportStatusBadge";
import {
  confirmPayoutReceivedAction,
  disputePayoutAction,
} from "@/app/(capster)/capster/dompet/actions";
import type { WalletMetrics, WalletTransactionItem } from "@/lib/queries/capster";

interface CapsterWalletViewProps {
  metrics: WalletMetrics;
  transactions: WalletTransactionItem[];
  payoutSummary?: {
    channel: "DANA" | "GOPAY";
    accountName: string;
    maskedPhone: string;
  } | null;
}

export function CapsterWalletView({
  metrics,
  transactions,
}: CapsterWalletViewProps) {
  const router = useRouter();
  const [nowTimestamp] = React.useState(() => Date.now());
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [previewProofUrl, setPreviewProofUrl] = React.useState<string | null>(null);

  const [disputeModal, setDisputeModal] = React.useState<{
    isOpen: boolean;
    transactionId: string;
    shiftTitle: string;
  }>({ isOpen: false, transactionId: "", shiftTitle: "" });
  const [disputeReason, setDisputeReason] = React.useState("");

  const [reportModalData, setReportModalData] = React.useState<{
    isOpen: boolean;
    transactionId: string;
    shiftTitle: string;
  }>({
    isOpen: false,
    transactionId: "",
    shiftTitle: "",
  });

  async function handleConfirmReceived(transactionId: string) {
    setActionError(null);
    setBusyId(transactionId);
    try {
      const res = await confirmPayoutReceivedAction({ transactionId });
      if (!res.ok) {
        setActionError(res.error || "Gagal mengonfirmasi penerimaan dana.");
        return;
      }
      router.refresh();
    } catch {
      setActionError("Terjadi kesalahan saat mengonfirmasi dana.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleSubmitDispute(e: React.FormEvent) {
    e.preventDefault();
    if (!disputeModal.transactionId) return;
    setActionError(null);
    setBusyId(disputeModal.transactionId);
    try {
      const res = await disputePayoutAction({
        transactionId: disputeModal.transactionId,
        disputeReason,
      });
      if (!res.ok) {
        setActionError(res.error || "Gagal mengirim sanggahan.");
        return;
      }
      setDisputeModal({ isOpen: false, transactionId: "", shiftTitle: "" });
      setDisputeReason("");
      router.refresh();
    } catch {
      setActionError("Terjadi kesalahan saat mengirim sanggahan.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#1B1B1B]">{copy.capsterWallet.title}</h1>
          <p className="text-sm text-[#5C5C5C] mt-1">
            Pantau pendapatan shift Anda di {copy.brand}, lihat bukti transfer, dan konfirmasi penerimaan dana.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Link
            href="/capster/laporan-keuangan"
            className="border border-[#E6DFD3] bg-white hover:border-[#1B1B1B] text-[#1B1B1B] font-bold px-4 py-2 rounded-[10px] text-xs sm:text-sm inline-flex items-center"
          >
            {copy.monthlyFinance.navLinkLabel}
          </Link>
          <Link
            href="/capster/analitik"
            className="border border-[#E6DFD3] bg-white hover:border-[#1B1B1B] text-[#1B1B1B] font-bold px-4 py-2 rounded-[10px] text-xs sm:text-sm inline-flex items-center"
          >
            Lihat Analitik Lengkap
          </Link>
        </div>
      </div>

      {/* Banner Direct Payroll Raapid */}
      <div className="p-4 rounded-[10px] bg-white border border-[#E6DFD3] flex items-start gap-3">
        <Info className="w-5 h-5 text-[#1B1B1B] shrink-0 mt-0.5" />
        <p className="text-xs sm:text-sm text-[#5C5C5C] leading-relaxed">
          Seluruh upah shift dan tip dibayarkan langsung oleh {copy.brand} (0% potongan komisi). Setelah pengelola mengirim bukti transfer atau catatan tunai, klik{" "}
          <strong className="text-[#1B1B1B]">{copy.payroll.confirmReceivedBtn}</strong>. {copy.payroll.autoConfirmHint}
        </p>
      </div>

      {actionError && (
        <div className="p-3 rounded-[8px] border border-[#C0392B] bg-white text-[#C0392B] text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {/* 5 Kartu Metrik */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <StatCard
          title={copy.capsterWallet.weekEarnings}
          value={formatRupiah(metrics.weekEarnings)}
          helper="Senin 00:00 - Minggu 23:59 WIB"
          icon={<TrendingUp className="w-5 h-5 text-[#0F5C3A]" />}
        />

        <StatCard
          title={copy.payroll.statusAwaiting}
          value={formatRupiah(metrics.awaitingConfirmationAmount)}
          helper="Perlu konfirmasi penerimaan"
          icon={<Clock className="w-5 h-5 text-[#F26B21]" />}
        />

        <StatCard
          title={copy.capsterWallet.totalPaid}
          value={formatRupiah(metrics.totalPaid)}
          helper="Total lunas & terkonfirmasi"
          icon={<CheckCircle2 className="w-5 h-5 text-[#0F5C3A]" />}
        />

        <StatCard
          title={copy.tips.walletTipCard}
          value={formatRupiah(metrics.totalTips)}
          helper={copy.tips.walletTipHelper}
          icon={<TrendingUp className="w-5 h-5 text-[#0F5C3A]" />}
        />

        <StatCard
          title={copy.capsterWallet.pendingPayment}
          value={formatRupiah(metrics.pendingPayment)}
          helper="Menunggu pembayaran pengelola"
          icon={<Clock className="w-5 h-5 text-[#5C5C5C]" />}
        />
      </div>

      {/* Riwayat Pendapatan */}
      <div className="space-y-4 pt-2">
        <h2 className="text-lg font-bold text-[#1B1B1B]">
          {copy.capsterWallet.historyTitle}
        </h2>

        {transactions.length === 0 ? (
          <EmptyState
            heading={copy.capsterWallet.emptyHeading}
            actionLabel="Cari Shift Lowongan"
            actionHref="/capster"
          />
        ) : (
          <div className="bg-white border border-[#E6DFD3] rounded-[12px] divide-y divide-[#E6DFD3] overflow-hidden">
            {transactions.map((tx) => {
              const isPaid = tx.status === "COMPLETED";
              const isAwaiting = tx.status === "AWAITING_CONFIRMATION";

              return (
                <div key={tx.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div
                      className={`w-9 h-9 rounded-full border flex items-center justify-center shrink-0 ${
                        isPaid
                          ? "border-[#0F5C3A] bg-[#FFF9F0] text-[#0F5C3A]"
                          : isAwaiting
                          ? "border-[#F26B21] bg-[#FFF9F0] text-[#F26B21]"
                          : "border-[#E6DFD3] bg-[#FFF9F0] text-[#5C5C5C]"
                      }`}
                    >
                      {isPaid ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : (
                        <Clock className="w-4 h-4" />
                      )}
                    </div>

                    <div className="space-y-1">
                      <p className="text-sm font-bold text-[#1B1B1B]">
                        {tx.booking?.shift.title ?? "Pendapatan Shift"}
                      </p>

                      <div className="flex items-center gap-2 text-xs text-[#5C5C5C] flex-wrap">
                        {tx.booking?.shift.shop.shopName && (
                          <span>{tx.booking.shift.shop.shopName} • </span>
                        )}
                        <span>{formatDateId(tx.createdAt)}</span>
                        {tx.payoutMethod && (
                          <span>
                            •{" "}
                            {tx.payoutMethod === "CASH"
                              ? copy.payroll.methodCash
                              : copy.payroll.methodTransfer}
                          </span>
                        )}
                        {tx.markedPaidAt && isAwaiting && (
                          <span className="text-[#F26B21]">
                            • Dikirim {formatDateTimeWib(tx.markedPaidAt)}
                          </span>
                        )}
                        {isPaid && tx.paidAt && (
                          <span className="text-[#0F5C3A]">
                            • Lunas pada {formatDateId(tx.paidAt)}
                          </span>
                        )}
                      </div>

                      {tx.payoutNote && (
                        <p className="text-xs text-[#5C5C5C]">Catatan pengelola: {tx.payoutNote}</p>
                      )}
                      {tx.disputeReason && (
                        <p className="text-xs text-[#C0392B] font-semibold">
                          Sanggahan Anda: {tx.disputeReason}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="sm:text-right shrink-0 space-y-2">
                    <div
                      className={`text-sm sm:text-base font-extrabold ${
                        isPaid ? "text-[#0F5C3A]" : "text-[#1B1B1B]"
                      }`}
                    >
                      {formatRupiah(tx.amount)}
                    </div>

                    <div className="flex items-center sm:justify-end text-xs font-semibold gap-2 flex-wrap">
                      {tx.tipAmount && tx.tipAmount > 0 ? (
                        <span className="px-2 py-0.5 rounded-[6px] border border-[#0F5C3A] bg-[#FFF9F0] text-[#0F5C3A]">
                          +Tip {formatRupiah(tx.tipAmount)}
                        </span>
                      ) : null}

                      {tx.proofMediaId && (
                        <button
                          type="button"
                          onClick={() => setPreviewProofUrl(`/api/media/${tx.proofMediaId}`)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] border border-[#E6DFD3] bg-white text-[#1B1B1B] hover:border-[#1B1B1B] cursor-pointer"
                        >
                          <FileImage className="w-3.5 h-3.5" />
                          <span>{copy.payroll.viewProofBtn}</span>
                        </button>
                      )}

                      {tx.booking?.id && (
                        <Link
                          href={`/invoice/${tx.booking.id}`}
                          className="px-2.5 py-1 rounded-[6px] border border-[#E6DFD3] bg-white text-[#1B1B1B] hover:border-[#1B1B1B]"
                        >
                          {copy.invoice.viewBtn}
                        </Link>
                      )}

                      <ReportStatusBadge status={tx.latestReportStatus} />

                      {isPaid ? (
                        <span className="text-[#0F5C3A]">
                          {tx.payoutMethod === "CASH"
                            ? "Lunas (Tunai)"
                            : tx.payoutMethod === "TRANSFER"
                            ? "Lunas (Transfer)"
                            : tx.payoutChannel
                            ? `Cair via ${tx.payoutChannel}`
                            : copy.capsterWallet.statusPaid}
                        </span>
                      ) : isAwaiting ? (
                        <>
                          {tx.disputeReason ? (
                            <span className="px-2 py-0.5 rounded-[6px] border border-[#C0392B] bg-[#FFF9F0] text-[#C0392B]">
                              {copy.payroll.statusDisputed}
                            </span>
                          ) : (
                            <>
                              <button
                                type="button"
                                disabled={busyId === tx.id}
                                onClick={() => handleConfirmReceived(tx.id)}
                                className="px-3 py-1 rounded-[6px] bg-[#0F5C3A] hover:bg-[#0c492e] text-white cursor-pointer disabled:opacity-50"
                              >
                                {busyId === tx.id ? "Memproses..." : copy.payroll.confirmReceivedBtn}
                              </button>
                              <button
                                type="button"
                                disabled={busyId === tx.id}
                                onClick={() => {
                                  setDisputeReason("");
                                  setDisputeModal({
                                    isOpen: true,
                                    transactionId: tx.id,
                                    shiftTitle: tx.booking?.shift.title ?? "Shift",
                                  });
                                }}
                                className="px-2.5 py-1 rounded-[6px] border border-[#C0392B] bg-white text-[#C0392B] hover:bg-[#FFF9F0] cursor-pointer disabled:opacity-50"
                              >
                                {copy.payroll.disputeBtn}
                              </button>
                            </>
                          )}
                        </>
                      ) : tx.status === "ESCROWED" ? (
                        <span className="px-2 py-0.5 rounded-[6px] border border-[#F26B21] bg-[#FFF9F0] text-[#F26B21]">
                          {copy.escrow.walletStatusEscrowed}
                        </span>
                      ) : (
                        <>
                          <span className="text-[#5C5C5C]">
                            {copy.capsterWallet.statusPending}
                          </span>
                          {tx.latestReportStatus !== "OPEN" &&
                            nowTimestamp - new Date(tx.booking?.completedAt ?? tx.createdAt).getTime() >=
                              3 * 24 * 60 * 60 * 1000 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setReportModalData({
                                    isOpen: true,
                                    transactionId: tx.id,
                                    shiftTitle: tx.booking?.shift.title ?? "Shift",
                                  })
                                }
                                className="text-xs text-[#C0392B] hover:underline font-medium cursor-pointer"
                              >
                                {copy.reports.reportPaymentBtn}
                              </button>
                            )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal Pratinjau Bukti Transfer */}
      {previewProofUrl && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E6DFD3] rounded-[12px] max-w-lg w-full p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E6DFD3] pb-3">
              <h3 className="text-sm font-bold text-[#1B1B1B]">{copy.payroll.viewProofBtn}</h3>
              <button
                type="button"
                onClick={() => setPreviewProofUrl(null)}
                className="p-1 rounded-[6px] border border-[#E6DFD3] text-[#5C5C5C] hover:text-[#1B1B1B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-[#FFF9F0] border border-[#E6DFD3] rounded-[8px] p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewProofUrl}
                alt="Bukti Transfer Pembayaran"
                className="max-h-[70vh] w-auto mx-auto object-contain"
              />
            </div>
          </div>
        </div>
      )}

      {/* Modal Sanggahan Pembayaran */}
      {disputeModal.isOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E6DFD3] rounded-[12px] max-w-md w-full p-6 space-y-4">
            <div className="flex items-start justify-between gap-2 border-b border-[#E6DFD3] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#1B1B1B]">
                  {copy.payroll.disputeModalTitle}
                </h3>
                <p className="text-xs text-[#5C5C5C] mt-0.5">{disputeModal.shiftTitle}</p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setDisputeModal({ isOpen: false, transactionId: "", shiftTitle: "" })
                }
                className="p-1 rounded-[6px] border border-[#E6DFD3] text-[#5C5C5C] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#5C5C5C]">{copy.payroll.disputeModalHelper}</p>

            <form onSubmit={handleSubmitDispute} className="space-y-4">
              <textarea
                rows={3}
                minLength={10}
                maxLength={500}
                required
                value={disputeReason}
                onChange={(e) => setDisputeReason(e.target.value)}
                placeholder="Contoh: Dana transfer belum masuk ke rekening saya hingga saat ini."
                className="w-full p-3 rounded-[8px] border border-[#E6DFD3] bg-white text-xs text-[#1B1B1B] focus:outline-none focus:border-[#C0392B]"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setDisputeModal({ isOpen: false, transactionId: "", shiftTitle: "" })
                  }
                  className="px-4 py-2 rounded-[8px] border border-[#E6DFD3] bg-white text-xs font-bold text-[#1B1B1B] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={busyId === disputeModal.transactionId}
                  className="px-4 py-2 rounded-[8px] bg-[#C0392B] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {busyId === disputeModal.transactionId
                    ? "Mengirim..."
                    : copy.payroll.disputeSubmitBtn}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Laporan Pembayaran Belum Diterima (>3 hari PENDING) */}
      <ReportModal
        isOpen={reportModalData.isOpen}
        onClose={() => setReportModalData({ isOpen: false, transactionId: "", shiftTitle: "" })}
        title={`Laporkan Pembayaran Belum Diterima: ${reportModalData.shiftTitle}`}
        type="PAYMENT_NOT_RECEIVED"
        transactionId={reportModalData.transactionId}
        helperText="Ajukan laporan jika pengelola belum melakukan pembayaran setelah lebih dari 3 hari shift selesai. HR/Admin akan menindaklanjuti laporan ini."
      />
    </div>
  );
}

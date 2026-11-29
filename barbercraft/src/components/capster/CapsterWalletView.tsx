"use client";

import * as React from "react";
import Link from "next/link";
import { TrendingUp, Clock, CheckCircle2, Info } from "lucide-react";
import { StatCard } from "@/components/shared/StatCard";
import { EmptyState } from "@/components/shared/EmptyState";
import { formatRupiah, formatDateId } from "@/lib/format";
import { copy } from "@/lib/copy";
import { ReportModal } from "@/components/shared/ReportModal";
import { ReportStatusBadge } from "@/components/shared/ReportStatusBadge";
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
  payoutSummary = null,
}: CapsterWalletViewProps) {
  const [nowTimestamp] = React.useState(() => Date.now());
  const [reportModalData, setReportModalData] = React.useState<{
    isOpen: boolean;
    transactionId: string;
    shiftTitle: string;
  }>({
    isOpen: false,
    transactionId: "",
    shiftTitle: "",
  });
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#1B1B1B]">{copy.capsterWallet.title}</h1>
          <p className="text-sm text-[#5C5C5C] mt-1">
            Pantau riwayat pendapatan kerja shift dan status pembayaran dari owner.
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

      {/* Banner Akun Pencairan / Edukasi */}
      <div className="p-4 rounded-[10px] bg-[#FFF9F0] border border-[#E6DFD3] flex items-start justify-between gap-3 flex-wrap">
        <div className="flex items-start gap-3">
          <Info className="w-5 h-5 text-[#1B1B1B] shrink-0 mt-0.5" />
          <p className="text-xs sm:text-sm text-[#5C5C5C] leading-relaxed">
            {payoutSummary
              ? `Akun pencairan otomatis aktif: ${payoutSummary.channel} • ${payoutSummary.accountName} (${payoutSummary.maskedPhone}). Dana escrow cair otomatis 2 jam setelah shift selesai tanpa sengketa.`
              : copy.escrow.walletPayoutMissingHint}
          </p>
        </div>
        <Link
          href="/capster/profil"
          className="px-3 py-1.5 rounded-[8px] border border-[#E6DFD3] bg-white text-xs font-bold text-[#1B1B1B] hover:border-[#1B1B1B] shrink-0"
        >
          {payoutSummary ? "Ubah Akun Pencairan" : "Atur DANA / GoPay"}
        </Link>
      </div>

      {/* 5 Kartu Metrik (termasuk Saldo Tertahan Escrow & Total Tip) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <StatCard
          title={copy.capsterWallet.weekEarnings}
          value={formatRupiah(metrics.weekEarnings)}
          helper="Senin 00:00 - Minggu 23:59 WIB"
          icon={<TrendingUp className="w-5 h-5 text-[#0F5C3A]" />}
        />

        <StatCard
          title={copy.escrow.walletEscrowedCard}
          value={formatRupiah(metrics.escrowedAmount)}
          helper={copy.escrow.walletEscrowedHelper}
          icon={<Clock className="w-5 h-5 text-[#F26B21]" />}
        />

        <StatCard
          title={copy.capsterWallet.totalPaid}
          value={formatRupiah(metrics.totalPaid)}
          helper="Total yang telah cair / lunas"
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
          helper="Menunggu konfirmasi bayar owner"
          icon={<Clock className="w-5 h-5 text-[#5C5C5C]" />}
        />
      </div>

      {/* Riwayat Pendapatan */}
      <div className="space-y-4 pt-2">
        <h2 className="text-lg font-bold text-[#1B1B1B]">
          {copy.capsterWallet.historyTitle}
        </h2>

        {/* Transactions List */}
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

              return (
                <div key={tx.id} className="p-4 sm:p-5 flex items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div
                      className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                        isPaid ? "bg-[#0F5C3A]/10 text-[#0F5C3A]" : "bg-neutral-100 text-[#5C5C5C]"
                      }`}
                    >
                      {isPaid ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : (
                        <Clock className="w-4 h-4" />
                      )}
                    </div>

                    <div>
                      <p className="text-sm font-bold text-[#1B1B1B]">
                        {tx.booking?.shift.title ?? "Pendapatan Shift"}
                      </p>

                      <div className="flex items-center gap-2 mt-0.5 text-xs text-[#5C5C5C] flex-wrap">
                        {tx.booking?.shift.shop.shopName && (
                          <span>{tx.booking.shift.shop.shopName} • </span>
                        )}
                        <span>{formatDateId(tx.createdAt)}</span>
                        {isPaid && tx.paidAt && (
                          <span className="text-[#0F5C3A]">
                            • Dibayar pada {formatDateId(tx.paidAt)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div
                      className={`text-sm sm:text-base font-extrabold ${
                        isPaid ? "text-[#0F5C3A]" : "text-[#1B1B1B]"
                      }`}
                    >
                      {formatRupiah(tx.amount)}
                    </div>

                    <div className="mt-1 flex items-center justify-end text-xs font-semibold gap-2 flex-wrap">
                      {tx.tipAmount && tx.tipAmount > 0 ? (
                        <span className="px-2 py-0.5 rounded-[6px] border border-[#0F5C3A] bg-[#FFF9F0] text-[#0F5C3A]">
                          +Tip {formatRupiah(tx.tipAmount)}
                        </span>
                      ) : null}
                      {tx.booking?.id && (
                        <Link
                          href={`/invoice/${tx.booking.id}`}
                          className="px-2 py-0.5 rounded-[6px] border border-[#E6DFD3] bg-white text-[#1B1B1B] hover:border-[#1B1B1B]"
                        >
                          {copy.invoice.viewBtn}
                        </Link>
                      )}
                      <ReportStatusBadge status={tx.latestReportStatus} />
                      {isPaid ? (
                        <span className="text-[#0F5C3A]">
                          {tx.payoutChannel
                            ? `Cair via ${tx.payoutChannel}`
                            : copy.capsterWallet.statusPaid}
                        </span>
                      ) : tx.status === "ESCROWED" ? (
                        <span className="px-2 py-0.5 rounded-[6px] border border-[#F26B21] bg-[#FFF9F0] text-[#F26B21]">
                          {copy.escrow.walletStatusEscrowed}
                        </span>
                      ) : (
                        <>
                          <span className="text-[#5C5C5C]">
                            {copy.capsterWallet.statusPending}
                          </span>
                          {/* Tombol lapor jika pending > 3 hari sejak completedAt dan belum ada laporan OPEN */}
                          {tx.latestReportStatus !== "OPEN" &&
                            nowTimestamp - new Date(tx.booking?.completedAt ?? tx.createdAt).getTime() >=
                              3 * 24 * 60 * 60 * 1000 && (
                              <button
                                onClick={() =>
                                  setReportModalData({
                                    isOpen: true,
                                    transactionId: tx.id,
                                    shiftTitle: tx.booking?.shift.title ?? "Shift",
                                  })
                                }
                                className="text-xs text-[#C0392B] hover:underline font-medium"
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

      {/* Modal Laporan Pembayaran Belum Diterima */}
      <ReportModal
        isOpen={reportModalData.isOpen}
        onClose={() => setReportModalData({ isOpen: false, transactionId: "", shiftTitle: "" })}
        title={`Laporkan Pembayaran Belum Diterima: ${reportModalData.shiftTitle}`}
        type="PAYMENT_NOT_RECEIVED"
        transactionId={reportModalData.transactionId}
        helperText="Ajukan laporan jika owner belum melakukan pembayaran di luar sistem setelah lebih dari 3 hari shift selesai. Admin akan meninjau dan menindaklanjuti akun owner terkait."
      />
    </div>
  );
}

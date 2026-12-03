"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Clock, AlertCircle, FileImage, X } from "lucide-react";
import { FilterChip } from "@/components/shared/Chips";
import { StatCard } from "@/components/shared/StatCard";
import { MarkPaidModal } from "@/components/owner/MarkPaidModal";
import { copy } from "@/lib/copy";
import { formatDateId, formatDateTimeWib, formatRupiah } from "@/lib/format";
import type { OwnerPayrollData, OwnerPayrollTransactionItem } from "@/lib/queries/owner";

interface OwnerPayrollViewProps {
  data: OwnerPayrollData;
}

type PayrollFilter = "all" | "PENDING" | "AWAITING_CONFIRMATION" | "COMPLETED" | "DISPUTED";

export function OwnerPayrollView({ data }: OwnerPayrollViewProps) {
  const router = useRouter();
  const [filter, setFilter] = React.useState<PayrollFilter>("all");
  const [selectedTx, setSelectedTx] = React.useState<OwnerPayrollTransactionItem | null>(null);
  const [previewProofUrl, setPreviewProofUrl] = React.useState<string | null>(null);

  const filtered = React.useMemo(() => {
    if (filter === "all") return data.transactions;
    if (filter === "DISPUTED") {
      return data.transactions.filter((t) => Boolean(t.disputeReason));
    }
    return data.transactions.filter((t) => t.status === filter);
  }, [data.transactions, filter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#1B1B1B]">{copy.payroll.pageTitle}</h1>
          <p className="text-sm text-[#5C5C5C] mt-1">{copy.payroll.pageSubtitle}</p>
        </div>
        <Link
          href="/owner/laporan-keuangan"
          className="border border-[#E6DFD3] bg-white hover:border-[#1B1B1B] text-[#1B1B1B] font-bold px-4 py-2 rounded-[10px] text-xs sm:text-sm"
        >
          {copy.monthlyFinance.navLinkLabel}
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title={copy.payroll.statusPending}
          value={formatRupiah(data.metrics.pendingAmount)}
          helper={`${data.metrics.pendingCount} shift menunggu bayar`}
          icon={<Clock className="w-5 h-5 text-[#F26B21]" />}
        />
        <StatCard
          title={copy.payroll.statusAwaiting}
          value={formatRupiah(data.metrics.awaitingAmount)}
          helper={`${data.metrics.awaitingCount} menunggu konfirmasi capster`}
          icon={<Clock className="w-5 h-5 text-[#1B1B1B]" />}
        />
        <StatCard
          title={copy.payroll.statusCompleted}
          value={formatRupiah(data.metrics.completedAmount)}
          helper="Total upah pokok lunas"
          icon={<CheckCircle2 className="w-5 h-5 text-[#0F5C3A]" />}
        />
        <StatCard
          title={copy.payroll.statusDisputed}
          value={`${data.metrics.disputedCount} kasus`}
          helper="Perlu tindak lanjut Admin/Pengelola"
          icon={<AlertCircle className="w-5 h-5 text-[#C0392B]" />}
        />
      </div>

      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <FilterChip
          label="Semua"
          active={filter === "all"}
          onClick={() => setFilter("all")}
        />
        <FilterChip
          label={copy.payroll.statusPending}
          active={filter === "PENDING"}
          onClick={() => setFilter("PENDING")}
        />
        <FilterChip
          label={copy.payroll.statusAwaiting}
          active={filter === "AWAITING_CONFIRMATION"}
          onClick={() => setFilter("AWAITING_CONFIRMATION")}
        />
        <FilterChip
          label={copy.payroll.statusCompleted}
          active={filter === "COMPLETED"}
          onClick={() => setFilter("COMPLETED")}
        />
        <FilterChip
          label={copy.payroll.statusDisputed}
          active={filter === "DISPUTED"}
          onClick={() => setFilter("DISPUTED")}
        />
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-10 text-center text-sm text-[#5C5C5C]">
          Belum ada catatan payroll pada kategori ini.
        </div>
      ) : (
        <div className="bg-white border border-[#E6DFD3] rounded-[12px] divide-y divide-[#E6DFD3]">
          {filtered.map((tx) => (
            <div
              key={tx.id}
              className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-bold text-[#1B1B1B]">{tx.capsterName}</span>
                  <span className="text-xs text-[#5C5C5C]">• {tx.shiftTitle}</span>
                  {tx.status === "PENDING" && tx.disputeReason ? (
                    <span className="px-2 py-0.5 rounded-[6px] border border-[#C0392B] bg-[#FFF9F0] text-[#C0392B] text-[11px] font-bold">
                      {copy.payroll.statusProofRejected}
                    </span>
                  ) : tx.disputeReason ? (
                    <span className="px-2 py-0.5 rounded-[6px] border border-[#C0392B] bg-[#FFF9F0] text-[#C0392B] text-[11px] font-bold">
                      {copy.payroll.statusDisputed}
                    </span>
                  ) : tx.status === "COMPLETED" ? (
                    <span className="px-2 py-0.5 rounded-[6px] border border-[#0F5C3A] bg-[#FFF9F0] text-[#0F5C3A] text-[11px] font-bold">
                      {copy.payroll.statusCompleted}
                    </span>
                  ) : tx.status === "AWAITING_CONFIRMATION" ? (
                    <span className="px-2 py-0.5 rounded-[6px] border border-[#F26B21] bg-[#FFF9F0] text-[#F26B21] text-[11px] font-bold">
                      {copy.payroll.statusAwaiting}
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-[6px] border border-[#E6DFD3] bg-[#FFF9F0] text-[#5C5C5C] text-[11px] font-bold">
                      {copy.payroll.statusPending}
                    </span>
                  )}
                </div>

                <p className="text-xs text-[#5C5C5C]">
                  Jadwal: {formatDateId(tx.shiftDate)}
                  {tx.payoutMethod
                    ? ` • Metode: ${
                        tx.payoutMethod === "CASH"
                          ? copy.payroll.methodCash
                          : copy.payroll.methodTransfer
                      }`
                    : ""}
                  {tx.markedPaidAt ? ` • Dikirim: ${formatDateTimeWib(tx.markedPaidAt)}` : ""}
                  {tx.confirmedByCapsterAt
                    ? ` • Dikonfirmasi Capster: ${formatDateTimeWib(tx.confirmedByCapsterAt)}`
                    : ""}
                </p>

                {tx.payoutNote && (
                  <p className="text-xs text-[#5C5C5C]">Catatan: {tx.payoutNote}</p>
                )}
                {tx.disputeReason && (
                  <p className="text-xs text-[#C0392B] font-semibold">
                    {tx.status === "PENDING"
                      ? `${copy.payroll.adminRejectionReasonLabel}: ${tx.disputeReason}`
                      : `Alasan Sanggahan Capster: ${tx.disputeReason}`}
                  </p>
                )}
              </div>

              <div className="flex flex-col sm:items-end gap-2 shrink-0">
                <div className="text-base font-extrabold text-[#1B1B1B]">
                  {formatRupiah(tx.amount)}
                  {tx.tipAmount > 0 && (
                    <span className="ml-2 text-xs font-bold text-[#0F5C3A]">
                      +Tip {formatRupiah(tx.tipAmount)}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {tx.proofMediaId && (
                    <button
                      type="button"
                      onClick={() => setPreviewProofUrl(`/api/media/${tx.proofMediaId}`)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[8px] border border-[#E6DFD3] bg-white text-xs font-bold text-[#1B1B1B] hover:border-[#1B1B1B] cursor-pointer"
                    >
                      <FileImage className="w-3.5 h-3.5" />
                      <span>{copy.payroll.viewProofBtn}</span>
                    </button>
                  )}

                  {tx.status === "PENDING" && (
                    <button
                      type="button"
                      onClick={() => setSelectedTx(tx)}
                      className="px-3.5 py-1.5 rounded-[8px] bg-[#0F5C3A] hover:bg-[#0c492e] text-white text-xs font-bold cursor-pointer"
                    >
                      {copy.payroll.markPaidBtn}
                    </button>
                  )}

                  <Link
                    href={`/invoice/${tx.bookingId}`}
                    className="px-3 py-1.5 rounded-[8px] border border-[#E6DFD3] bg-white text-xs font-bold text-[#1B1B1B] hover:border-[#1B1B1B]"
                  >
                    {tx.status === "PENDING"
                      ? copy.payroll.openSlipAndSubmitBtn
                      : copy.invoice.viewBtn}
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {selectedTx && (
        <MarkPaidModal
          isOpen={Boolean(selectedTx)}
          onClose={() => setSelectedTx(null)}
          transactionId={selectedTx.id}
          capsterName={selectedTx.capsterName}
          shiftTitle={selectedTx.shiftTitle}
          amount={selectedTx.amount}
          onSuccess={() => router.refresh()}
        />
      )}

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
    </div>
  );
}

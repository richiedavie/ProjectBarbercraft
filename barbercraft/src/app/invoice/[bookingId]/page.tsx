import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { DomainError } from "@/server/errors";
import { getAuthorizedInvoiceData } from "@/server/services/invoice";
import { PrintInvoiceButton } from "@/components/shared/PrintInvoiceButton";
import {
  RealtimeStatusBadge,
  RealtimeSyncProvider,
} from "@/components/realtime/RealtimeSyncProvider";
import { InvoicePaymentActionPanel } from "@/components/invoice/InvoicePaymentActionPanel";
import { formatDateId, formatDateTimeWib, formatRupiah, formatTimeRange } from "@/lib/format";
import { copy } from "@/lib/copy";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ bookingId: string }>;
}

export default async function OfficialInvoicePage({ params }: PageProps) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.suspendedAt) redirect("/ditangguhkan");

  const { bookingId } = await params;

  let invoice;
  try {
    invoice = await getAuthorizedInvoiceData(bookingId, {
      id: user.id,
      role: user.role,
      suspendedAt: user.suspendedAt,
    });
  } catch (err) {
    if (err instanceof DomainError && (err.code === "FORBIDDEN" || err.code === "NOT_FOUND")) {
      notFound();
    }
    throw err;
  }

  const backHref =
    user.role === "OWNER"
      ? "/owner/shift"
      : user.role === "CAPSTER"
      ? "/capster/dompet"
      : "/admin";

  const statusBadge =
    invoice.paymentStatus === "PAID"
      ? { label: copy.invoice.statusPaid, cls: "border-[#0F5C3A] text-[#0F5C3A] bg-[#FFF9F0]" }
      : invoice.paymentStatus === "AWAITING_CONFIRMATION"
      ? { label: copy.directSlip.statusAwaiting, cls: "border-[#F26B21] text-[#F26B21] bg-[#FFF9F0]" }
      : invoice.paymentStatus === "CANCELLED"
      ? { label: copy.invoice.statusCancelled, cls: "border-[#C0392B] text-[#C0392B] bg-[#FFF9F0]" }
      : { label: copy.invoice.statusPending, cls: "border-[#F26B21] text-[#F26B21] bg-[#FFF9F0]" };

  const tierLabel =
    copy.tiers[invoice.partner.tier as keyof typeof copy.tiers] ?? invoice.partner.tier;

  return (
    <RealtimeSyncProvider>
      <div className="min-h-screen bg-[#FFF9F0] py-8 px-4">
        <div className="max-w-3xl mx-auto space-y-4">
          <div className="no-print print:hidden flex items-center justify-between gap-3 flex-wrap">
            <Link
              href={backHref}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1B1B1B] hover:underline"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{copy.invoice.backBtn}</span>
            </Link>
            <div className="flex items-center gap-2">
              <RealtimeStatusBadge compact />
              <PrintInvoiceButton label={copy.invoice.printBtn} />
            </div>
          </div>

        <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-6 sm:p-8 space-y-6">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-[#E6DFD3] pb-5">
            <div>
              <p className="text-xs font-bold tracking-wider uppercase text-[#F26B21]">
                {copy.brand}
              </p>
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#1B1B1B] mt-1">
                {invoice.isDirectPayroll ? copy.directSlip.title : copy.invoice.title}
              </h1>
            </div>
            <div className="sm:text-right space-y-1.5">
              <span
                className={`inline-block px-3 py-1 rounded-[6px] border text-xs font-extrabold ${statusBadge.cls}`}
              >
                {statusBadge.label}
              </span>
              <p className="text-xs text-[#5C5C5C]">
                {invoice.isDirectPayroll
                  ? copy.directSlip.slipNumberLabel
                  : copy.invoice.invoiceNumberLabel}:{" "}
                <strong className="text-[#1B1B1B] font-mono">{invoice.invoiceNumber}</strong>
              </p>
              <p className="text-xs text-[#5C5C5C]">
                {copy.invoice.issueDateLabel}:{" "}
                <strong className="text-[#1B1B1B]">{formatDateTimeWib(invoice.issuedAt)}</strong>
              </p>
            </div>
          </div>

          {/* Parties */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-[10px] border border-[#E6DFD3] bg-[#FFF9F0] space-y-1">
              <p className="text-[11px] font-bold uppercase text-[#5C5C5C]">
                {copy.invoice.employerSection}
              </p>
              <p className="text-sm font-bold text-[#1B1B1B]">{invoice.employer.shopName}</p>
              <p className="text-xs text-[#5C5C5C]">
                {invoice.employer.address}, {invoice.employer.city}
              </p>
            </div>
            <div className="p-4 rounded-[10px] border border-[#E6DFD3] bg-[#FFF9F0] space-y-1">
              <p className="text-[11px] font-bold uppercase text-[#5C5C5C]">
                {copy.invoice.partnerSection}
              </p>
              <p className="text-sm font-bold text-[#1B1B1B]">{invoice.partner.name}</p>
              <p className="text-xs text-[#5C5C5C]">
                {tierLabel}
                {invoice.partner.kycStatus === "VERIFIED"
                  ? ` • ${copy.kyc.verifiedBadge}`
                  : ""}
              </p>
            </div>
          </div>

          {/* Shift Info */}
          <div className="p-4 rounded-[10px] border border-[#E6DFD3] bg-white space-y-1">
            <p className="text-xs font-bold text-[#1B1B1B]">{invoice.shift.title}</p>
            <p className="text-xs text-[#5C5C5C]">
              {formatDateId(invoice.shift.date)} •{" "}
              {formatTimeRange(new Date(invoice.shift.startAt), new Date(invoice.shift.endAt))} WIB
            </p>
          </div>

          {/* Breakdown Table */}
          <div className="border border-[#E6DFD3] rounded-[10px] overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-[#FFF9F0] border-b border-[#E6DFD3] text-xs text-[#5C5C5C]">
                <tr>
                  <th className="px-4 py-2.5 text-left font-bold">Keterangan</th>
                  <th className="px-4 py-2.5 text-right font-bold">Nominal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6DFD3] text-xs sm:text-sm">
                <tr>
                  <td className="px-4 py-3 text-[#1B1B1B]">
                    {invoice.viewMode === "CAPSTER"
                      ? copy.invoice.baseWageLabel
                      : copy.invoice.shiftItemLabel}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-[#1B1B1B]">
                    {formatRupiah(invoice.agreedPayAmount)}
                  </td>
                </tr>
                {invoice.viewMode !== "CAPSTER" && invoice.platformFee > 0 && (
                  <tr>
                    <td className="px-4 py-3 text-[#5C5C5C]">
                      {copy.invoice.platformFeeLabel}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-[#1B1B1B]">
                      {formatRupiah(invoice.platformFee)}
                    </td>
                  </tr>
                )}
                {invoice.tipAmount > 0 && (
                  <tr>
                    <td className="px-4 py-3 text-[#0F5C3A] font-medium">
                      {copy.invoice.tipLabel}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-[#0F5C3A]">
                      {formatRupiah(invoice.tipAmount)}
                    </td>
                  </tr>
                )}
                <tr className="bg-[#FFF9F0] font-extrabold">
                  <td className="px-4 py-3 text-[#1B1B1B]">
                    {invoice.viewMode === "CAPSTER"
                      ? copy.invoice.capsterNetLabel
                      : copy.invoice.ownerTotalLabel}
                  </td>
                  <td className="px-4 py-3 text-right text-[#F26B21] text-base">
                    {formatRupiah(
                      invoice.viewMode === "CAPSTER"
                        ? invoice.capsterNetAmount
                        : invoice.ownerTotalAmount
                    )}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Payment Metadata */}
          <div className="pt-3 border-t border-[#E6DFD3] space-y-2 text-xs text-[#5C5C5C]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                {copy.invoice.paymentMethodLabel}:{" "}
                <strong className="text-[#1B1B1B]">{invoice.paymentMethod}</strong>
              </span>
              {invoice.isDirectPayroll && (
                <span>
                  Status Konfirmasi:{" "}
                  <strong className="text-[#1B1B1B]">
                    {invoice.transactionStatus === "PENDING" && invoice.disputeReason
                      ? copy.directSlip.statusRejectedProof
                      : invoice.disputeReason
                      ? copy.directSlip.statusDisputed
                      : invoice.confirmedByCapsterAt
                      ? `${copy.directSlip.statusConfirmedCapster} (${formatDateTimeWib(
                          invoice.confirmedByCapsterAt
                        )})`
                      : invoice.paymentStatus === "PAID" &&
                        invoice.payoutNote?.includes("Diverifikasi Admin")
                      ? copy.directSlip.statusVerifiedAdmin
                      : invoice.paymentStatus === "PAID"
                      ? copy.directSlip.statusAutoConfirmed
                      : invoice.paymentStatus === "AWAITING_CONFIRMATION"
                      ? copy.payroll.statusAwaiting
                      : copy.payroll.statusPending}
                  </strong>
                </span>
              )}
              {invoice.gatewayReference && (
                <span>
                  {copy.invoice.gatewayRefLabel}:{" "}
                  <strong className="text-[#1B1B1B] font-mono">{invoice.gatewayReference}</strong>
                </span>
              )}
            </div>

            {invoice.payoutNote && (
              <p>
                Catatan Pembayaran:{" "}
                <strong className="text-[#1B1B1B]">{invoice.payoutNote}</strong>
              </p>
            )}

            {invoice.proofMediaId && (
              <div className="no-print print:hidden pt-1">
                <a
                  href={`/api/media/${invoice.proofMediaId}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] border border-[#E6DFD3] bg-[#FFF9F0] text-xs font-bold text-[#1B1B1B] hover:border-[#1B1B1B]"
                >
                  {copy.directSlip.proofLinkLabel}
                </a>
              </div>
            )}
          </div>
        </div>

        {invoice.isDirectPayroll &&
          invoice.transactionId &&
          invoice.paymentStatus !== "CANCELLED" && (
            <InvoicePaymentActionPanel
              transactionId={invoice.transactionId}
              bookingId={invoice.bookingId}
              viewMode={invoice.viewMode}
              transactionStatus={invoice.transactionStatus}
              paymentStatus={invoice.paymentStatus}
              payoutMethod={invoice.payoutMethod}
              payoutNote={invoice.payoutNote}
              proofMediaId={invoice.proofMediaId}
              markedPaidAt={invoice.markedPaidAt}
              paidAt={invoice.paidAt}
              confirmedByCapsterAt={invoice.confirmedByCapsterAt}
              disputeReason={invoice.disputeReason}
              amount={invoice.ownerTotalAmount}
            />
          )}
      </div>
    </div>
    </RealtimeSyncProvider>
  );
}

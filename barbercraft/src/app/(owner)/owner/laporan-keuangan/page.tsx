import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { resolveOwnerBranchContext } from "@/server/auth";
import {
  getCurrentWibYearMonth,
  getOwnerMonthlyFinancialReport,
} from "@/lib/queries/monthly-finance";
import { MonthlyFinanceControls } from "@/components/shared/MonthlyFinanceControls";
import { OwnerNoBranchNotice } from "@/components/owner/OwnerNoBranchNotice";
import { formatDateId, formatRupiah } from "@/lib/format";
import { copy } from "@/lib/copy";

export const dynamic = "force-dynamic";

interface PageProps {
  searchParams: Promise<{ year?: string; month?: string }>;
}

export default async function OwnerMonthlyFinancePage({ searchParams }: PageProps) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.suspendedAt) redirect("/ditangguhkan");
  if (user.role !== "OWNER" && user.role !== "ADMIN") {
    redirect("/capster");
  }

  const activeBranch = await resolveOwnerBranchContext(user);
  if (!activeBranch) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-[#1B1B1B]">
          {copy.monthlyFinance.ownerPageTitle}
        </h1>
        <OwnerNoBranchNotice isAdmin={user.role === "ADMIN"} />
      </div>
    );
  }

  const sp = await searchParams;
  const current = getCurrentWibYearMonth();
  const year = parseInt(sp.year ?? String(current.year), 10) || current.year;
  const month = parseInt(sp.month ?? String(current.month), 10) || current.month;

  const report = await getOwnerMonthlyFinancialReport(activeBranch.id, year, month);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#1B1B1B]">
            {copy.monthlyFinance.ownerPageTitle}
          </h1>
          <p className="text-sm text-[#5C5C5C] mt-1">
            Periode: <strong className="text-[#1B1B1B]">{report.periodLabel}</strong> (WIB)
          </p>
        </div>
        <Link
          href="/owner/analitik"
          className="no-print px-3 py-2 rounded-[8px] border border-[#E6DFD3] bg-white text-xs font-bold text-[#1B1B1B]"
        >
          Kembali ke Analitik
        </Link>
      </div>

      <MonthlyFinanceControls
        actionPath="/owner/laporan-keuangan"
        csvExportPath="/api/owner/export/monthly-finance"
        year={report.year}
        month={report.month}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5">
          <p className="text-xs text-[#5C5C5C]">Shift Selesai</p>
          <p className="text-xl font-bold text-[#1B1B1B] mt-1">
            {report.summary.completedShiftsCount} shift
          </p>
        </div>
        <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5">
          <p className="text-xs text-[#5C5C5C]">Total Upah Shift</p>
          <p className="text-xl font-bold text-[#1B1B1B] mt-1">
            {formatRupiah(report.summary.totalBasePay)}
          </p>
        </div>
        <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5">
          <p className="text-xs text-[#5C5C5C]">Biaya Layanan & Tip</p>
          <p className="text-xl font-bold text-[#F26B21] mt-1">
            {formatRupiah(report.summary.totalPlatformFee + report.summary.totalTipsGiven)}
          </p>
          <p className="text-[11px] text-[#5C5C5C] mt-1">
            Fee: {formatRupiah(report.summary.totalPlatformFee)} • Tip:{" "}
            {formatRupiah(report.summary.totalTipsGiven)}
          </p>
        </div>
        <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5">
          <p className="text-xs text-[#5C5C5C]">Total Pengeluaran Lunas</p>
          <p className="text-xl font-bold text-[#0F5C3A] mt-1">
            {formatRupiah(report.summary.grandTotalPaid)}
          </p>
        </div>
      </div>

      <div className="bg-white border border-[#E6DFD3] rounded-[12px] overflow-x-auto">
        {report.rows.length === 0 ? (
          <p className="p-8 text-center text-sm text-[#5C5C5C]">
            {copy.monthlyFinance.emptyRows}
          </p>
        ) : (
          <table className="min-w-full text-xs sm:text-sm divide-y divide-[#E6DFD3]">
            <thead className="bg-[#FFF9F0] text-[#5C5C5C]">
              <tr>
                <th className="px-4 py-3 text-left font-bold">Invoice</th>
                <th className="px-4 py-3 text-left font-bold">Shift & Tanggal</th>
                <th className="px-4 py-3 text-left font-bold">Capster</th>
                <th className="px-4 py-3 text-right font-bold">Upah</th>
                <th className="px-4 py-3 text-right font-bold">Fee + Tip</th>
                <th className="px-4 py-3 text-right font-bold">Total</th>
                <th className="px-4 py-3 text-right font-bold no-print">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6DFD3]">
              {report.rows.map((r) => (
                <tr key={r.bookingId}>
                  <td className="px-4 py-3 font-mono text-xs text-[#1B1B1B]">
                    {r.invoiceNumber}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-bold text-[#1B1B1B]">{r.shiftTitle}</div>
                    <div className="text-[11px] text-[#5C5C5C]">
                      {formatDateId(r.shiftStartAt)} • {r.paymentChannel}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-[#1B1B1B]">{r.capsterName}</td>
                  <td className="px-4 py-3 text-right text-[#1B1B1B]">
                    {formatRupiah(r.basePay)}
                  </td>
                  <td className="px-4 py-3 text-right text-[#5C5C5C]">
                    {formatRupiah(r.platformFee + r.tipAmount)}
                  </td>
                  <td className="px-4 py-3 text-right font-bold text-[#1B1B1B]">
                    {formatRupiah(r.totalAmount)}
                  </td>
                  <td className="px-4 py-3 text-right no-print space-x-3">
                    {r.proofMediaId && (
                      <a
                        href={`/api/media/${r.proofMediaId}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs font-bold text-[#0F5C3A] hover:underline"
                      >
                        Bukti
                      </a>
                    )}
                    <Link
                      href={`/invoice/${r.bookingId}`}
                      className="text-xs font-bold text-[#F26B21] hover:underline"
                    >
                      {copy.invoice.viewBtn}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

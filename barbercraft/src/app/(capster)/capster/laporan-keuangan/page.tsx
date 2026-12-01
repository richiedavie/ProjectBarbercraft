import Link from "next/link";
import { requireCapster } from "@/server/auth";
import {
  getCapsterMonthlyFinancialReport,
  getCurrentWibYearMonth,
} from "@/lib/queries/monthly-finance";
import { MonthlyFinanceControls } from "@/components/shared/MonthlyFinanceControls";
import { formatDateId, formatRupiah } from "@/lib/format";
import { copy } from "@/lib/copy";

export const dynamic = "force-dynamic";

interface PageProps {
  searchParams: Promise<{ year?: string; month?: string }>;
}

export default async function CapsterMonthlyFinancePage({ searchParams }: PageProps) {
  const { profile } = await requireCapster();
  const sp = await searchParams;
  const current = getCurrentWibYearMonth();
  const year = parseInt(sp.year ?? String(current.year), 10) || current.year;
  const month = parseInt(sp.month ?? String(current.month), 10) || current.month;

  const report = await getCapsterMonthlyFinancialReport(profile.id, year, month);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#1B1B1B]">
            {copy.monthlyFinance.capsterPageTitle}
          </h1>
          <p className="text-sm text-[#5C5C5C] mt-1">
            Periode: <strong className="text-[#1B1B1B]">{report.periodLabel}</strong> (WIB)
          </p>
        </div>
        <Link
          href="/capster/dompet"
          className="no-print px-3 py-2 rounded-[8px] border border-[#E6DFD3] bg-white text-xs font-bold text-[#1B1B1B]"
        >
          Kembali ke Pendapatan
        </Link>
      </div>

      <MonthlyFinanceControls
        actionPath="/capster/laporan-keuangan"
        csvExportPath="/api/capster/export/monthly-finance"
        year={report.year}
        month={report.month}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5">
          <p className="text-xs text-[#5C5C5C]">Shift & Jam Kerja</p>
          <p className="text-xl font-bold text-[#1B1B1B] mt-1">
            {report.summary.completedShiftsCount} shift
          </p>
          <p className="text-[11px] text-[#5C5C5C] mt-1">
            {report.summary.totalWorkHours} jam kerja
          </p>
        </div>
        <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5">
          <p className="text-xs text-[#5C5C5C]">Upah Pokok</p>
          <p className="text-xl font-bold text-[#1B1B1B] mt-1">
            {formatRupiah(report.summary.totalBaseEarnings)}
          </p>
        </div>
        <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5">
          <p className="text-xs text-[#5C5C5C]">Tip Diterima (0% Fee)</p>
          <p className="text-xl font-bold text-[#0F5C3A] mt-1">
            {formatRupiah(report.summary.totalTipsReceived)}
          </p>
        </div>
        <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5">
          <p className="text-xs text-[#5C5C5C]">Sudah Cair / Tertahan</p>
          <p className="text-xl font-bold text-[#F26B21] mt-1">
            {formatRupiah(report.summary.totalDisbursed)}
          </p>
          <p className="text-[11px] text-[#5C5C5C] mt-1">
            Escrow: {formatRupiah(report.summary.totalEscrowed)}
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
                <th className="px-4 py-3 text-left font-bold">Barbershop & Shift</th>
                <th className="px-4 py-3 text-right font-bold">Upah Pokok</th>
                <th className="px-4 py-3 text-right font-bold">Tip (0%)</th>
                <th className="px-4 py-3 text-right font-bold">Total Bersih</th>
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
                      {r.shopName} • {formatDateId(r.shiftStartAt)}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right text-[#1B1B1B]">
                    {formatRupiah(r.baseEarnings)}
                  </td>
                  <td className="px-4 py-3 text-right text-[#0F5C3A] font-semibold">
                    {formatRupiah(r.tipAmount)}
                  </td>
                  <td className="px-4 py-3 text-right font-bold text-[#1B1B1B]">
                    {formatRupiah(r.netTotal)}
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

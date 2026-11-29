import Link from "next/link";
import { Download } from "lucide-react";
import { requireCapster } from "@/server/auth";
import { getCapsterAnalytics } from "@/lib/queries/analytics";
import { SimpleBarChart } from "@/components/shared/SimpleBarChart";
import { formatRupiah } from "@/lib/format";
import { copy } from "@/lib/copy";

export const dynamic = "force-dynamic";

export default async function CapsterAnalyticsPage() {
  const { user } = await requireCapster();
  const data = await getCapsterAnalytics(user.id);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-[#1B1B1B]">
          {copy.analytics.capsterTitle}
        </h1>
        <div className="flex items-center gap-2 flex-wrap">
          <Link
            href="/capster/laporan-keuangan"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-[8px] border border-[#E6DFD3] bg-white text-[#1B1B1B] text-xs font-bold hover:border-[#1B1B1B]"
          >
            <span>{copy.monthlyFinance.navLinkLabel}</span>
          </Link>
          <a
            href="/api/capster/export/earnings"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-[8px] bg-[#F26B21] text-white text-xs font-bold hover:opacity-90"
          >
            <Download className="w-4 h-4" />
            <span>{copy.analytics.exportCapsterCsvBtn}</span>
          </a>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5">
          <p className="text-xs text-[#5C5C5C]">Sudah Dibayar (6 Bln)</p>
          <p className="text-xl font-bold text-[#0F5C3A] mt-1">
            {formatRupiah(data.totalPaid)}
          </p>
        </div>
        <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5">
          <p className="text-xs text-[#5C5C5C]">Rata-rata per Shift</p>
          <p className="text-xl font-bold text-[#1B1B1B] mt-1">
            {formatRupiah(data.avgEarningPerShift)}
          </p>
        </div>
        <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5">
          <p className="text-xs text-[#5C5C5C]">Total Jam Kerja</p>
          <p className="text-xl font-bold text-[#F26B21] mt-1">
            {data.totalWorkHours} jam ({data.completedShiftsCount} shift)
          </p>
        </div>
        <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5">
          <p className="text-xs text-[#5C5C5C]">Rating Rata-rata</p>
          <p className="text-xl font-bold text-[#1B1B1B] mt-1">
            {data.averageRating !== null
              ? `${data.averageRating} (${data.totalReviews})`
              : "Belum ada"}
          </p>
        </div>
      </div>

      <SimpleBarChart
        data={data.monthlyEarnings.map((m) => ({
          label: m.label,
          primaryValue: m.paid,
          secondaryValue: m.pending,
        }))}
        primaryLabel="Sudah Dibayar"
        secondaryLabel="Belum Dibayar"
        emptyText={copy.analytics.emptyChart}
        formatValue={formatRupiah}
      />
    </div>
  );
}


import { Download } from "lucide-react";
import { requireAdmin } from "@/server/auth";
import { getAdminAnalytics } from "@/lib/queries/analytics";
import { SimpleBarChart } from "@/components/shared/SimpleBarChart";
import { copy } from "@/lib/copy";

export const dynamic = "force-dynamic";

export default async function AdminAnalyticsPage() {
  await requireAdmin();
  const data = await getAdminAnalytics();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-[#1B1B1B]">
          {copy.analytics.adminTitle}
        </h1>
        <div className="flex flex-wrap gap-2">
          <a
            href="/api/admin/export/report?type=transactions"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[8px] bg-[#F26B21] text-white text-xs font-bold"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV Transaksi</span>
          </a>
          <a
            href="/api/admin/export/report?type=users"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[8px] border border-[#1B1B1B] bg-white text-[#1B1B1B] text-xs font-bold"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV Pengguna</span>
          </a>
          <a
            href="/api/admin/export/report?type=disputes"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[8px] border border-[#1B1B1B] bg-white text-[#1B1B1B] text-xs font-bold"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV Sengketa</span>
          </a>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5">
          <p className="text-xs text-[#5C5C5C]">Rasio Lamaran Diterima</p>
          <p className="text-xl font-bold text-[#0F5C3A] mt-1">
            {data.applicationAcceptanceRate}%
          </p>
        </div>
        <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5">
          <p className="text-xs text-[#5C5C5C]">Tingkat No-Show</p>
          <p className="text-xl font-bold text-[#C0392B] mt-1">
            {data.noShowRate}%
          </p>
        </div>
        <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5">
          <p className="text-xs text-[#5C5C5C]">Sengketa Terbuka</p>
          <p className="text-xl font-bold text-[#F26B21] mt-1">
            {data.openReportsCount}
          </p>
        </div>
        <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5">
          <p className="text-xs text-[#5C5C5C]">Sengketa Selesai</p>
          <p className="text-xl font-bold text-[#1B1B1B] mt-1">
            {data.resolvedReportsCount}
          </p>
        </div>
      </div>

      <SimpleBarChart
        data={data.monthlyUserGrowth.map((m) => ({
          label: m.label,
          primaryValue: m.capsters,
          secondaryValue: m.owners,
        }))}
        primaryLabel="Capster Baru"
        secondaryLabel="Owner Baru"
        emptyText={copy.analytics.emptyChart}
      />
    </div>
  );
}


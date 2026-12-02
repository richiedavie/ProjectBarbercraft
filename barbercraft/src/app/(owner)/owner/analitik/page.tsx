import Link from "next/link";
import { redirect } from "next/navigation";
import { Download } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { resolveOwnerBranchContext } from "@/server/auth";
import { getOwnerAnalytics } from "@/lib/queries/analytics";
import { SimpleBarChart } from "@/components/shared/SimpleBarChart";
import { OwnerNoBranchNotice } from "@/components/owner/OwnerNoBranchNotice";
import { formatRupiah } from "@/lib/format";
import { copy } from "@/lib/copy";

export const dynamic = "force-dynamic";

export default async function OwnerAnalyticsPage() {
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
        <h1 className="text-2xl font-bold text-[#1B1B1B]">{copy.analytics.ownerTitle}</h1>
        <OwnerNoBranchNotice isAdmin={user.role === "ADMIN"} />
      </div>
    );
  }

  const data = await getOwnerAnalytics(activeBranch.userId);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-[#1B1B1B]">
          {copy.analytics.ownerTitle}
        </h1>
        <div className="flex items-center gap-2 flex-wrap">
          <Link
            href="/owner/laporan-keuangan"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-[8px] border border-[#E6DFD3] bg-white text-[#1B1B1B] text-xs font-bold hover:border-[#1B1B1B]"
          >
            <span>{copy.monthlyFinance.navLinkLabel}</span>
          </Link>
          <a
            href="/api/owner/export/transactions"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-[8px] bg-[#F26B21] text-white text-xs font-bold hover:opacity-90"
          >
            <Download className="w-4 h-4" />
            <span>{copy.analytics.exportCsvBtn}</span>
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
          <p className="text-xs text-[#5C5C5C]">Belum Dibayar (6 Bln)</p>
          <p className="text-xl font-bold text-[#1B1B1B] mt-1">
            {formatRupiah(data.totalPending)}
          </p>
        </div>
        <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5">
          <p className="text-xs text-[#5C5C5C]">Tingkat Keterisian Shift</p>
          <p className="text-xl font-bold text-[#F26B21] mt-1">
            {data.fillRatePercent}%
          </p>
        </div>
        <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5">
          <p className="text-xs text-[#5C5C5C]">Selesai vs Kedaluwarsa</p>
          <p className="text-xl font-bold text-[#1B1B1B] mt-1">
            {data.completedShiftsCount} / {data.expiredShiftsCount}
          </p>
        </div>
      </div>

      <SimpleBarChart
        data={data.monthlyExpenses.map((m) => ({
          label: m.label,
          primaryValue: m.paid,
          secondaryValue: m.pending,
        }))}
        primaryLabel="Sudah Dibayar"
        secondaryLabel="Belum Dibayar"
        emptyText={copy.analytics.emptyChart}
        formatValue={formatRupiah}
      />

      <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-6 space-y-4">
        <h2 className="text-base font-bold text-[#1B1B1B]">
          {copy.analytics.repeatCapstersTitle}
        </h2>
        {data.repeatCapsters.length === 0 ? (
          <p className="text-sm text-[#5C5C5C]">
            {copy.analytics.repeatCapstersEmpty}
          </p>
        ) : (
          <div className="divide-y divide-[#E6DFD3]">
            {data.repeatCapsters.map((c) => (
              <div
                key={c.capsterProfileId}
                className="py-3 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <p className="text-sm font-bold text-[#1B1B1B]">{c.name}</p>
                  <p className="text-xs text-[#5C5C5C]">
                    {c.completedCount} shift selesai
                    {c.averageRating !== null
                      ? ` • Rating ${c.averageRating} (${c.totalReviews} ulasan)`
                      : ""}
                  </p>
                </div>
                {c.canInvite ? (
                  <Link
                    href={`/owner/capster/${c.capsterProfileId}`}
                    className="px-3 py-1.5 rounded-[8px] bg-[#F26B21] text-white text-xs font-bold"
                  >
                    {copy.directOffer.offerBtn}
                  </Link>
                ) : (
                  <span className="text-xs text-[#5C5C5C]">
                    Profil tidak tersedia
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}


import { getAdminDashboardStats } from "@/lib/queries/admin";
import Link from "next/link";
import { AlertCircle, MessageSquare, Users, ShieldAlert, ShieldCheck, Receipt } from "lucide-react";
import { RevokeAllSessionsCard } from "@/components/shared/RevokeAllSessionsCard";
import { copy } from "@/lib/copy";

export default async function AdminDashboardPage() {
  const stats = await getAdminDashboardStats();

  const cards = [
    {
      title: copy.adminPayments.dashboardCardTitle,
      value: stats.awaitingPaymentProofsCount,
      desc: copy.adminPayments.dashboardCardDesc,
      href: "/admin/pembayaran",
      icon: <Receipt className="w-5 h-5 text-[#F26B21]" />,
      bg: "bg-[#FFF9F0]",
    },
    {
      title: "Laporan Terbuka",
      value: stats.openReportsCount,
      desc: "Menunggu tindakan admin",
      href: "/admin/laporan",
      icon: <AlertCircle className="w-5 h-5 text-amber-600" />,
      bg: "bg-amber-50",
    },
    {
      title: "Total Pengguna",
      value: stats.totalUsersCount,
      desc: `${stats.suspendedUsersCount} pengguna ditangguhkan`,
      href: "/admin/pengguna",
      icon: <Users className="w-5 h-5 text-blue-600" />,
      bg: "bg-blue-50",
    },
    {
      title: "Ulasan Dimoderasi",
      value: stats.hiddenReviewsCount,
      desc: "Disembunyikan dari publik",
      href: "/admin/ulasan",
      icon: <MessageSquare className="w-5 h-5 text-purple-600" />,
      bg: "bg-purple-50",
    },
    {
      title: "Verifikasi KYC",
      value: stats.pendingKycCount,
      desc: "Pengajuan KTP menunggu tinjauan",
      href: "/admin/kyc",
      icon: <ShieldCheck className="w-5 h-5 text-emerald-700" />,
      bg: "bg-emerald-50",
    },
    {
      title: "Log Audit Sistem",
      value: "Append-Only",
      desc: "Rekam jejak setiap aksi admin",
      href: "/admin/audit",
      icon: <ShieldAlert className="w-5 h-5 text-emerald-600" />,
      bg: "bg-emerald-50",
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-neutral-900">
          Admin Dashboard
        </h1>
        <p className="text-sm text-neutral-500 mt-1">
          Pantau laporan pengguna, moderasi ulasan, dan kelola integritas platform BarberCraft.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((card) => (
          <Link
            key={card.title}
            href={card.href}
            className="block p-5 bg-white border border-neutral-200 rounded-lg hover:border-neutral-300 transition-colors"
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-neutral-500 uppercase tracking-wider">
                {card.title}
              </span>
              <div className={`p-2 rounded-md ${card.bg}`}>{card.icon}</div>
            </div>
            <div className="text-2xl font-bold text-neutral-900">
              {card.value}
            </div>
            <div className="text-xs text-neutral-500 mt-1">
              {card.desc}
            </div>
          </Link>
        ))}
      </div>

      <RevokeAllSessionsCard />
    </div>
  );
}


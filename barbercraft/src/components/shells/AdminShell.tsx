"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  AlertCircle,
  MessageSquare,
  Users,
  ShieldAlert,
  ShieldCheck,
  Image as ImageIcon,
  Scissors,
  Store,
  LogOut,
  Info,
  Receipt,
} from "lucide-react";
import { logoutAction } from "@/app/actions/auth";
import { RealtimeStatusBadge } from "@/components/realtime/RealtimeSyncProvider";
import { copy } from "@/lib/copy";

interface AdminShellProps {
  children: React.ReactNode;
  userInitials: string;
  userName: string;
  userEmail: string;
}

export function AdminShell({
  children,
  userInitials,
  userName,
  userEmail,
}: AdminShellProps) {
  const pathname = usePathname();

  const navItems = [
    {
      href: "/admin",
      label: copy.adminNav.dashboard,
      icon: <LayoutDashboard className="w-5 h-5" strokeWidth={1.5} />,
      isActive: pathname === "/admin",
    },
    {
      href: "/admin/pembayaran",
      label: copy.adminNav.payments,
      icon: <Receipt className="w-5 h-5" strokeWidth={1.5} />,
      isActive: pathname.startsWith("/admin/pembayaran"),
    },
    {
      href: "/admin/laporan",
      label: copy.adminNav.reports,
      icon: <AlertCircle className="w-5 h-5" strokeWidth={1.5} />,
      isActive: pathname.startsWith("/admin/laporan"),
    },
    {
      href: "/admin/ulasan",
      label: copy.adminNav.reviews,
      icon: <MessageSquare className="w-5 h-5" strokeWidth={1.5} />,
      isActive: pathname.startsWith("/admin/ulasan"),
    },
    {
      href: "/admin/pengguna",
      label: copy.adminNav.users,
      icon: <Users className="w-5 h-5" strokeWidth={1.5} />,
      isActive: pathname.startsWith("/admin/pengguna"),
    },
    {
      href: "/admin/kyc",
      label: copy.kyc.adminNavLabel,
      icon: <ShieldCheck className="w-5 h-5" strokeWidth={1.5} />,
      isActive: pathname.startsWith("/admin/kyc"),
    },
    {
      href: "/admin/media",
      label: "Media",
      icon: <ImageIcon className="w-5 h-5" strokeWidth={1.5} />,
      isActive: pathname.startsWith("/admin/media"),
    },
    {
      href: "/admin/audit",
      label: copy.adminNav.audit,
      icon: <ShieldAlert className="w-5 h-5" strokeWidth={1.5} />,
      isActive: pathname.startsWith("/admin/audit"),
    },
    {
      href: "/admin/analitik",
      label: "Analitik",
      icon: <LayoutDashboard className="w-5 h-5" strokeWidth={1.5} />,
      isActive: pathname.startsWith("/admin/analitik"),
    },
    {
      href: "/admin/about-me",
      label: "About Me",
      icon: <Info className="w-5 h-5" strokeWidth={1.5} />,
      isActive: pathname.startsWith("/admin/about-me"),
    },
  ];

  return (
    <div className="min-h-screen bg-[#FFF9F0] flex flex-col md:flex-row text-[#1B1B1B]">
      {/* Desktop Sidebar: 240px */}
      <aside className="hidden md:flex flex-col w-[240px] shrink-0 border-r border-neutral-200 bg-white">
        {/* Brand */}
        <div className="p-5 flex items-center gap-2 border-b border-neutral-100">
          <div className="w-8 h-8 rounded-lg bg-[#F26B21] flex items-center justify-center text-white">
            <Scissors className="w-4 h-4" />
          </div>
          <div>
            <div className="text-[17px] font-bold tracking-tight text-[#1B1B1B]">
              Raapid <span className="text-[#F26B21]">Barbershop</span>
            </div>
            <div className="text-[10px] font-semibold text-neutral-400 tracking-wider uppercase">
              Admin Panel
            </div>
            <div className="mt-1.5">
              <RealtimeStatusBadge />
            </div>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors ${
                item.isActive
                  ? "bg-[#1B1B1B] text-white"
                  : "text-neutral-600 hover:bg-neutral-50 hover:text-neutral-900"
              }`}
            >
              {item.icon}
              {item.label}
            </Link>
          ))}
          <div className="pt-2 mt-2 border-t border-neutral-100">
            <Link
              href="/owner"
              className="flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-bold text-[#F26B21] bg-[#FFF9F0] border border-[#E6DFD3] hover:border-[#F26B21] transition-colors"
            >
              <Store className="w-5 h-5" strokeWidth={1.5} />
              {copy.adminNav.branchDashboard}
            </Link>
          </div>
        </nav>

        {/* User Info & Logout */}
        <div className="p-4 border-t border-neutral-100">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-9 h-9 rounded-full bg-[#1B1B1B] text-white font-semibold text-xs flex items-center justify-center shrink-0">
              {userInitials}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-neutral-900 truncate">
                {userName}
              </p>
              <p className="text-[11px] text-neutral-500 truncate">
                {userEmail}
              </p>
            </div>
          </div>
          <form action={logoutAction.bind(null, "/login")}>
            <button
              type="submit"
              className="w-full flex items-center gap-2 px-3 py-2 rounded-md text-xs font-medium text-red-600 hover:bg-red-50 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              Keluar
            </button>
          </form>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 pb-16 md:pb-0">
        {/* Mobile Header */}
        <header className="md:hidden flex items-center justify-between p-4 bg-white border-b border-neutral-200">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-md bg-[#F26B21] flex items-center justify-center text-white">
              <Scissors className="w-3.5 h-3.5" />
            </div>
            <span className="font-bold text-sm">
              Barber<span className="text-[#F26B21]">Craft</span> Admin
            </span>
          </div>
          <div className="flex items-center gap-3">
            <RealtimeStatusBadge compact />
            <Link
              href="/owner"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] bg-[#FFF9F0] border border-[#E6DFD3] text-[#F26B21] text-xs font-bold"
            >
              <Store className="w-3.5 h-3.5" />
              <span>{copy.adminNav.branchDashboard}</span>
            </Link>
            <form action={logoutAction.bind(null, "/login")}>
              <button type="submit" className="text-xs text-red-600 font-medium">
                Keluar
              </button>
            </form>
          </div>
        </header>

        {/* Mobile Navigation bar at bottom */}
        <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-neutral-200 flex justify-around p-2 z-50">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center gap-1 p-1 text-[10px] ${
                item.isActive ? "text-[#F26B21] font-semibold" : "text-neutral-500"
              }`}
            >
              {item.icon}
              {item.label}
            </Link>
          ))}
        </nav>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full">
          {children}
        </main>
      </div>
    </div>
  );
}


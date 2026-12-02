"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Calendar,
  Users,
  Store,
  LogOut,
  Scissors,
  UserSearch,
  BarChart3,
  Wallet,
  ShieldCheck,
} from "lucide-react";
import { NavItem, BottomNavItem } from "@/components/shared/NavItem";
import { AccountMenu } from "@/components/shared/AccountMenu";
import { NotificationBell } from "@/components/shared/NotificationBell";
import { RealtimeStatusBadge } from "@/components/realtime/RealtimeSyncProvider";
import { logoutAction } from "@/app/actions/auth";
import { switchActiveBranchAction } from "@/app/(owner)/actions";
import { copy } from "@/lib/copy";

export interface BranchOption {
  id: string;
  shopName: string;
  city: string;
}

interface OwnerShellProps {
  children: React.ReactNode;
  shopName: string;
  city: string;
  activeBranchId?: string | null;
  branches?: BranchOption[];
  isAdmin?: boolean;
  userInitials: string;
  userName?: string;
  userEmail?: string;
  avatarUrl?: string | null;
}

export function OwnerShell({
  children,
  shopName,
  city,
  activeBranchId = null,
  branches = [],
  isAdmin = false,
  userInitials,
  userName = "Raapid Barbershop",
  userEmail = "owner@raapidbarbershop.id",
  avatarUrl = null,
}: OwnerShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [switchingBranch, setSwitchingBranch] = React.useState(false);

  const handleBranchChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    const nextId = e.target.value;
    if (!nextId) return;
    setSwitchingBranch(true);
    await switchActiveBranchAction(nextId);
    setSwitchingBranch(false);
    router.refresh();
  };

  const navItems = [
    {
      href: "/owner",
      label: copy.ownerNav.summary,
      icon: <LayoutDashboard className="w-5 h-5" strokeWidth={1.5} />,
      isActive: pathname === "/owner",
    },
    {
      href: "/owner/shift",
      label: copy.ownerNav.shift,
      icon: <Calendar className="w-5 h-5" strokeWidth={1.5} />,
      isActive: pathname.startsWith("/owner/shift"),
    },
    {
      href: "/owner/pelamar",
      label: copy.ownerNav.applicants,
      icon: <Users className="w-5 h-5" strokeWidth={1.5} />,
      isActive: pathname.startsWith("/owner/pelamar"),
    },
    {
      href: "/owner/capster",
      label: copy.ownerNav.capsters,
      icon: <UserSearch className="w-5 h-5" strokeWidth={1.5} />,
      isActive: pathname.startsWith("/owner/capster"),
    },
    {
      href: "/owner/pembayaran",
      label: copy.ownerNav.payroll,
      icon: <Wallet className="w-5 h-5" strokeWidth={1.5} />,
      isActive: pathname.startsWith("/owner/pembayaran"),
    },
    {
      href: "/owner/barbershop",
      label: copy.ownerNav.barbershop,
      icon: <Store className="w-5 h-5" strokeWidth={1.5} />,
      isActive: pathname.startsWith("/owner/barbershop"),
    },
    {
      href: "/owner/analitik",
      label: "Analitik",
      icon: <BarChart3 className="w-5 h-5" strokeWidth={1.5} />,
      isActive: pathname.startsWith("/owner/analitik"),
    },
  ];

  return (
    <div className="min-h-screen bg-[#FFF9F0] flex flex-col md:flex-row text-[#1B1B1B]">
      {/* Desktop Sidebar: 240px, 1px right border */}
      <aside className="hidden md:flex flex-col w-[240px] shrink-0 bg-white border-r border-[#E6DFD3] h-screen sticky top-0 p-4 justify-between">
        <div>
          {/* Brand */}
          <Link href="/owner" className="flex items-center gap-2.5 px-3 py-3 mb-6">
            <div className="w-8 h-8 rounded-[8px] bg-[#F26B21] flex items-center justify-center text-white">
              <Scissors className="w-4 h-4" strokeWidth={1.5} />
            </div>
            <span className="font-bold text-lg text-[#1B1B1B] tracking-tight">
              {copy.brand}
            </span>
          </Link>

          {/* Navigation Links */}
          <nav className="flex flex-col gap-1.5">
            {navItems.map((item) => (
              <NavItem
                key={item.href}
                href={item.href}
                label={item.label}
                icon={item.icon}
                isActive={item.isActive}
              />
            ))}
          </nav>

          {isAdmin && (
            <div className="pt-3 mt-3 border-t border-[#E6DFD3]">
              <Link
                href="/admin"
                className="flex items-center gap-3 px-3 py-2.5 rounded-[10px] text-sm font-bold text-[#1B1B1B] bg-[#FFF9F0] border border-[#E6DFD3] hover:border-[#F26B21] transition-colors"
              >
                <ShieldCheck className="w-5 h-5 text-[#F26B21]" strokeWidth={1.5} />
                <span>{copy.ownerNav.backToAdmin}</span>
              </Link>
            </div>
          )}
        </div>

        {/* Logout */}
        <div className="pt-4 border-t border-[#E6DFD3]">
          <form
            action={async () => {
              await logoutAction("/login");
            }}
          >
            <button
              type="submit"
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-[10px] text-sm text-[#5C5C5C] hover:text-[#C0392B] hover:bg-black/5 font-medium transition-colors cursor-pointer text-left"
            >
              <LogOut className="w-5 h-5 text-[#5C5C5C]" strokeWidth={1.5} />
              <span>{copy.logout}</span>
            </button>
          </form>
        </div>
      </aside>

      {/* Main Area */}
      <div className="flex-1 flex flex-col min-h-screen pb-20 md:pb-8">
        {/* Top Bar: 72px */}
        <header className="sticky top-0 z-30 h-[72px] bg-white border-b border-[#E6DFD3] px-4 md:px-8 flex items-center justify-between gap-3 shrink-0">
          <div className="md:hidden flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-[6px] bg-[#F26B21] flex items-center justify-center text-white shrink-0">
              <Scissors className="w-3.5 h-3.5" strokeWidth={1.5} />
            </div>
            <span className="font-bold text-base text-[#1B1B1B] truncate">
              {copy.brand}
            </span>
          </div>

          <div className="hidden md:flex items-center gap-3 min-w-0">
            <span className="text-xs font-bold px-2 py-1 border border-[#E6DFD3] rounded-[6px] text-[#5C5C5C] shrink-0">
              {isAdmin ? copy.ownerBranch.adminActingBadge : copy.roles.owner}
            </span>
            {isAdmin && branches.length > 1 ? (
              <div className="flex items-center gap-2">
                <span className="text-xs text-[#5C5C5C] font-medium">
                  {copy.ownerBranch.branchSelectorLabel}:
                </span>
                <select
                  value={activeBranchId ?? ""}
                  disabled={switchingBranch}
                  onChange={handleBranchChange}
                  className="h-9 px-2.5 rounded-[8px] border border-[#E6DFD3] bg-[#FFF9F0] text-xs font-bold text-[#1B1B1B] focus:outline-none focus:border-[#F26B21] cursor-pointer"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.shopName} ({b.city})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <span className="text-sm font-semibold text-[#1B1B1B] truncate">
                {shopName || "Raapid Barbershop"} • {city || "Indonesia"}
              </span>
            )}
          </div>

          {/* User Initial Avatar / Account Menu & Notification Bell */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {isAdmin && (
              <Link
                href="/admin"
                className="md:hidden inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] border border-[#E6DFD3] bg-[#FFF9F0] text-xs font-bold text-[#1B1B1B]"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#F26B21]" />
                <span>Admin</span>
              </Link>
            )}
            <RealtimeStatusBadge compact />
            <NotificationBell />
            <div className="md:hidden text-right">
              <span className="text-xs text-[#5C5C5C] block max-w-[110px] truncate">
                {shopName || "Raapid Barbershop"}
              </span>
            </div>
            <AccountMenu
              name={userName}
              email={userEmail}
              role="OWNER"
              initials={userInitials}
              avatarUrl={avatarUrl}
            />
          </div>
        </header>

        {/* Content Container max-w 960px centered */}
        <main className="flex-1 w-full max-w-[960px] mx-auto px-4 sm:px-6 md:px-8 py-6">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Nav (4 menu utama) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 h-16 bg-white border-t border-[#E6DFD3] flex items-center justify-around z-40 px-2">
        {navItems.slice(0, 4).map((item) => (
          <BottomNavItem
            key={item.href}
            href={item.href}
            label={item.label}
            icon={item.icon}
            isActive={item.isActive}
          />
        ))}
      </nav>
    </div>
  );
}

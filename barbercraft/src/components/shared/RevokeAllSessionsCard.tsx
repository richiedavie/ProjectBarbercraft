"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ShieldAlert, LogOut } from "lucide-react";
import { copy } from "@/lib/copy";
import { revokeAllSessionsAction } from "@/app/actions/auth";

export function RevokeAllSessionsCard() {
  const router = useRouter();
  const [isPending, setIsPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function handleRevokeAll() {
    if (!confirm(copy.security.confirmRevokeAll)) return;
    setError(null);
    setIsPending(true);
    try {
      const res = await revokeAllSessionsAction();
      if (!res.ok) {
        setError(res.error || "Gagal mencabut sesi perangkat.");
        setIsPending(false);
        return;
      }
      router.push("/login");
      router.refresh();
    } catch {
      setError("Terjadi kesalahan saat keluar dari semua perangkat.");
      setIsPending(false);
    }
  }

  return (
    <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-[8px] border border-[#C0392B] bg-[#FFF9F0] text-[#C0392B] flex items-center justify-center shrink-0">
          <ShieldAlert className="w-5 h-5" strokeWidth={1.5} />
        </div>
        <div>
          <h3 className="text-sm font-bold text-[#1B1B1B]">{copy.security.sectionTitle}</h3>
          <p className="text-xs text-[#5C5C5C] mt-1 max-w-xl">{copy.security.sectionHint}</p>
          {error && <p className="text-xs text-[#C0392B] font-semibold mt-2">{error}</p>}
        </div>
      </div>

      <button
        type="button"
        onClick={handleRevokeAll}
        disabled={isPending}
        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[10px] border border-[#C0392B] bg-white hover:bg-[#FFF9F0] text-[#C0392B] text-xs font-bold shrink-0 cursor-pointer disabled:opacity-50"
      >
        <LogOut className="w-4 h-4" strokeWidth={1.5} />
        <span>{isPending ? copy.security.revokingBtn : copy.security.revokeAllBtn}</span>
      </button>
    </div>
  );
}

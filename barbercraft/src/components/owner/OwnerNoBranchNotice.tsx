import Link from "next/link";
import { Store, UserPlus } from "lucide-react";
import { copy } from "@/lib/copy";

export function OwnerNoBranchNotice({ isAdmin }: { isAdmin: boolean }) {
  return (
    <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-8 text-center space-y-4">
      <div className="w-12 h-12 rounded-[10px] bg-[#FFF9F0] border border-[#E6DFD3] flex items-center justify-center text-[#F26B21] mx-auto">
        <Store className="w-6 h-6" />
      </div>
      <div className="space-y-1.5 max-w-md mx-auto">
        <h2 className="text-lg font-bold text-[#1B1B1B]">
          {copy.ownerBranch.emptyTitle}
        </h2>
        <p className="text-xs sm:text-sm text-[#5C5C5C] leading-relaxed">
          {copy.ownerBranch.emptySubtitle}
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
        <Link
          href="/owner/barbershop"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[10px] bg-[#F26B21] hover:bg-[#D85812] text-white text-xs sm:text-sm font-bold transition-colors"
        >
          <Store className="w-4 h-4" />
          <span>{copy.ownerBranch.setupBranchBtn}</span>
        </Link>
        {isAdmin && (
          <Link
            href="/admin/pengguna"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[10px] border border-[#1B1B1B] bg-white hover:bg-[#FFF9F0] text-[#1B1B1B] text-xs sm:text-sm font-bold transition-colors"
          >
            <UserPlus className="w-4 h-4" />
            <span>{copy.ownerBranch.addManagerBtn}</span>
          </Link>
        )}
      </div>
    </div>
  );
}

import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { logoutAction } from "@/app/actions/auth";
import { copy } from "@/lib/copy";

/**
 * Halaman untuk akun yang ditangguhkan.
 * Saat login, sesi akun tersuspend langsung dicabut, sehingga halaman ini
 * umumnya dibuka TANPA sesi. Halaman tidak pernah redirect ke /login
 * (mencegah loop), cukup menampilkan pesan dan tautan.
 */
export default async function SuspendedPage() {
  const user = await getCurrentUser();

  // Pengguna aktif yang tidak tersuspend tidak perlu berada di sini
  if (user && !user.suspendedAt) {
    if (user.role === "OWNER") redirect("/owner");
    if (user.role === "CAPSTER") redirect("/capster");
    if (user.role === "ADMIN") redirect("/admin");
    redirect("/");
  }

  return (
    <div className="min-h-screen bg-[#FFF9F0] text-[#1B1B1B] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-[#E6DFD3] rounded-[12px] p-6 sm:p-8 space-y-5">
        <div className="text-center space-y-2">
          <h1 className="text-xl font-bold text-[#1B1B1B]">{copy.suspended.title}</h1>
          <p className="text-sm text-[#5C5C5C]">{copy.suspended.description}</p>
        </div>

        {user?.suspendedReason && (
          <div className="p-4 bg-[#FFF9F0] rounded-[8px] border border-[#E6DFD3]">
            <p className="text-xs font-semibold text-[#5C5C5C] mb-1">{copy.suspended.reasonLabel}</p>
            <p className="text-sm text-[#1B1B1B] whitespace-pre-wrap">{user.suspendedReason}</p>
          </div>
        )}

        <p className="text-xs text-[#5C5C5C] text-center">{copy.suspended.contactHint}</p>

        {user ? (
          <form action={logoutAction.bind(null, "/login")}>
            <button
              type="submit"
              className="w-full py-2.5 px-4 bg-[#1B1B1B] text-white font-semibold text-sm rounded-[8px]"
            >
              {copy.suspended.logoutBtn}
            </button>
          </form>
        ) : (
          <Link
            href="/"
            className="block w-full text-center py-2.5 px-4 border border-[#E6DFD3] text-[#1B1B1B] font-semibold text-sm rounded-[8px]"
          >
            {copy.suspended.backHomeBtn}
          </Link>
        )}
      </div>
    </div>
  );
}

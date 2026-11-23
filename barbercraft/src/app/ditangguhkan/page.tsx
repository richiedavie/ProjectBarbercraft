import { getCurrentUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import { logoutAction } from "@/app/actions/auth";

export default async function SuspendedPage() {
  const user = await getCurrentUser();

  // Jika tidak login, arahkan ke login
  if (!user) {
    redirect("/login");
  }

  // Jika tidak ditangguhkan, arahkan ke halaman utama sesuai role
  if (!user.suspendedAt) {
    if (user.role === "OWNER") redirect("/owner");
    if (user.role === "CAPSTER") redirect("/capster");
    if (user.role === "ADMIN") redirect("/admin");
    redirect("/");
  }

  return (
    <div className="min-h-screen bg-[#FFF9F0] text-[#1B1B1B] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-neutral-200 rounded-lg p-6 sm:p-8 space-y-6">
        <div className="w-12 h-12 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto">
          <span className="material-symbols-outlined text-2xl" data-icon="block">
            block
          </span>
        </div>

        <div className="text-center space-y-2">
          <h1 className="text-xl font-bold tracking-tight text-[#1B1B1B]">
            Akun Ditangguhkan
          </h1>
          <p className="text-sm text-neutral-600">
            Akses ke akun Anda telah dinonaktifkan sementara oleh administrator BarberCraft.
          </p>
        </div>

        {user.suspendedReason && (
          <div className="p-4 bg-neutral-50 rounded-md border border-neutral-200">
            <p className="text-xs font-semibold text-neutral-500 uppercase tracking-wider mb-1">
              Alasan Penangguhan:
            </p>
            <p className="text-sm text-neutral-700 whitespace-pre-wrap">
              {user.suspendedReason}
            </p>
          </div>
        )}

        <div className="pt-2">
          <form action={logoutAction.bind(null, "/login")}>
            <button
              type="submit"
              className="w-full py-2.5 px-4 bg-[#1B1B1B] text-white font-medium text-sm rounded-md hover:bg-neutral-800 transition-colors"
            >
              Keluar dari Akun
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}


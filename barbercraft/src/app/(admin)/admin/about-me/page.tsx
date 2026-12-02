import { Info, KeyRound } from "lucide-react";

const internalAccounts = [
  {
    role: "ADMIN",
    email: "superadmin@barbercraft.id",
    password: "Password123!",
  },
  {
    role: "OWNER RAAPID",
    email: "raapidbarbershop@raapid.id",
    password: "@bcd!234raapid!",
  },
];

export default function AdminAboutMePage() {
  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-[#1B1B1B]">About Me</h1>
        <p className="text-sm text-[#5C5C5C] mt-1">
          Informasi singkat mengenai platform Raapid Barbershop dan daftar akses akun internal.
        </p>
      </div>

      {/* Tentang Website */}
      <section className="bg-white border border-[#E6DFD3] rounded-[12px] p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-[10px] border border-[#E6DFD3] bg-[#FFF9F0] text-[#F26B21] flex items-center justify-center shrink-0">
            <Info className="w-5 h-5" strokeWidth={1.5} />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#1B1B1B]">
              Tentang Website — Raapid Barbershop
            </h2>
            <p className="text-xs text-[#5C5C5C]">
              Portal Rekrutmen, Penjadwalan Shift, & Operasional Capster
            </p>
          </div>
        </div>

        <p className="text-sm text-[#5C5C5C] leading-relaxed">
          Platform ini adalah portal rekrutmen dan manajemen shift resmi milik{" "}
          <span className="font-semibold text-[#1B1B1B]">Raapid Barbershop</span> yang
          menghubungkan para capster (freelance maupun reguler) dengan kebutuhan jadwal shift di
          gerai Raapid Barbershop.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#E6DFD3]">
          <div className="bg-[#FFF9F0] border border-[#E6DFD3] rounded-[10px] p-4">
            <p className="text-xs font-bold text-[#F26B21] uppercase tracking-wider">
              Portal Capster
            </p>
            <p className="text-xs text-[#5C5C5C] mt-1.5 leading-relaxed">
              Pendaftaran profil, verifikasi KTP, pelamaran jadwal shift, absensi digital, serta
              rekap pendapatan langsung tanpa potongan.
            </p>
          </div>
          <div className="bg-[#FFF9F0] border border-[#E6DFD3] rounded-[10px] p-4">
            <p className="text-xs font-bold text-[#0F5C3A] uppercase tracking-wider">
              Dashboard Barbershop
            </p>
            <p className="text-xs text-[#5C5C5C] mt-1.5 leading-relaxed">
              Pembuatan jadwal shift gerai, seleksi pelamar capster, komunikasi shift, dan
              pencatatan pembayaran langsung 2 arah.
            </p>
          </div>
          <div className="bg-[#FFF9F0] border border-[#E6DFD3] rounded-[10px] p-4">
            <p className="text-xs font-bold text-[#1B1B1B] uppercase tracking-wider">
              Panel Admin
            </p>
            <p className="text-xs text-[#5C5C5C] mt-1.5 leading-relaxed">
              Pengawasan operasional, moderasi laporan & ulasan, verifikasi KYC capster, log audit,
              dan analitik keseluruhan.
            </p>
          </div>
        </div>
      </section>

      {/* Akun Internal */}
      <section className="bg-white border border-[#E6DFD3] rounded-[12px] p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-[10px] border border-[#E6DFD3] bg-[#FFF9F0] text-[#1B1B1B] flex items-center justify-center shrink-0">
            <KeyRound className="w-5 h-5" strokeWidth={1.5} />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#1B1B1B]">Akses Akun Internal</h2>
            <p className="text-xs text-[#5C5C5C]">
              Kredensial login untuk pengelola sistem dan owner Raapid Barbershop.
            </p>
          </div>
        </div>

        <div className="space-y-3">
          {internalAccounts.map((acc) => (
            <div
              key={acc.role}
              className="bg-[#FFF9F0] border border-[#E6DFD3] rounded-[10px] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div>
                <span className="inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-[6px] border border-[#E6DFD3] bg-white text-[#1B1B1B]">
                  {acc.role}
                </span>
                <p className="text-sm font-mono font-semibold text-[#1B1B1B] mt-2">
                  {acc.email}
                </p>
              </div>
              <div className="sm:text-right">
                <span className="text-[11px] font-semibold text-[#5C5C5C] block">
                  Password
                </span>
                <span className="text-sm font-mono font-bold text-[#F26B21]">
                  {acc.password}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

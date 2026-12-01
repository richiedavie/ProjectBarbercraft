import React from "react";
import Link from "next/link";
import { LandingNavbar } from "@/components/navigation/LandingNavbar";
import { getCurrentUser } from "@/lib/auth";
import { copy } from "@/lib/copy";
import { formatRupiah, getInitials } from "@/lib/format";
import {
  getTopFeaturedCapsters,
  type FeaturedCapsterTodayStatus,
} from "@/server/services/profiles";

export const dynamic = "force-dynamic";

function renderStatusBadge(status: FeaturedCapsterTodayStatus) {
  if (status === "TERSEDIA") {
    return (
      <span className="border border-[#0F5C3A] bg-[#FFF9F0] text-[#0F5C3A] text-[10px] uppercase font-bold px-2 py-0.5 rounded-[6px] shrink-0">
        {copy.featuredCapsters.statusAvailable}
      </span>
    );
  }
  if (status === "SEDANG_BERTUGAS") {
    return (
      <span className="border border-[#F26B21] bg-[#FFF9F0] text-[#F26B21] text-[10px] uppercase font-bold px-2 py-0.5 rounded-[6px] shrink-0">
        {copy.featuredCapsters.statusOnDuty}
      </span>
    );
  }
  return (
    <span className="border border-[#E6DFD3] bg-[#FFF9F0] text-[#5C5C5C] text-[10px] uppercase font-bold px-2 py-0.5 rounded-[6px] shrink-0">
      {copy.featuredCapsters.statusDayOff}
    </span>
  );
}

export default async function Home() {
  const [user, featuredCapsters] = await Promise.all([
    getCurrentUser(),
    getTopFeaturedCapsters(3),
  ]);
  const isAuthorizedForCapsterDetail =
    Boolean(user && !user.suspendedAt && (user.role === "OWNER" || user.role === "ADMIN"));

  return (
    <>
      <LandingNavbar />

      {/* MAIN CANVAS */}
      <main className="w-full flex-grow">
        {/* HERO SECTION */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 md:px-8 pt-8 sm:pt-10 pb-12 sm:pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* Left Column (60%) */}
            <div className="lg:col-span-7 flex flex-col justify-center">
              <span className="inline-block w-fit text-xs font-bold uppercase tracking-wider text-[#F26B21] border border-[#E6DFD3] bg-white px-3 py-1 rounded-[6px] mb-4">
                Portal Resmi Capster — Raapid Barbershop
              </span>
              <h1 className="text-3xl sm:text-4xl md:text-5xl font-extrabold text-[#1B1B1B] leading-[1.2] sm:leading-[1.15] tracking-tight">
                Jadwal Shift &amp; Karier Capster di Raapid Barbershop.
              </h1>
              <p className="text-sm sm:text-base text-[#5C5C5C] font-medium mt-4 sm:mt-5 max-w-xl leading-relaxed">
                Bergabung sebagai mitra capster resmi Raapid Barbershop. Pilih jadwal shift harian yang sesuai waktu Anda, absensi langsung di gerai, dan terima pembayaran penuh tanpa potongan komisi.
              </p>

              {/* Buttons */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 sm:gap-3.5 mt-6 sm:mt-8">
                <Link
                  className="bg-[#F26B21] hover:bg-[#D85812] text-white font-bold py-3.5 px-6 sm:px-8 rounded-[10px] text-sm sm:text-base text-center transition-colors inline-flex justify-center items-center gap-2"
                  href="/register"
                >
                  <span className="material-symbols-outlined text-lg sm:text-xl">person_add</span>
                  <span>Daftar Jadi Capster Raapid</span>
                </Link>
                <Link
                  className="bg-white hover:bg-[#FFF9F0] text-[#1B1B1B] border border-[#1B1B1B] font-bold py-3.5 px-6 sm:px-8 rounded-[10px] text-sm sm:text-base text-center transition-colors inline-flex justify-center items-center gap-2"
                  href="/login"
                >
                  <span className="material-symbols-outlined text-lg sm:text-xl">login</span>
                  <span>Masuk Portal Shift</span>
                </Link>
              </div>

              {/* Trust Badges */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6 mt-8 pt-6 border-t border-[#E6DFD3]">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[#0F5C3A]">verified_user</span>
                  <span className="text-xs sm:text-sm font-semibold text-[#1B1B1B]">100% Upah Utuh Tanpa Potongan Komisi</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[#0F5C3A]">payments</span>
                  <span className="text-xs sm:text-sm font-semibold text-[#1B1B1B]">Bukti Transfer &amp; Konfirmasi 2 Arah</span>
                </div>
              </div>
            </div>

            {/* Right Column (40%) */}
            <div className="lg:col-span-5">
              <div className="relative w-full rounded-[12px] border border-[#E6DFD3] overflow-hidden bg-white h-[280px] sm:h-[350px] lg:h-[400px]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  alt="Capster Profesional Raapid Barbershop"
                  className="w-full h-full object-cover"
                  src="https://images.unsplash.com/photo-1593702295094-aea22597af65?auto=format&fit=crop&w=1000&q=85"
                />
                <div className="absolute bottom-3 left-3 right-3 sm:bottom-4 sm:left-4 sm:right-4 bg-white border border-[#E6DFD3] p-3 rounded-[10px] flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-[#1B1B1B] block">Jadwal Shift Fleksibel</span>
                    <span className="text-[10px] sm:text-[11px] text-[#5C5C5C]">Gerai Resmi Raapid Barbershop</span>
                  </div>
                  <span className="border border-[#0F5C3A] bg-[#FFF9F0] text-[#0F5C3A] text-[11px] sm:text-xs font-bold px-2 sm:px-2.5 py-1 rounded-[6px] shrink-0">
                    0% Potongan
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* KATALOG CAPSTER OUTSOURCE KAMI (Katalog Tenaga Kerja Tersedia) */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 md:px-8 py-10 sm:py-12" id="katalog-capster">
          <div className="mb-6 sm:mb-8">
            <h2 className="text-[24px] sm:text-[28px] md:text-[30px] leading-tight text-[#1B1B1B] font-bold mb-1.5">
              {copy.featuredCapsters.sectionTitle}
            </h2>
            <p className="text-xs sm:text-sm text-[#5C5C5C]">
              {copy.featuredCapsters.sectionSubtitle}
            </p>
          </div>

          {featuredCapsters.length === 0 ? (
            <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-8 sm:p-10 text-center space-y-3">
              <h3 className="text-base sm:text-lg font-bold text-[#1B1B1B]">
                {copy.featuredCapsters.emptyHeading}
              </h3>
              <p className="text-xs sm:text-sm text-[#5C5C5C] max-w-lg mx-auto">
                {copy.featuredCapsters.emptySubtitle}
              </p>
              <div className="pt-2">
                <Link
                  href="/login"
                  className="inline-flex items-center justify-center bg-[#F26B21] hover:bg-[#D85812] text-white font-bold text-sm px-6 py-3 rounded-[10px] transition-colors"
                >
                  {copy.featuredCapsters.registerCapsterBtn}
                </Link>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {featuredCapsters.map((capster) => {
                const requestHref = isAuthorizedForCapsterDetail
                  ? `/owner/capster/${capster.id}`
                  : "/login";

                return (
                  <div
                    key={capster.id}
                    className="bg-white border border-[#E6DFD3] rounded-[12px] p-5 flex flex-col justify-between hover:border-[#F26B21] transition-colors"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-12 h-12 rounded-full bg-[#FFF9F0] border border-[#E6DFD3] flex items-center justify-center text-[#F26B21] font-extrabold text-sm shrink-0 overflow-hidden">
                            {capster.avatarUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={capster.avatarUrl}
                                alt={capster.name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span>{getInitials(capster.name)}</span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <h3 className="text-base text-[#1B1B1B] font-bold truncate">
                              {capster.name}
                            </h3>
                            <p className="text-xs text-[#5C5C5C] flex flex-wrap items-center gap-1 mt-0.5">
                              <span>
                                {copy.tiers[capster.tier]} •{" "}
                                {copy.featuredCapsters.experienceLabel(capster.experienceYears)}
                              </span>
                            </p>
                          </div>
                        </div>
                        {renderStatusBadge(capster.todayStatus)}
                      </div>

                      <div className="my-4 pt-3 pb-3 border-y border-[#E6DFD3] flex items-center justify-between gap-2">
                        <div>
                          <span className="text-xs text-[#5C5C5C] block">
                            {copy.featuredCapsters.rateLabel}
                          </span>
                          {capster.expectedRate && capster.expectedRate > 0 ? (
                            <span className="text-base text-[#F26B21] font-extrabold">
                              {formatRupiah(capster.expectedRate)}
                              <span className="text-xs font-normal text-[#5C5C5C]">
                                {copy.featuredCapsters.ratePerShiftSuffix}
                              </span>
                            </span>
                          ) : (
                            <span className="text-sm text-[#1B1B1B] font-bold">
                              {copy.featuredCapsters.rateNegotiable}
                            </span>
                          )}
                        </div>
                        <div className="text-right">
                          <span className="text-xs text-[#5C5C5C] block">
                            {copy.featuredCapsters.cityLabel}
                          </span>
                          <span className="text-xs text-[#1B1B1B] font-bold">
                            {capster.city || copy.featuredCapsters.cityFallback}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-2 mb-4">
                        {capster.skills.length > 0 && (
                          <div className="flex flex-wrap items-center gap-2">
                            {capster.skills.slice(0, 3).map((skill) => (
                              <span
                                key={skill}
                                className="bg-[#FFF9F0] border border-[#E6DFD3] text-[#1B1B1B] text-xs font-semibold px-2.5 py-1 rounded-[6px]"
                              >
                                {skill}
                              </span>
                            ))}
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#5C5C5C]">
                          <span className="font-semibold text-[#1B1B1B]">
                            {copy.reliability.scoreBadge(capster.reliabilityScore)}
                          </span>
                          {capster.averageRating !== null && (
                            <span>
                              • Rating {capster.averageRating.toFixed(1)} ({capster.totalReviews})
                            </span>
                          )}
                          {capster.kycStatus === "VERIFIED" && (
                            <span className="text-[#0F5C3A] font-bold">
                              • {copy.kyc.verifiedBadge}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[#5C5C5C]">
                          {copy.featuredCapsters.completedMeta(
                            capster.completedShiftsCount,
                            capster.uniqueShopsCount
                          )}
                        </p>
                      </div>
                    </div>

                    <Link
                      href={requestHref}
                      className="bg-[#F26B21] hover:bg-[#D85812] text-white py-3 rounded-[10px] w-full font-bold text-sm transition-colors flex items-center justify-center gap-2"
                    >
                      <span>{copy.featuredCapsters.requestBtn}</span>
                    </Link>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* TIGA SKEMA SHIFT RAAPID BARBERSHOP */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 md:px-8 py-10 sm:py-12" id="skema-outsourcing">
          <div className="mb-6 sm:mb-8">
            <h2 className="text-[24px] sm:text-[28px] md:text-[30px] font-bold text-[#1B1B1B]">
              Skema Shift di Raapid Barbershop
            </h2>
            <p className="text-xs sm:text-sm text-[#5C5C5C] mt-1">
              Pilih jadwal kerja yang sesuai dengan ketersediaan Anda: shift pengganti harian, jadwal akhir pekan, atau penugasan rutin cabang.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Skema 1 */}
            <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-6 flex flex-col justify-between">
              <div>
                <div className="w-12 h-12 rounded-[10px] bg-[#FFF9F0] border border-[#E6DFD3] flex items-center justify-center text-[#F26B21] mb-5">
                  <span className="material-symbols-outlined text-2xl">schedule</span>
                </div>
                <h3 className="text-xl font-bold text-[#1B1B1B] mb-2">Shift Harian &amp; Pengganti</h3>
                <p className="text-sm text-[#5C5C5C] leading-relaxed">
                  Ambil jadwal shift harian saat gerai Raapid Barbershop membutuhkan tambahan capster atau pengganti mendadak.
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-[#E6DFD3]">
                <Link
                  className="text-[#F26B21] font-semibold text-sm inline-flex items-center gap-1 hover:underline"
                  href="/register"
                >
                  <span>Daftar &amp; ambil shift</span>
                  <span className="material-symbols-outlined text-base">arrow_forward</span>
                </Link>
              </div>
            </div>

            {/* Skema 2 */}
            <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-6 flex flex-col justify-between">
              <div>
                <div className="w-12 h-12 rounded-[10px] bg-[#FFF9F0] border border-[#E6DFD3] flex items-center justify-center text-[#F26B21] mb-5">
                  <span className="material-symbols-outlined text-2xl">bolt</span>
                </div>
                <h3 className="text-xl font-bold text-[#1B1B1B] mb-2">Shift Mendesak (SOS)</h3>
                <p className="text-sm text-[#5C5C5C] leading-relaxed">
                  Dapatkan notifikasi prioritas untuk shift mendesak hari yang sama dengan tarif yang sudah ditetapkan secara transparan.
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-[#E6DFD3]">
                <Link
                  className="text-[#F26B21] font-semibold text-sm inline-flex items-center gap-1 hover:underline"
                  href="/login"
                >
                  <span>Masuk portal shift</span>
                  <span className="material-symbols-outlined text-base">arrow_forward</span>
                </Link>
              </div>
            </div>

            {/* Skema 3 */}
            <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-6 flex flex-col justify-between">
              <div>
                <div className="w-12 h-12 rounded-[10px] bg-[#FFF9F0] border border-[#E6DFD3] flex items-center justify-center text-[#F26B21] mb-5">
                  <span className="material-symbols-outlined text-2xl">storefront</span>
                </div>
                <h3 className="text-xl font-bold text-[#1B1B1B] mb-2">Penugasan Cabang Rutin</h3>
                <p className="text-sm text-[#5C5C5C] leading-relaxed">
                  Bangun skor reliabilitas dan reputasi untuk mendapatkan undangan shift langsung dari kepala cabang Raapid Barbershop.
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-[#E6DFD3]">
                <Link
                  className="text-[#F26B21] font-semibold text-sm inline-flex items-center gap-1 hover:underline"
                  href="/register"
                >
                  <span>Lengkapi profil capster</span>
                  <span className="material-symbols-outlined text-base">arrow_forward</span>
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* CARA KERJA */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 md:px-8 py-10 sm:py-12" id="cara-kerja">
          <div className="mb-6 sm:mb-8">
            <h2 className="text-[24px] sm:text-[28px] md:text-[30px] font-bold text-[#1B1B1B]">Alur Kerja Capster</h2>
            <p className="text-xs sm:text-sm text-[#5C5C5C] mt-1">
              Proses jelas dari pendaftaran hingga pembayaran langsung diterima dan tercatat dalam slip resmi.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5">
              <div className="w-8 h-8 rounded-full bg-[#1B1B1B] text-white flex items-center justify-center font-bold text-sm mb-4">
                1
              </div>
              <h4 className="text-base font-bold text-[#1B1B1B] mb-1.5">
                Daftar &amp; Verifikasi KTP
              </h4>
              <p className="text-xs text-[#5C5C5C]">
                Buat akun capster, isi keahlian potong rambut, dan unggah foto KTP untuk lencana terverifikasi.
              </p>
            </div>

            <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5">
              <div className="w-8 h-8 rounded-full bg-[#1B1B1B] text-white flex items-center justify-center font-bold text-sm mb-4">
                2
              </div>
              <h4 className="text-base font-bold text-[#1B1B1B] mb-1.5">Lamar atau Terima Tawaran</h4>
              <p className="text-xs text-[#5C5C5C]">
                Pilih jadwal shift yang cocok di cabang Raapid Barbershop dan koordinasi detailnya via diskusi shift.
              </p>
            </div>

            <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5">
              <div className="w-8 h-8 rounded-full bg-[#1B1B1B] text-white flex items-center justify-center font-bold text-sm mb-4">
                3
              </div>
              <h4 className="text-base font-bold text-[#1B1B1B] mb-1.5">Check-In GPS / PIN Gerai</h4>
              <p className="text-xs text-[#5C5C5C]">
                Hadir di lokasi cabang tepat waktu dan catat kehadiran menggunakan GPS atau PIN 4 digit dari pengelola.
              </p>
            </div>

            <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5">
              <div className="w-8 h-8 rounded-full bg-[#F26B21] text-white flex items-center justify-center font-bold text-sm mb-4">
                4
              </div>
              <h4 className="text-base font-bold text-[#1B1B1B] mb-1.5">
                Terima Bayaran &amp; Slip Resmi
              </h4>
              <p className="text-xs text-[#5C5C5C]">
                Pengelola mengunggah bukti transfer atau catatan tunai, Anda konfirmasi penerimaan, dan slip pembayaran terbit otomatis.
              </p>
            </div>
          </div>
        </section>

        {/* KEUNGGULAN */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 md:px-8 py-10 sm:py-12" id="keunggulan">
          <div className="mb-6 sm:mb-8">
            <h2 className="text-[24px] sm:text-[28px] md:text-[30px] font-bold text-[#1B1B1B]">
              Kenapa Bergabung di Portal Raapid Barbershop?
            </h2>
            <p className="text-xs sm:text-sm text-[#5C5C5C] mt-1">
              Transparan, terstruktur, dan memastikan hak pendapatan capster tercatat rapi.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5 sm:p-6">
              <div className="w-10 h-10 rounded-[8px] border border-[#0F5C3A] bg-[#FFF9F0] text-[#0F5C3A] flex items-center justify-center mb-4">
                <span className="material-symbols-outlined text-2xl">verified</span>
              </div>
              <h3 className="text-base font-bold text-[#1B1B1B] mb-2">0% Potongan Komisi</h3>
              <p className="text-xs text-[#5C5C5C]">
                Seluruh tarif shift maupun tip apresiasi yang disepakati dibayarkan 100% langsung kepada capster.
              </p>
            </div>

            <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5 sm:p-6">
              <div className="w-10 h-10 rounded-[8px] border border-[#F26B21] bg-[#FFF9F0] text-[#F26B21] flex items-center justify-center mb-4">
                <span className="material-symbols-outlined text-2xl">fact_check</span>
              </div>
              <h3 className="text-base font-bold text-[#1B1B1B] mb-2">Konfirmasi 2 Arah</h3>
              <p className="text-xs text-[#5C5C5C]">
                Setiap pembayaran disertai bukti transfer atau catatan tunai yang diverifikasi oleh pengelola dan capster.
              </p>
            </div>

            <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5 sm:p-6">
              <div className="w-10 h-10 rounded-[8px] border border-[#E6DFD3] bg-[#FFF9F0] text-[#1B1B1B] flex items-center justify-center mb-4">
                <span className="material-symbols-outlined text-2xl">receipt_long</span>
              </div>
              <h3 className="text-base font-bold text-[#1B1B1B] mb-2">Slip &amp; Rekap Bulanan</h3>
              <p className="text-xs text-[#5C5C5C]">
                Unduh slip pembayaran per shift maupun laporan pendapatan bulanan WIB dalam format cetak atau CSV.
              </p>
            </div>

            <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5 sm:p-6">
              <div className="w-10 h-10 rounded-[8px] border border-[#0F5C3A] bg-[#FFF9F0] text-[#0F5C3A] flex items-center justify-center mb-4">
                <span className="material-symbols-outlined text-2xl">trending_up</span>
              </div>
              <h3 className="text-base font-bold text-[#1B1B1B] mb-2">Jenjang Tier Capster</h3>
              <p className="text-xs text-[#5C5C5C]">
                Kumpulkan jam kerja dan skor reliabilitas untuk naik tier hingga Master Barber di Raapid Barbershop.
              </p>
            </div>
          </div>
        </section>

        {/* FINAL CTA */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 md:px-8 py-8 sm:py-10 mb-8" id="rekrut-sekarang">
          <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-6 sm:p-10 md:p-12 text-center">
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-[#1B1B1B] tracking-tight">
              Siap Mengambil Shift di Raapid Barbershop?
            </h2>
            <p className="text-sm sm:text-base text-[#5C5C5C] font-medium mt-3 max-w-xl mx-auto leading-relaxed">
              Daftarkan akun capster Anda sekarang atau masuk ke portal untuk melihat jadwal shift yang sedang dibuka.
            </p>
            <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
              <Link
                className="w-full sm:w-auto bg-[#F26B21] hover:bg-[#D85812] text-white px-6 sm:px-8 py-3.5 rounded-[10px] font-bold text-sm sm:text-base inline-flex items-center justify-center gap-2 transition-colors"
                href="/register"
              >
                <span>Daftar Jadi Capster Raapid</span>
              </Link>
              <Link
                className="w-full sm:w-auto bg-white hover:bg-[#FFF9F0] text-[#1B1B1B] border border-[#1B1B1B] px-6 sm:px-8 py-3.5 rounded-[10px] font-bold text-sm sm:text-base inline-flex items-center justify-center gap-2 transition-colors"
                href="/login"
              >
                <span>Masuk Portal Shift</span>
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* FOOTER */}
      <footer className="w-full bg-white border-t border-[#E6DFD3] mt-8">
        <div className="w-full px-4 sm:px-6 md:px-8 py-10 sm:py-12 max-w-6xl mx-auto flex flex-col gap-8 sm:gap-10">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-8">
            <div className="sm:col-span-2">
              <div className="flex items-center gap-2 mb-3">
                <div className="w-8 h-8 rounded-[8px] bg-[#F26B21] flex items-center justify-center text-white shrink-0">
                  <span className="material-symbols-outlined text-lg">content_cut</span>
                </div>
                <span className="text-xl text-[#1B1B1B] font-bold">Raapid Barbershop</span>
              </div>
              <p className="text-xs sm:text-sm text-[#5C5C5C] max-w-sm mb-4">
                Portal resmi rekrutmen, penjadwalan shift harian, absensi, dan payroll langsung mitra capster Raapid Barbershop.
              </p>
            </div>

            <div>
              <h4 className="text-sm text-[#1B1B1B] font-bold mb-3.5">Portal Capster</h4>
              <ul className="space-y-2.5 text-xs text-[#5C5C5C]">
                <li>
                  <Link className="hover:text-[#F26B21] transition-colors" href="/register">
                    Daftar Jadi Capster Raapid
                  </Link>
                </li>
                <li>
                  <Link className="hover:text-[#F26B21] transition-colors" href="/login">
                    Masuk Portal Shift
                  </Link>
                </li>
                <li>
                  <a className="hover:text-[#F26B21] transition-colors" href="#katalog-capster">
                    Tim Capster Aktif
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="text-sm text-[#1B1B1B] font-bold mb-3.5">Informasi</h4>
              <ul className="space-y-2.5 text-xs text-[#5C5C5C]">
                <li>
                  <a className="hover:text-[#F26B21] transition-colors" href="#skema-outsourcing">
                    Skema Shift
                  </a>
                </li>
                <li>
                  <a className="hover:text-[#F26B21] transition-colors" href="#cara-kerja">
                    Alur Kerja
                  </a>
                </li>
                <li>
                  <a className="hover:text-[#F26B21] transition-colors" href="#keunggulan">
                    Keunggulan
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-6 border-t border-[#E6DFD3] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#5C5C5C]">
            <span>© 2026 Raapid Barbershop — Portal Mitra Capster &amp; Jadwal Shift.</span>
            <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-6">
              <span>Zona Waktu WIB (Asia/Jakarta)</span>
            </div>
          </div>
        </div>
      </footer>
    </>
  );
}

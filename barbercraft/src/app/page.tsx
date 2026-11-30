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
        <section className="max-w-6xl mx-auto px-4 sm:px-6 md:px-8 pt-8 sm:pt-10 pb-12 sm:pb-16 animate-fade-in-up">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* Left Column (60%) */}
            <div className="lg:col-span-7 flex flex-col justify-center">
              <h1 className="text-3xl sm:text-4xl md:text-5xl font-extrabold text-[#1B1B1B] leading-[1.2] sm:leading-[1.15] tracking-tight">
                Outsourcing Capster Handal untuk Barbershop Anda.
              </h1>
              <p className="text-sm sm:text-base text-[#5C5C5C] font-medium mt-4 sm:mt-5 max-w-xl leading-relaxed">
                Kami melatih, menguji, dan menempatkan capster profesional langsung ke barbershop Anda.
                Tersedia untuk pengganti shift harian, kontrak bulanan, hingga tim ekspansi cabang baru tanpa pusing rekrutmen.
              </p>

              {/* Buttons */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 sm:gap-3.5 mt-6 sm:mt-8">
                <a
                  className="bg-[#F26B21] hover:bg-[#D85812] hover:shadow-lg hover:shadow-[#F26B21]/20 active:scale-95 text-white font-bold py-3.5 px-6 sm:px-8 rounded-[10px] text-sm sm:text-base text-center transition-all duration-200 inline-flex justify-center items-center gap-2"
                  href="#katalog-capster"
                >
                  <span className="material-symbols-outlined text-lg sm:text-xl">person_search</span>
                  <span>Pilih Capster Siap Kerja</span>
                </a>
                <a
                  className="bg-white hover:bg-[#F7F2E8] hover:border-[#F26B21] hover:shadow-sm active:scale-95 text-[#1B1B1B] border border-[#1B1B1B] font-bold py-3.5 px-6 sm:px-8 rounded-[10px] text-sm sm:text-base text-center transition-all duration-200 inline-flex justify-center items-center gap-2"
                  href="#rekrut-sekarang"
                >
                  <span className="material-symbols-outlined text-lg sm:text-xl">support_agent</span>
                  <span>Konsultasi Kebutuhan</span>
                </a>
              </div>

              {/* Trust Badges */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6 mt-8 pt-6 border-t border-[#E6DFD3]">
                <div className="flex items-center gap-2 transition-transform duration-200 hover:translate-x-1">
                  <span className="material-symbols-outlined text-[#236B47]">verified_user</span>
                  <span className="text-xs sm:text-sm font-semibold text-[#1B1B1B]">100% Lulus Uji Standar BarberCraft</span>
                </div>
                <div className="flex items-center gap-2 transition-transform duration-200 hover:translate-x-1">
                  <span className="material-symbols-outlined text-[#236B47]">published_with_changes</span>
                  <span className="text-xs sm:text-sm font-semibold text-[#1B1B1B]">Garansi Ganti Capster 24 Jam</span>
                </div>
              </div>
            </div>

            {/* Right Column (40%) */}
            <div className="lg:col-span-5">
              <div className="relative w-full rounded-[12px] border border-[#E6DFD3] overflow-hidden bg-white shadow-sm hover:shadow-md transition-shadow duration-300 h-[280px] sm:h-[350px] lg:h-[400px] group">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  alt="BarberCraft Professional Outsource Capster"
                  className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                  src="https://images.unsplash.com/photo-1593702295094-aea22597af65?auto=format&fit=crop&w=1000&q=85"
                />
                <div className="absolute bottom-3 left-3 right-3 sm:bottom-4 sm:left-4 sm:right-4 bg-white/95 backdrop-blur-sm border border-[#E6DFD3] p-3 rounded-lg shadow-sm flex items-center justify-between transition-all duration-300 group-hover:border-[#F26B21]/40">
                  <div>
                    <span className="text-xs font-bold text-[#1B1B1B] block">Siap Penempatan Instan</span>
                    <span className="text-[10px] sm:text-[11px] text-[#5C5C5C]">Wilayah Jabodetabek & sekitarnya</span>
                  </div>
                  <span className="bg-[#E7EFEA] text-[#0F5C3A] text-[11px] sm:text-xs font-bold px-2 sm:px-2.5 py-1 rounded-md shrink-0">
                    25+ Siap Tugaskan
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

        {/* TIGA SKEMA OUTSOURCING */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 md:px-8 py-10 sm:py-12" id="skema-outsourcing">
          <div className="mb-6 sm:mb-8">
            <h2 className="text-[24px] sm:text-[28px] md:text-[30px] font-bold text-[#1B1B1B]">
              Skema Outsourcing yang Fleksibel
            </h2>
            <p className="text-xs sm:text-sm text-[#5C5C5C] mt-1">
              Sesuaikan dengan situasi barbershop Anda: darurat capster cuti, jam sibuk akhir pekan, atau ekspansi.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Skema 1 */}
            <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-6 shadow-sm flex flex-col justify-between hover:border-[#F26B21]/60 transition-all duration-300 hover:-translate-y-1 hover:shadow-md group">
              <div>
                <div className="w-12 h-12 rounded-[10px] bg-[#FFF9F0] border border-[#E6DFD3] flex items-center justify-center text-[#F26B21] mb-5 transition-transform duration-300 group-hover:scale-110">
                  <span className="material-symbols-outlined text-2xl">schedule</span>
                </div>
                <h3 className="text-xl font-bold text-[#1B1B1B] mb-2 group-hover:text-[#F26B21] transition-colors">Shift Harian &amp; Pengganti</h3>
                <p className="text-sm text-[#5C5C5C] leading-relaxed">
                  Solusi cepat saat capster Anda mendadak sakit atau libur. Penempatan 1-7 hari tanpa komitmen panjang.
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-[#E6DFD3]">
                <a
                  className="text-[#F26B21] font-semibold text-sm inline-flex items-center gap-1 hover:underline transition-transform duration-200 hover:translate-x-1"
                  href="#rekrut-sekarang"
                >
                  <span>Minta capster harian</span>
                  <span className="material-symbols-outlined text-base">arrow_forward</span>
                </a>
              </div>
            </div>

            {/* Skema 2 */}
            <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-6 shadow-sm flex flex-col justify-between hover:border-[#F26B21]/60 transition-all duration-300 hover:-translate-y-1 hover:shadow-md group">
              <div>
                <div className="w-12 h-12 rounded-[10px] bg-[#FFF9F0] border border-[#E6DFD3] flex items-center justify-center text-[#F26B21] mb-5 transition-transform duration-300 group-hover:scale-110">
                  <span className="material-symbols-outlined text-2xl">contract</span>
                </div>
                <h3 className="text-xl font-bold text-[#1B1B1B] mb-2 group-hover:text-[#F26B21] transition-colors">Kontrak Dedicated (3-12 Bulan)</h3>
                <p className="text-sm text-[#5C5C5C] leading-relaxed">
                  Penempatan capster tetap untuk gerai Anda. Urusan payroll, BPJS, evaluasi kinerja, dan pengganti saat cuti kami yang tanggung.
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-[#E6DFD3]">
                <a
                  className="text-[#F26B21] font-semibold text-sm inline-flex items-center gap-1 hover:underline transition-transform duration-200 hover:translate-x-1"
                  href="#rekrut-sekarang"
                >
                  <span>Konsultasi kontrak</span>
                  <span className="material-symbols-outlined text-base">arrow_forward</span>
                </a>
              </div>
            </div>

            {/* Skema 3 */}
            <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-6 shadow-sm flex flex-col justify-between hover:border-[#F26B21]/60 transition-all duration-300 hover:-translate-y-1 hover:shadow-md group">
              <div>
                <div className="w-12 h-12 rounded-[10px] bg-[#FFF9F0] border border-[#E6DFD3] flex items-center justify-center text-[#F26B21] mb-5 transition-transform duration-300 group-hover:scale-110">
                  <span className="material-symbols-outlined text-2xl">storefront</span>
                </div>
                <h3 className="text-xl font-bold text-[#1B1B1B] mb-2 group-hover:text-[#F26B21] transition-colors">Paket Cabang Baru &amp; Event</h3>
                <p className="text-sm text-[#5C5C5C] leading-relaxed">
                  Buka cabang baru tanpa hambatan SDM. Kami sediakan 2-5 capster sekaligus lengkap dengan pelatihan SOP brand Anda.
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-[#E6DFD3]">
                <a
                  className="text-[#F26B21] font-semibold text-sm inline-flex items-center gap-1 hover:underline transition-transform duration-200 hover:translate-x-1"
                  href="#rekrut-sekarang"
                >
                  <span>Pelajari paket cabang</span>
                  <span className="material-symbols-outlined text-base">arrow_forward</span>
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* CARA KERJA OUTSOURCING */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 md:px-8 py-10 sm:py-12" id="cara-kerja">
          <div className="mb-6 sm:mb-8">
            <h2 className="text-[24px] sm:text-[28px] md:text-[30px] font-bold text-[#1B1B1B]">Alur Kerja Sama</h2>
            <p className="text-xs sm:text-sm text-[#5C5C5C] mt-1">
              Mudah dan cepat, dari request hingga capster siap melayani pelanggan barbershop Anda.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Step 1 */}
            <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5 shadow-sm relative transition-all duration-300 hover:shadow-md hover:-translate-y-1 hover:border-[#F26B21]/50 group">
              <div className="w-8 h-8 rounded-full bg-[#1B1B1B] text-white flex items-center justify-center font-bold text-sm mb-4 transition-transform duration-300 group-hover:scale-110 group-hover:bg-[#F26B21]">
                1
              </div>
              <h4 className="text-base font-bold text-[#1B1B1B] mb-1.5">
                Ajukan Kebutuhan Anda
              </h4>
              <p className="text-xs text-[#5C5C5C]">
                Pilih profil capster atau tentukan kriteria skill, jumlah kursi, lokasi, dan durasi kerja yang diinginkan.
              </p>
            </div>

            {/* Step 2 */}
            <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5 shadow-sm relative transition-all duration-300 hover:shadow-md hover:-translate-y-1 hover:border-[#F26B21]/50 group">
              <div className="w-8 h-8 rounded-full bg-[#1B1B1B] text-white flex items-center justify-center font-bold text-sm mb-4 transition-transform duration-300 group-hover:scale-110 group-hover:bg-[#F26B21]">
                2
              </div>
              <h4 className="text-base font-bold text-[#1B1B1B] mb-1.5">Pencocokan &amp; Briefing SOP</h4>
              <p className="text-xs text-[#5C5C5C]">
                Kami siapkan capster terbaik dan memberikan pembekalan sesuai SOP serta standard operasional barbershop Anda.
              </p>
            </div>

            {/* Step 3 */}
            <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5 shadow-sm relative transition-all duration-300 hover:shadow-md hover:-translate-y-1 hover:border-[#F26B21]/50 group">
              <div className="w-8 h-8 rounded-full bg-[#1B1B1B] text-white flex items-center justify-center font-bold text-sm mb-4 transition-transform duration-300 group-hover:scale-110 group-hover:bg-[#F26B21]">
                3
              </div>
              <h4 className="text-base font-bold text-[#1B1B1B] mb-1.5">Penempatan &amp; Tugas</h4>
              <p className="text-xs text-[#5C5C5C]">
                Capster datang tepat waktu dengan seragam rapi, peralatan lengkap, dan siap memangkas pelanggan Anda.
              </p>
            </div>

            {/* Step 4 */}
            <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5 shadow-sm relative transition-all duration-300 hover:shadow-md hover:-translate-y-1 hover:border-[#F26B21]/50 group">
              <div className="w-8 h-8 rounded-full bg-[#F26B21] text-white flex items-center justify-center font-bold text-sm mb-4 transition-transform duration-300 group-hover:scale-110">
                4
              </div>
              <h4 className="text-base font-bold text-[#1B1B1B] mb-1.5">
                Monitoring &amp; Garansi
              </h4>
              <p className="text-xs text-[#5C5C5C]">
                Evaluasi kinerja berkala. Jika ada ketidakcocokan, kami sediakan capster pengganti secara instan tanpa biaya tambahan.
              </p>
            </div>
          </div>
        </section>

        {/* KEUNGGULAN OUTSOURCING DENGAN KAMI */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 md:px-8 py-10 sm:py-12" id="keunggulan">
          <div className="mb-6 sm:mb-8">
            <h2 className="text-[24px] sm:text-[28px] md:text-[30px] font-bold text-[#1B1B1B]">
              Kenapa Memilih Outsourcing BarberCraft?
            </h2>
            <p className="text-xs sm:text-sm text-[#5C5C5C] mt-1">
              Fokus kembangkan bisnis Anda, biar urusan rekrutmen dan manajemen capster kami yang kelola.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {/* Feature 1 */}
            <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5 sm:p-6 shadow-sm transition-all duration-300 hover:shadow-md hover:-translate-y-1 hover:border-[#236B47]/40 group">
              <div className="w-10 h-10 rounded-lg bg-[#E7EFEA] text-[#0F5C3A] flex items-center justify-center mb-4 transition-transform duration-300 group-hover:scale-110">
                <span className="material-symbols-outlined text-2xl">verified</span>
              </div>
              <h3 className="text-base font-bold text-[#1B1B1B] mb-2">Teruji &amp; Tersertifikasi</h3>
              <p className="text-xs text-[#5C5C5C]">
                Semua capster melewati tes potong langsung, uji kerapian, dan pelatihan etika pelayanan pelanggan standar tinggi.
              </p>
            </div>

            {/* Feature 2 */}
            <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5 sm:p-6 shadow-sm transition-all duration-300 hover:shadow-md hover:-translate-y-1 hover:border-[#F26B21]/50 group">
              <div className="w-10 h-10 rounded-lg bg-[#FFF9F0] text-[#F26B21] flex items-center justify-center mb-4 transition-transform duration-300 group-hover:scale-110">
                <span className="material-symbols-outlined text-2xl">published_with_changes</span>
              </div>
              <h3 className="text-base font-bold text-[#1B1B1B] mb-2">Garansi Pengganti Cepat</h3>
              <p className="text-xs text-[#5C5C5C]">
                Jika capster berhalangan atau kurang cocok, tim backup kami siap menggantikan dalam waktu kurang dari 24 jam.
              </p>
            </div>

            {/* Feature 3 */}
            <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5 sm:p-6 shadow-sm transition-all duration-300 hover:shadow-md hover:-translate-y-1 hover:border-[#1B1B1B]/40 group">
              <div className="w-10 h-10 rounded-lg bg-[#FFF9F0] text-[#1B1B1B] flex items-center justify-center mb-4 transition-transform duration-300 group-hover:scale-110">
                <span className="material-symbols-outlined text-2xl">receipt_long</span>
              </div>
              <h3 className="text-base font-bold text-[#1B1B1B] mb-2">Bebas Beban Administrasi</h3>
              <p className="text-xs text-[#5C5C5C]">
                Tak perlu repot urus kontrak kerja rumit, BPJS, atau pesangon. Semua tagihan transparan dalam satu invoice bulanan.
              </p>
            </div>

            {/* Feature 4 */}
            <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5 sm:p-6 shadow-sm transition-all duration-300 hover:shadow-md hover:-translate-y-1 hover:border-[#236B47]/40 group">
              <div className="w-10 h-10 rounded-lg bg-[#E7EFEA] text-[#0F5C3A] flex items-center justify-center mb-4 transition-transform duration-300 group-hover:scale-110">
                <span className="material-symbols-outlined text-2xl">trending_up</span>
              </div>
              <h3 className="text-base font-bold text-[#1B1B1B] mb-2">Skalabilitas Bisnis</h3>
              <p className="text-xs text-[#5C5C5C]">
                Tambah atau kurangi jumlah capster kapan saja sesuai kapasitas barbershop tanpa risiko operasional berlebih.
              </p>
            </div>
          </div>
        </section>

        {/* BAGI OWNER BARBERSHOP vs CALON CAPSTER */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 md:px-8 py-10 sm:py-12">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Kolom Barbershop */}
            <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-6 sm:p-8 shadow-sm flex flex-col justify-between transition-all duration-300 hover:shadow-lg hover:-translate-y-1 hover:border-[#F26B21]/50 group">
              <div>
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 rounded-lg bg-[#FFF1E6] flex items-center justify-center text-[#F26B21] transition-transform duration-300 group-hover:scale-110">
                    <span className="material-symbols-outlined text-2xl">store</span>
                  </div>
                  <h3 className="text-2xl sm:text-[28px] font-bold text-[#1B1B1B]">Untuk Pemilik Barbershop</h3>
                </div>
                <p className="text-xs sm:text-sm text-[#5C5C5C] mb-6">
                  Atasi masalah turn-over capster tinggi dan kursi kosong. Dapatkan tenaga kerja siap pakai dengan skill terjamin.
                </p>
                <ul className="space-y-3.5 mb-8">
                  <li className="flex items-start gap-3">
                    <span className="material-symbols-outlined text-[#0F5C3A] text-lg mt-0.5 shrink-0">
                      check_circle
                    </span>
                    <span className="text-xs sm:text-sm text-[#1B1B1B]">
                      Capster telah lulus kurasi skill teknik potongan &amp; grooming
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="material-symbols-outlined text-[#0F5C3A] text-lg mt-0.5 shrink-0">
                      check_circle
                    </span>
                    <span className="text-xs sm:text-sm text-[#1B1B1B]">
                      Garansi penggantian instan jika kinerja capster tidak memuaskan
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="material-symbols-outlined text-[#0F5C3A] text-lg mt-0.5 shrink-0">
                      check_circle
                    </span>
                    <span className="text-xs sm:text-sm text-[#1B1B1B]">
                      Pilihan penempatan fleksibel: harian, mingguan, atau kontrak tahunan
                    </span>
                  </li>
                </ul>
              </div>
              <Link
                className="bg-[#F26B21] hover:bg-[#D85812] active:scale-95 text-white font-bold py-3.5 px-6 rounded-[10px] text-center transition-all duration-200 inline-block w-full text-sm sm:text-base shadow-sm hover:shadow-md hover:shadow-[#F26B21]/20"
                href="/login"
              >
                Minta Penempatan Capster
              </Link>
            </div>

            {/* Kolom Capster Ingin Bergabung */}
            <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-6 sm:p-8 shadow-sm flex flex-col justify-between transition-all duration-300 hover:shadow-lg hover:-translate-y-1 hover:border-[#1B1B1B]/40 group" id="gabung-tim">
              <div>
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 rounded-lg bg-[#F5F2EC] flex items-center justify-center text-[#1B1B1B] transition-transform duration-300 group-hover:scale-110">
                    <span className="material-symbols-outlined text-2xl">badge</span>
                  </div>
                  <h3 className="text-2xl sm:text-[28px] font-bold text-[#1B1B1B]">Untuk Capster (Karier)</h3>
                </div>
                <p className="text-xs sm:text-sm text-[#5C5C5C] mb-6">
                  Bergabunglah sebagai capster resmi BarberCraft. Dapatkan kepastian penempatan kerja, jenjang karier, dan penghasilan stabil.
                </p>
                <ul className="space-y-3.5 mb-8">
                  <li className="flex items-start gap-3">
                    <span className="material-symbols-outlined text-[#0F5C3A] text-lg mt-0.5 shrink-0">
                      check_circle
                    </span>
                    <span className="text-xs sm:text-sm text-[#1B1B1B]">
                      Penempatan kerja berkelanjutan di barbershop ternama
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="material-symbols-outlined text-[#0F5C3A] text-lg mt-0.5 shrink-0">
                      check_circle
                    </span>
                    <span className="text-xs sm:text-sm text-[#1B1B1B]">
                      Pendapatan pokok, insentif potongan, dan jaminan perlindungan kerja
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="material-symbols-outlined text-[#0F5C3A] text-lg mt-0.5 shrink-0">
                      check_circle
                    </span>
                    <span className="text-xs sm:text-sm text-[#1B1B1B]">
                      Pelatihan berkala &amp; sertifikasi keahlian barber profesional
                    </span>
                  </li>
                </ul>
              </div>
              <Link
                className="bg-white hover:bg-[#F7F2E8] hover:border-[#F26B21] active:scale-95 text-[#1B1B1B] border border-[#1B1B1B] font-bold py-3.5 px-6 rounded-[10px] text-center transition-all duration-200 inline-block w-full text-sm sm:text-base shadow-sm hover:shadow"
                href="/login"
              >
                Lamar Jadi Capster BarberCraft
              </Link>
            </div>
          </div>
        </section>

        {/* ANGKA & PENCAPAIAN */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 md:px-8 py-6 sm:py-8">
          <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5 sm:p-6 shadow-sm">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6 text-center divide-y md:divide-y-0 md:divide-x divide-[#E6DFD3]">
              <div className="pt-2 md:pt-0">
                <span className="text-2xl sm:text-3xl md:text-4xl text-[#1B1B1B] font-extrabold block">
                  -
                </span>
                <span className="text-xs sm:text-sm text-[#5C5C5C] mt-1 block">Capster Terlatih Aktif</span>
              </div>
              <div className="pt-2 md:pt-0">
                <span className="text-2xl sm:text-3xl md:text-4xl text-[#1B1B1B] font-extrabold block">
                  -
                </span>
                <span className="text-xs sm:text-sm text-[#5C5C5C] mt-1 block">Mitra Barbershop</span>
              </div>
              <div className="pt-4 md:pt-0">
                <span className="text-2xl sm:text-3xl md:text-4xl text-[#1B1B1B] font-extrabold block">
                  -
                </span>
                <span className="text-xs sm:text-sm text-[#5C5C5C] mt-1 block">Tingkat Retensi Klien</span>
              </div>
              <div className="pt-4 md:pt-0">
                <div className="inline-flex items-center justify-center gap-1">
                  <span className="text-2xl sm:text-3xl md:text-4xl text-[#1B1B1B] font-extrabold">-</span>
                </div>
                <span className="text-xs sm:text-sm text-[#5C5C5C] mt-1 block">Rating Kepuasan Barbershop</span>
              </div>
            </div>
          </div>
        </section>

        {/* FINAL CTA */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 md:px-8 py-8 sm:py-10 mb-8" id="rekrut-sekarang">
          <div className="bg-[#FFF1E6] border border-[#F26B21]/30 rounded-[12px] p-6 sm:p-10 md:p-12 text-center shadow-sm">
            <h2 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-[#1B1B1B] tracking-tight">
              Butuh Capster Cepat &amp; Terpercaya Hari Ini?
            </h2>
            <p className="text-sm sm:text-base text-[#5C5C5C] font-medium mt-3 max-w-xl mx-auto leading-relaxed">
              Hubungi tim kami sekarang. Beritahu kebutuhan barbershop Anda, dan kami siapkan tenaga capster profesional siap kerja.
            </p>
            <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
              <a
                className="w-full sm:w-auto bg-[#F26B21] hover:bg-[#D85812] active:scale-95 text-white px-6 sm:px-8 py-3.5 rounded-[10px] font-bold text-sm sm:text-base inline-flex items-center justify-center gap-2 transition-all duration-150 shadow-none"
                href="https://wa.me/"
                target="_blank"
                rel="noreferrer"
              >
                <span className="material-symbols-outlined text-xl">chat</span>
                <span>Hubungi via WhatsApp</span>
              </a>
              <a
                className="w-full sm:w-auto bg-white hover:bg-[#F7F2E8] active:scale-95 text-[#1B1B1B] border border-[#1B1B1B] px-6 sm:px-8 py-3.5 rounded-[10px] font-bold text-sm sm:text-base inline-flex items-center justify-center gap-2 transition-all duration-150"
                href="#katalog-capster"
              >
                <span>Lihat Profil Capster</span>
              </a>
            </div>
          </div>
        </section>
      </main>

      {/* FOOTER */}
      <footer className="w-full bg-[#f6f3f2] border-t border-[#E6DFD3] mt-8">
        <div className="w-full px-4 sm:px-6 md:px-8 py-10 sm:py-12 max-w-6xl mx-auto flex flex-col gap-8 sm:gap-10">
          {/* Columns Footer Content */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-8">
            {/* Brand Info */}
            <div className="sm:col-span-2">
              <div className="flex items-center gap-2 mb-3">
                <div className="w-8 h-8 rounded-lg bg-[#F26B21] flex items-center justify-center text-white shrink-0">
                  <span className="material-symbols-outlined text-lg">content_cut</span>
                </div>
                <span className="text-xl text-[#1B1B1B] font-bold">BarberCraft</span>
              </div>
              <p className="text-xs sm:text-sm text-[#5C5C5C] max-w-sm mb-4">
                Agensi outsourcing dan penyedia tenaga kerja capster profesional terpercaya untuk barbershop di Indonesia.
              </p>
            </div>

            {/* Kolom 1: Layanan */}
            <div>
              <h4 className="text-sm text-[#1B1B1B] font-bold mb-3.5">Layanan</h4>
              <ul className="space-y-2.5 text-xs text-[#5C5C5C]">
                <li>
                  <a className="hover:text-[#F26B21] transition-colors" href="#skema-outsourcing">
                    Penempatan Harian
                  </a>
                </li>
                <li>
                  <a className="hover:text-[#F26B21] transition-colors" href="#skema-outsourcing">
                    Kontrak Dedicated
                  </a>
                </li>
                <li>
                  <a className="hover:text-[#F26B21] transition-colors" href="#skema-outsourcing">
                    Tim Buka Cabang Baru
                  </a>
                </li>
                <li>
                  <a className="hover:text-[#F26B21] transition-colors" href="#skema-outsourcing">
                    Event &amp; Grooming Show
                  </a>
                </li>
              </ul>
            </div>

            {/* Kolom 2: Perusahaan */}
            <div>
              <h4 className="text-sm text-[#1B1B1B] font-bold mb-3.5">Perusahaan</h4>
              <ul className="space-y-2.5 text-xs text-[#5C5C5C]">
                <li>
                  <a className="hover:text-[#F26B21] transition-colors" href="#tentang">
                    Tentang Kami
                  </a>
                </li>
                <li>
                  <a className="hover:text-[#F26B21] transition-colors" href="#gabung-tim">
                    Rekrutmen Capster
                  </a>
                </li>
                <li>
                  <a className="hover:text-[#F26B21] transition-colors" href="#akademi">
                    BarberCraft Academy
                  </a>
                </li>
                <li>
                  <a className="hover:text-[#F26B21] transition-colors" href="#kontak">
                    Hubungi Kami
                  </a>
                </li>
              </ul>
            </div>

            {/* Kolom 3: Bantuan & Legal */}
            <div>
              <h4 className="text-sm text-[#1B1B1B] font-bold mb-3.5">Bantuan &amp; Legal</h4>
              <ul className="space-y-2.5 text-xs text-[#5C5C5C]">
                <li>
                  <a className="hover:text-[#F26B21] transition-colors" href="#faq">
                    Tanya Jawab (FAQ)
                  </a>
                </li>
                <li>
                  <a className="hover:text-[#F26B21] transition-colors" href="#garansi">
                    Kebijakan Garansi
                  </a>
                </li>
                <li>
                  <a className="hover:text-[#F26B21] transition-colors" href="#syarat">
                    Perjanjian Layanan
                  </a>
                </li>
                <li>
                  <a className="hover:text-[#F26B21] transition-colors" href="#privasi">
                    Kebijakan Privasi
                  </a>
                </li>
              </ul>
            </div>
          </div>

          {/* Footer Bottom Row */}
          <div className="pt-6 border-t border-[#E6DFD3] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#5C5C5C]">
            <span>© 2026 BarberCraft - Capster Outsourcing Agency.</span>
            <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-6">
              <a className="hover:text-[#1B1B1B] transition-colors" href="#kebijakan">
                Privasi
              </a>
              <a className="hover:text-[#1B1B1B] transition-colors" href="#syarat">
                Syarat &amp; Ketentuan
              </a>
              <a className="hover:text-[#1B1B1B] transition-colors" href="#sop">
                Standar SOP
              </a>
            </div>
          </div>
        </div>
      </footer>
    </>
  );
}

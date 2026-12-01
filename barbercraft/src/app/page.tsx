import React from "react";
import Link from "next/link";
import { LandingNavbar } from "@/components/navigation/LandingNavbar";
import { copy } from "@/lib/copy";
import { getInitials } from "@/lib/format";
import { prisma } from "@/lib/prisma";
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

function getStandardIconBoxClass(accent: "green" | "orange" | "neutral") {
  if (accent === "green") {
    return "border-[#0F5C3A] bg-[#FFF9F0] text-[#0F5C3A]";
  }
  if (accent === "orange") {
    return "border-[#F26B21] bg-[#FFF9F0] text-[#F26B21]";
  }
  return "border-[#E6DFD3] bg-[#FFF9F0] text-[#1B1B1B]";
}

export default async function Home() {
  const [featuredCapsters, branches] = await Promise.all([
    getTopFeaturedCapsters(6).catch(() => []),
    prisma.barberProfile
      .findMany({
        where: {
          user: {
            suspendedAt: null,
          },
        },
        select: {
          id: true,
          shopName: true,
          address: true,
          city: true,
          chairCount: true,
          openTime: true,
          closeTime: true,
        },
        orderBy: {
          createdAt: "asc",
        },
        take: 6,
      })
      .catch(() => []),
  ]);

  return (
    <>
      <LandingNavbar />

      {/* MAIN CANVAS */}
      <main className="w-full flex-grow">
        {/* HERO SECTION */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 md:px-8 pt-8 sm:pt-12 pb-12 sm:pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* Left Column (60%) */}
            <div className="lg:col-span-7 flex flex-col justify-center">
              <span className="inline-block w-fit text-xs font-bold uppercase tracking-wider text-[#F26B21] border border-[#E6DFD3] bg-white px-3 py-1 rounded-[6px] mb-4">
                {copy.landing.heroBadge}
              </span>
              <h1 className="text-3xl sm:text-4xl md:text-5xl font-extrabold text-[#1B1B1B] leading-[1.2] sm:leading-[1.15] tracking-tight">
                {copy.landing.heroTitle}
              </h1>
              <p className="text-sm sm:text-base text-[#5C5C5C] font-medium mt-4 sm:mt-5 max-w-xl leading-relaxed">
                {copy.landing.heroSubtitle}
              </p>

              {/* Buttons */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 sm:gap-3.5 mt-6 sm:mt-8">
                <a
                  className="bg-[#F26B21] hover:bg-[#D85812] text-white font-bold py-3.5 px-6 sm:px-8 rounded-[10px] text-sm sm:text-base text-center transition-colors inline-flex justify-center items-center gap-2"
                  href="#layanan"
                >
                  <span className="material-symbols-outlined text-lg sm:text-xl">content_cut</span>
                  <span>{copy.landing.heroPrimaryCta}</span>
                </a>
                <a
                  className="bg-white hover:bg-[#FFF9F0] text-[#1B1B1B] border border-[#1B1B1B] font-bold py-3.5 px-6 sm:px-8 rounded-[10px] text-sm sm:text-base text-center transition-colors inline-flex justify-center items-center gap-2"
                  href="#lokasi"
                >
                  <span className="material-symbols-outlined text-lg sm:text-xl">location_on</span>
                  <span>{copy.landing.heroSecondaryCta}</span>
                </a>
              </div>

              {/* Trust Strip */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-6 mt-8 pt-6 border-t border-[#E6DFD3]">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[#0F5C3A]">verified_user</span>
                  <span className="text-xs sm:text-sm font-semibold text-[#1B1B1B]">
                    {copy.landing.trustSterile}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[#0F5C3A]">workspace_premium</span>
                  <span className="text-xs sm:text-sm font-semibold text-[#1B1B1B]">
                    {copy.landing.trustVerifiedBarbers}
                  </span>
                </div>
              </div>
            </div>

            {/* Right Column (40%) */}
            <div className="lg:col-span-5">
              <div className="relative w-full rounded-[12px] border border-[#E6DFD3] overflow-hidden bg-white h-[280px] sm:h-[350px] lg:h-[410px]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  alt={copy.landing.heroImageAlt}
                  className="w-full h-full object-cover"
                  src="https://images.unsplash.com/photo-1593702295094-aea22597af65?auto=format&fit=crop&w=1000&q=85"
                />
                <div className="absolute bottom-3 left-3 right-3 sm:bottom-4 sm:left-4 sm:right-4 bg-white border border-[#E6DFD3] p-3 rounded-[10px] flex items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-bold text-[#1B1B1B] block">
                      {copy.landing.heroCardTitle}
                    </span>
                    <span className="text-[10px] sm:text-[11px] text-[#5C5C5C]">
                      {copy.landing.heroCardSubtitle}
                    </span>
                  </div>
                  <span className="border border-[#0F5C3A] bg-[#FFF9F0] text-[#0F5C3A] text-[11px] sm:text-xs font-bold px-2 sm:px-2.5 py-1 rounded-[6px] shrink-0">
                    {copy.landing.heroCardBadge}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* LAYANAN & PAKET CUKUR UNGGULAN */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 md:px-8 py-10 sm:py-12" id="layanan">
          <div className="mb-6 sm:mb-8">
            <h2 className="text-[24px] sm:text-[28px] md:text-[30px] leading-tight text-[#1B1B1B] font-bold mb-1.5">
              {copy.landing.servicesTitle}
            </h2>
            <p className="text-xs sm:text-sm text-[#5C5C5C] max-w-2xl">
              {copy.landing.servicesSubtitle}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            {copy.landing.services.map((service) => (
              <div
                key={service.title}
                className="bg-white border border-[#E6DFD3] rounded-[12px] p-6 flex flex-col justify-between hover:border-[#F26B21] transition-colors"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-4">
                    <div className="w-11 h-11 rounded-[10px] bg-[#FFF9F0] border border-[#E6DFD3] flex items-center justify-center text-[#F26B21] shrink-0">
                      <span className="material-symbols-outlined text-2xl">{service.icon}</span>
                    </div>
                    <span className="border border-[#E6DFD3] bg-[#FFF9F0] text-[#1B1B1B] text-[11px] font-bold px-2.5 py-1 rounded-[6px] shrink-0">
                      {service.duration}
                    </span>
                  </div>
                  <h3 className="text-lg sm:text-xl font-bold text-[#1B1B1B] mb-2">
                    {service.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#5C5C5C] leading-relaxed">
                    {service.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* STANDAR KUALITAS RAAPID BARBERSHOP */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 md:px-8 py-10 sm:py-12" id="keunggulan">
          <div className="mb-6 sm:mb-8">
            <h2 className="text-[24px] sm:text-[28px] md:text-[30px] font-bold text-[#1B1B1B] mb-1.5">
              {copy.landing.standardsTitle}
            </h2>
            <p className="text-xs sm:text-sm text-[#5C5C5C] max-w-2xl">
              {copy.landing.standardsSubtitle}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {copy.landing.standards.map((item) => (
              <div
                key={item.title}
                className="bg-white border border-[#E6DFD3] rounded-[12px] p-5 sm:p-6"
              >
                <div
                  className={`w-10 h-10 rounded-[8px] border flex items-center justify-center mb-4 ${getStandardIconBoxClass(
                    item.accent
                  )}`}
                >
                  <span className="material-symbols-outlined text-2xl">{item.icon}</span>
                </div>
                <h3 className="text-base font-bold text-[#1B1B1B] mb-2">{item.title}</h3>
                <p className="text-xs text-[#5C5C5C] leading-relaxed">{item.description}</p>
              </div>
            ))}
          </div>
        </section>

        {/* TIM BARBER RAAPID BARBERSHOP (Tanpa Tarif Shift & Tanpa Tombol Request Penempatan) */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 md:px-8 py-10 sm:py-12" id="tim-barber">
          <div className="mb-6 sm:mb-8">
            <h2 className="text-[24px] sm:text-[28px] md:text-[30px] leading-tight text-[#1B1B1B] font-bold mb-1.5">
              {copy.featuredCapsters.sectionTitle}
            </h2>
            <p className="text-xs sm:text-sm text-[#5C5C5C] max-w-2xl">
              {copy.featuredCapsters.sectionSubtitle}
            </p>
          </div>

          {featuredCapsters.length === 0 ? (
            <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-8 sm:p-10 text-center space-y-2.5">
              <div className="w-11 h-11 rounded-[10px] bg-[#FFF9F0] border border-[#E6DFD3] flex items-center justify-center text-[#F26B21] mx-auto mb-2">
                <span className="material-symbols-outlined text-2xl">groups</span>
              </div>
              <h3 className="text-base sm:text-lg font-bold text-[#1B1B1B]">
                {copy.featuredCapsters.emptyHeading}
              </h3>
              <p className="text-xs sm:text-sm text-[#5C5C5C] max-w-lg mx-auto leading-relaxed">
                {copy.featuredCapsters.emptySubtitle}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {featuredCapsters.map((capster) => (
                <div
                  key={capster.id}
                  className="bg-white border border-[#E6DFD3] rounded-[12px] p-5 flex flex-col justify-between"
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

                    <div className="my-4 pt-3 pb-3 border-y border-[#E6DFD3] space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[#5C5C5C]">
                          {copy.featuredCapsters.specialtyLabel}
                        </span>
                        <span className="text-xs text-[#1B1B1B] font-semibold">
                          {capster.city || copy.featuredCapsters.cityFallback}
                        </span>
                      </div>

                      {capster.skills.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          {capster.skills.slice(0, 4).map((skill) => (
                            <span
                              key={skill}
                              className="bg-[#FFF9F0] border border-[#E6DFD3] text-[#1B1B1B] text-xs font-semibold px-2.5 py-1 rounded-[6px]"
                            >
                              {skill}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#5C5C5C]">
                      {capster.averageRating !== null && (
                        <span className="font-bold text-[#1B1B1B]">
                          Rating {capster.averageRating.toFixed(1)} ({capster.totalReviews} ulasan)
                        </span>
                      )}
                      {capster.kycStatus === "VERIFIED" && (
                        <span className="text-[#0F5C3A] font-bold">
                          {capster.averageRating !== null ? "• " : ""}
                          {copy.kyc.verifiedBadge}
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
              ))}
            </div>
          )}
        </section>

        {/* LOKASI GERAI & JAM OPERASIONAL */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 md:px-8 py-10 sm:py-12" id="lokasi">
          <div className="mb-6 sm:mb-8">
            <h2 className="text-[24px] sm:text-[28px] md:text-[30px] font-bold text-[#1B1B1B] mb-1.5">
              {copy.landing.locationsTitle}
            </h2>
            <p className="text-xs sm:text-sm text-[#5C5C5C] max-w-2xl">
              {copy.landing.locationsSubtitle}
            </p>
          </div>

          {branches.length === 0 ? (
            <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-2 max-w-xl">
                <div className="flex items-center gap-2">
                  <span className="border border-[#0F5C3A] bg-[#FFF9F0] text-[#0F5C3A] text-[11px] font-bold px-2.5 py-0.5 rounded-[6px]">
                    {copy.landing.walkInBadge}
                  </span>
                  <span className="text-xs font-semibold text-[#5C5C5C]">
                    {copy.landing.defaultBranchCity}
                  </span>
                </div>
                <h3 className="text-lg sm:text-xl font-bold text-[#1B1B1B]">
                  {copy.landing.defaultBranchName}
                </h3>
                <p className="text-xs sm:text-sm text-[#5C5C5C] leading-relaxed">
                  {copy.landing.defaultBranchAddress}
                </p>
              </div>
              <div className="bg-[#FFF9F0] border border-[#E6DFD3] rounded-[10px] p-4 sm:px-6 sm:py-4 shrink-0">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#5C5C5C] block mb-1">
                  {copy.landing.hoursLabel}
                </span>
                <span className="text-sm sm:text-base font-extrabold text-[#1B1B1B] block">
                  {copy.landing.defaultHours}
                </span>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {branches.map((branch) => {
                const hoursText =
                  branch.openTime && branch.closeTime
                    ? `${branch.openTime} – ${branch.closeTime} WIB`
                    : copy.landing.defaultHours;

                return (
                  <div
                    key={branch.id}
                    className="bg-white border border-[#E6DFD3] rounded-[12px] p-6 flex flex-col justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3 mb-2">
                        <div>
                          <h3 className="text-lg font-bold text-[#1B1B1B]">{branch.shopName}</h3>
                          <span className="text-xs font-semibold text-[#F26B21]">
                            {branch.city}
                          </span>
                        </div>
                        <span className="border border-[#0F5C3A] bg-[#FFF9F0] text-[#0F5C3A] text-[11px] font-bold px-2.5 py-1 rounded-[6px] shrink-0">
                          {copy.landing.walkInBadge}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-[#5C5C5C] leading-relaxed mt-2">
                        {branch.address}
                      </p>
                    </div>

                    <div className="pt-4 border-t border-[#E6DFD3] flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-1.5 text-[#1B1B1B] font-bold">
                        <span className="material-symbols-outlined text-base text-[#F26B21]">
                          schedule
                        </span>
                        <span>{hoursText}</span>
                      </div>
                      <span className="text-[#5C5C5C] font-semibold">
                        {copy.landing.chairsCountLabel(branch.chairCount)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* KARIER & PORTAL INTERNAL (Subtle Bottom Section) */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 md:px-8 py-8 sm:py-10 mb-8" id="karier">
          <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-6 sm:p-8 md:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="max-w-2xl">
              <span className="inline-block text-[11px] font-bold uppercase tracking-wider text-[#F26B21] border border-[#E6DFD3] bg-[#FFF9F0] px-2.5 py-1 rounded-[6px] mb-3">
                {copy.landing.careerBadge}
              </span>
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#1B1B1B] tracking-tight">
                {copy.landing.careerTitle}
              </h2>
              <p className="text-xs sm:text-sm text-[#5C5C5C] font-medium mt-2 leading-relaxed">
                {copy.landing.careerSubtitle}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
              <Link
                className="bg-[#F26B21] hover:bg-[#D85812] text-white px-5 sm:px-6 py-3 rounded-[10px] font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-colors"
                href="/register"
              >
                <span className="material-symbols-outlined text-lg">badge</span>
                <span>{copy.landing.careerRegisterBtn}</span>
              </Link>
              <Link
                className="bg-white hover:bg-[#FFF9F0] text-[#1B1B1B] border border-[#1B1B1B] px-5 sm:px-6 py-3 rounded-[10px] font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-colors"
                href="/login"
              >
                <span className="material-symbols-outlined text-lg">login</span>
                <span>{copy.landing.careerPortalBtn}</span>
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
                <span className="text-xl text-[#1B1B1B] font-bold">{copy.brand}</span>
              </div>
              <p className="text-xs sm:text-sm text-[#5C5C5C] max-w-sm leading-relaxed">
                {copy.landing.footerDescription}
              </p>
            </div>

            <div>
              <h4 className="text-sm text-[#1B1B1B] font-bold mb-3.5">
                {copy.landing.footerMenuHeading}
              </h4>
              <ul className="space-y-2.5 text-xs text-[#5C5C5C]">
                <li>
                  <a className="hover:text-[#F26B21] transition-colors" href="#layanan">
                    {copy.landingNav.services}
                  </a>
                </li>
                <li>
                  <a className="hover:text-[#F26B21] transition-colors" href="#keunggulan">
                    {copy.landingNav.advantages}
                  </a>
                </li>
                <li>
                  <a className="hover:text-[#F26B21] transition-colors" href="#tim-barber">
                    {copy.landingNav.catalog}
                  </a>
                </li>
                <li>
                  <a className="hover:text-[#F26B21] transition-colors" href="#lokasi">
                    {copy.landingNav.locations}
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="text-sm text-[#1B1B1B] font-bold mb-3.5">
                {copy.landing.footerInternalHeading}
              </h4>
              <ul className="space-y-2.5 text-xs text-[#5C5C5C]">
                <li>
                  <Link className="hover:text-[#F26B21] transition-colors" href="/register">
                    {copy.landing.careerRegisterBtn}
                  </Link>
                </li>
                <li>
                  <Link className="hover:text-[#F26B21] transition-colors" href="/login">
                    {copy.landing.careerPortalBtn}
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-6 border-t border-[#E6DFD3] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#5C5C5C]">
            <span>{copy.landing.footerCopyright}</span>
            <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-6">
              <span>{copy.landing.footerTimezone}</span>
            </div>
          </div>
        </div>
      </footer>
    </>
  );
}

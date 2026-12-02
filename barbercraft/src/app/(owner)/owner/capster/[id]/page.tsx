import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, MessageSquare } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { resolveOwnerBranchContext } from "@/server/auth";
import { getCapsterPublicProfile } from "@/server/services/profiles";
import { DomainError } from "@/server/errors";
import { StarRatingDisplay } from "@/components/shared/StarRating";
import { SkillChip } from "@/components/shared/Chips";
import { OfferShiftModal, type InvitableShiftOption } from "@/components/owner/OfferShiftModal";
import { FavoriteCapsterButton } from "@/components/owner/FavoriteCapsterButton";
import { CapsterTierBadge, KycVerifiedBadge } from "@/components/shared/CapsterBadges";
import { getInvitableShiftsWithAvailability } from "@/server/services/offers";
import { formatDateId, formatWhatsAppLink, getInitials } from "@/lib/format";
import { copy } from "@/lib/copy";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function OwnerCapsterDetailPage({ params }: PageProps) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.suspendedAt) redirect("/ditangguhkan");
  if (user.role !== "OWNER" && user.role !== "ADMIN") {
    redirect("/capster");
  }

  const { id } = await params;
  const activeBranch = await resolveOwnerBranchContext(user);

  let profile;
  try {
    profile = await getCapsterPublicProfile(id, {
      userId: user.id,
      role: user.role,
      barberProfileId: activeBranch?.id ?? null,
    });
  } catch (err) {
    if (err instanceof DomainError && (err.code === "NOT_FOUND" || err.code === "FORBIDDEN")) {
      notFound();
    }
    throw err;
  }

  const waUrl = profile.whatsapp
    ? formatWhatsAppLink(profile.whatsapp, `Halo ${profile.name}, saya dari Raapid Barbershop.`)
    : null;

  const canOfferOrFavorite = Boolean(activeBranch) && profile.isProfileVisible;
  let invitableShifts: InvitableShiftOption[] = [];
  if (canOfferOrFavorite && activeBranch) {
    invitableShifts = await getInvitableShiftsWithAvailability({
      barberProfileId: activeBranch.id,
      capsterProfileId: profile.id,
    });
  }

  return (
    <div className="space-y-6">
      <Link
        href="/owner/capster"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5C5C5C] hover:text-[#1B1B1B]"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>{copy.publicProfile.backToDirectory}</span>
      </Link>

      {/* Header Profil Capster */}
      <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-full bg-[#FDE8D8] text-[#1B1B1B] border border-[#E6DFD3] flex items-center justify-center font-bold text-lg shrink-0 overflow-hidden">
            {profile.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={profile.avatarUrl}
                alt={profile.name}
                className="w-full h-full object-cover"
              />
            ) : (
              <span>{getInitials(profile.name)}</span>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold text-[#1B1B1B]">{profile.name}</h1>
              <CapsterTierBadge tier={profile.tier} />
              <KycVerifiedBadge kycStatus={profile.kycStatus} />
              {profile.isFavorite && (
                <span className="px-2.5 py-0.5 rounded-[6px] border border-[#F26B21] bg-[#FFF9F0] text-[#F26B21] text-[11px] font-bold">
                  {copy.favorites.favoriteBadge}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs text-[#5C5C5C]">
              <StarRatingDisplay
                rating={profile.averageRating}
                totalReviews={profile.totalReviews}
              />
              {profile.experienceYears !== null && (
                <>
                  <span>•</span>
                  <span>
                    {copy.publicProfile.experienceLabel}:{" "}
                    <strong className="text-[#1B1B1B]">
                      {profile.experienceYears} {copy.publicProfile.yearsSuffix}
                    </strong>
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:items-end gap-2">
          {canOfferOrFavorite && (
            <div className="flex flex-wrap items-center gap-2 sm:justify-end">
              <FavoriteCapsterButton
                capsterProfileId={profile.id}
                initialIsFavorite={profile.isFavorite}
              />
              <OfferShiftModal
                capsterProfileId={profile.id}
                availableShifts={invitableShifts}
              />
            </div>
          )}

          {waUrl ? (
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[8px] bg-[#0F5C3A] text-white text-xs font-bold hover:opacity-90 shrink-0"
            >
              <MessageSquare className="w-4 h-4" />
              <span>{copy.publicProfile.whatsappBtn}</span>
            </a>
          ) : (
            <p className="text-xs text-[#5C5C5C] max-w-xs sm:text-right">
              {copy.publicProfile.whatsappLockedNote}
            </p>
          )}
        </div>
      </div>

      {/* Ringkasan Statistik */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5">
          <p className="text-xs text-[#5C5C5C] font-medium">
            {copy.publicProfile.completedShiftsLabel}
          </p>
          <p className="text-2xl font-bold text-[#1B1B1B] mt-1">
            {profile.completedShiftsCount}
          </p>
        </div>

        <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5">
          <p className="text-xs text-[#5C5C5C] font-medium">
            {copy.publicProfile.attendanceLabel}
          </p>
          <p className="text-2xl font-bold text-[#1B1B1B] mt-1">
            {profile.attendanceRate !== null
              ? `${profile.attendanceRate}%`
              : copy.publicProfile.attendanceNotEnough}
          </p>
        </div>

        <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5">
          <p className="text-xs text-[#5C5C5C] font-medium">
            {copy.reliability.label}
          </p>
          <p className="text-2xl font-bold text-[#1B1B1B] mt-1">
            {profile.isNewPartner
              ? copy.reliability.newPartnerBadge
              : `${profile.reliabilityScore}%`}
          </p>
          {profile.avgResponseMinutes !== null && (
            <p className="text-[11px] text-[#5C5C5C] mt-1">
              {copy.reliability.avgResponseLabel(profile.avgResponseMinutes)}
            </p>
          )}
        </div>
      </div>

      {/* Keahlian */}
      <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-6 space-y-3">
        <h2 className="text-base font-bold text-[#1B1B1B]">
          {copy.publicProfile.skillsTitle}
        </h2>
        {profile.skills.length === 0 ? (
          <p className="text-xs text-[#5C5C5C]">-</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {profile.skills.map((skill) => (
              <SkillChip key={skill} label={skill} />
            ))}
          </div>
        )}
      </div>

      {/* Sertifikat (nama saja) & Portofolio (empty state Phase 14) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-6 space-y-3">
          <h2 className="text-base font-bold text-[#1B1B1B]">
            {copy.publicProfile.certificatesTitle}
          </h2>
          {profile.certificates.length === 0 ? (
            <p className="text-xs text-[#5C5C5C]">{copy.publicProfile.certificatesEmpty}</p>
          ) : (
            <ul className="list-disc list-inside space-y-1 text-sm text-[#1B1B1B]">
              {profile.certificates.map((cert) => (
                <li key={cert}>{cert}</li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-6 space-y-3">
          <h2 className="text-base font-bold text-[#1B1B1B]">
            {copy.publicProfile.portfolioTitle}
          </h2>
          {profile.portfolioUrls.length === 0 ? (
            <p className="text-xs text-[#5C5C5C]">{copy.publicProfile.portfolioEmpty}</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {profile.portfolioUrls.map((url) => (
                <div
                  key={url}
                  className="aspect-square rounded-[8px] overflow-hidden border border-[#E6DFD3] bg-[#FFF9F0]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={url}
                    alt={copy.publicProfile.portfolioTitle}
                    className="w-full h-full object-cover"
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 10 Ulasan Terbaru dari Barbershop */}
      <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-6 space-y-4">
        <h2 className="text-base font-bold text-[#1B1B1B] border-b border-[#E6DFD3] pb-2">
          {copy.publicProfile.reviewsTitle}
        </h2>

        {profile.reviews.length === 0 ? (
          <p className="text-sm text-[#5C5C5C]">{copy.publicProfile.reviewsEmpty}</p>
        ) : (
          <div className="divide-y divide-[#E6DFD3]">
            {profile.reviews.map((r) => (
              <div key={r.id} className="py-4 first:pt-0 last:pb-0 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <StarRatingDisplay rating={r.rating} />
                    <span className="text-xs font-bold text-[#1B1B1B]">{r.shopName}</span>
                    <span className="text-xs text-[#5C5C5C]">• {r.shiftTitle}</span>
                  </div>
                  <span className="text-xs text-[#5C5C5C]">{formatDateId(r.createdAt)}</span>
                </div>
                <p className="text-sm text-[#1B1B1B]">
                  {r.comment || copy.reviewsAboutMe.noComment}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}


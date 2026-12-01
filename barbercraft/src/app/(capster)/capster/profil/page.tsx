import { getCurrentUser } from "@/lib/auth";
import { CapsterProfileForm } from "@/components/forms/CapsterProfileForm";
import { VisibilityToggleCard } from "@/components/capster/VisibilityToggleCard";
import { AvailabilityScheduleCard } from "@/components/capster/AvailabilityScheduleCard";
import { PayoutAccountCard } from "@/components/capster/PayoutAccountCard";
import { KycVerificationCard } from "@/components/capster/KycVerificationCard";
import { CapsterTierBadge, KycVerifiedBadge } from "@/components/shared/CapsterBadges";
import { MediaUploader } from "@/components/shared/MediaUploader";
import { PushNotificationToggle } from "@/components/shared/PushNotificationToggle";
import { ReceivedReviewsSection } from "@/components/shared/ReceivedReviewsSection";
import { RevokeAllSessionsCard } from "@/components/shared/RevokeAllSessionsCard";
import { NEW_PARTNER_MIN_HISTORY } from "@/lib/matchmaking";
import { maskPayoutPhone } from "@/server/crypto";
import { getCapsterProfileSummary } from "@/lib/queries/capster";
import { getReceivedReviewsWithReportStatus } from "@/lib/queries/reviews";
import { listUserActiveMedia } from "@/server/services/media";
import { copy } from "@/lib/copy";
import { Star } from "lucide-react";

export default async function CapsterProfilePage() {
  const user = await getCurrentUser();

  let rating = 5.0;
  let completedShiftsCount = 0;

  if (user?.capsterProfile?.id) {
    const summary = await getCapsterProfileSummary(user.capsterProfile.id);
    rating = summary.rating;
    completedShiftsCount = summary.completedShiftsCount;
  }

  const [receivedReviews, mediaItems] = user
    ? await Promise.all([
        getReceivedReviewsWithReportStatus(user.id, "CAPSTER"),
        listUserActiveMedia(user.id),
      ])
    : [[], []];

  const avatarMedia = mediaItems.filter((m) => m.kind === "AVATAR");
  const portfolioMedia = mediaItems.filter((m) => m.kind === "PORTFOLIO");
  const certificateMedia = mediaItems.filter((m) => m.kind === "CERTIFICATE");

  const initialData = user?.capsterProfile ?? {
    whatsapp: "",
    experienceYears: 1,
    skills: ["Skin Fade", "Classic Cut"],
    dailyRate: 200000,
  };

  return (
    <div className="space-y-6">
      {/* Header Profile Summary */}
      <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-[#1B1B1B]">{user?.name ?? "Capster"}</h1>
            {user?.capsterProfile && (
              <>
                <CapsterTierBadge tier={user.capsterProfile.tier} />
                <KycVerifiedBadge kycStatus={user.capsterProfile.kycStatus} />
              </>
            )}
          </div>
          <div className="flex items-center gap-3 mt-1.5 text-xs text-[#5C5C5C]">
            <span className="font-semibold text-[#1B1B1B] inline-flex items-center gap-1">
              <Star className="w-3.5 h-3.5 fill-[#1B1B1B] text-[#1B1B1B]" />
              {rating} Rating
            </span>
            <span>•</span>
            <span>{completedShiftsCount} Shift Selesai</span>
            {user?.capsterProfile && (() => {
              const cp = user.capsterProfile;
              const totalHist =
                (cp.completedShiftsCount ?? 0) +
                (cp.noShowCount ?? 0) +
                (cp.lateCancelCount ?? 0);
              const isNew = totalHist < NEW_PARTNER_MIN_HISTORY;
              return (
                <>
                  <span>•</span>
                  <span className="font-bold text-[#0F5C3A]">
                    {isNew
                      ? copy.reliability.newPartnerBadge
                      : copy.reliability.scoreBadge(cp.reliabilityScore ?? 100)}
                  </span>
                </>
              );
            })()}
          </div>
        </div>
      </div>

      {/* Toggle Visibilitas Direktori, Web Push & Jadwal Ketersediaan */}
      {user?.capsterProfile && (
        <>
          <VisibilityToggleCard initialVisible={user.capsterProfile.isProfileVisible} />
          <KycVerificationCard
            initialStatus={user.capsterProfile.kycStatus}
            initialMediaId={user.capsterProfile.kycMediaId}
            initialRejectionReason={user.capsterProfile.kycRejectionReason}
            tier={user.capsterProfile.tier}
          />
          <PushNotificationToggle />
          <PayoutAccountCard
            initialChannel={user.capsterProfile.payoutChannel ?? null}
            initialAccountName={user.capsterProfile.payoutAccountName ?? null}
            initialMaskedPhone={
              user.capsterProfile.payoutPhoneLast4
                ? maskPayoutPhone("", user.capsterProfile.payoutPhoneLast4)
                : null
            }
          />
          <AvailabilityScheduleCard
            initialAvailableDays={user.capsterProfile.availableDays ?? [0, 1, 2, 3, 4, 5, 6]}
            initialBlackoutDates={user.capsterProfile.blackoutDates ?? []}
          />
        </>
      )}

      {/* Foto Profil */}
      {user && (
        <MediaUploader
          kind="AVATAR"
          title={copy.media.avatarTitle}
          hint={copy.media.avatarHint}
          maxItems={1}
          initialItems={avatarMedia}
        />
      )}

      {/* Main Profile Form */}
      <CapsterProfileForm
        initialData={initialData}
        userName={user?.name ?? ""}
        userEmail={user?.email ?? ""}
      />

      {/* Galeri Hasil Potong & Sertifikat Keahlian */}
      {user && (
        <div className="space-y-6">
          <MediaUploader
            kind="PORTFOLIO"
            title={copy.media.portfolioTitle}
            hint={copy.media.portfolioHint}
            emptyText={copy.media.portfolioEmpty}
            maxItems={8}
            initialItems={portfolioMedia}
            allowReorder
          />
          <MediaUploader
            kind="CERTIFICATE"
            title={copy.media.certificateTitle}
            hint={copy.media.certificateHint}
            emptyText={copy.media.certificateEmpty}
            maxItems={5}
            initialItems={certificateMedia}
          />
        </div>
      )}

      {/* Ulasan tentang Capster + tombol Laporkan Ulasan */}
      <ReceivedReviewsSection
        title={copy.reviewsAboutMe.capsterTitle}
        reviews={receivedReviews}
      />

      {user && <RevokeAllSessionsCard />}
    </div>
  );
}

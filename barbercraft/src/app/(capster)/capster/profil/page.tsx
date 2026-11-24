import { getCurrentUser } from "@/lib/auth";
import { CapsterProfileForm } from "@/components/forms/CapsterProfileForm";
import { VisibilityToggleCard } from "@/components/capster/VisibilityToggleCard";
import { AvailabilityScheduleCard } from "@/components/capster/AvailabilityScheduleCard";
import { MediaUploader } from "@/components/shared/MediaUploader";
import { ReceivedReviewsSection } from "@/components/shared/ReceivedReviewsSection";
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
          <h1 className="text-2xl font-bold text-[#1B1B1B]">{user?.name ?? "Capster"}</h1>
          <div className="flex items-center gap-3 mt-1.5 text-xs text-[#5C5C5C]">
            <span className="font-semibold text-[#1B1B1B] inline-flex items-center gap-1">
              <Star className="w-3.5 h-3.5 fill-[#1B1B1B] text-[#1B1B1B]" />
              {rating} Rating
            </span>
            <span>•</span>
            <span>{completedShiftsCount} Shift Selesai</span>
          </div>
        </div>
      </div>

      {/* Toggle Visibilitas Direktori & Jadwal Ketersediaan */}
      {user?.capsterProfile && (
        <>
          <VisibilityToggleCard initialVisible={user.capsterProfile.isProfileVisible} />
          <AvailabilityScheduleCard
            initialAvailableDays={user.capsterProfile.availableDays ?? [0, 1, 2, 3, 4, 5, 6]}
            initialBlackoutDates={user.capsterProfile.blackoutDates ?? []}
          />
        </>
      )}

      {/* Media: Avatar, Portofolio, dan Sertifikat */}
      {user && (
        <div className="space-y-6">
          <MediaUploader
            kind="AVATAR"
            title={copy.media.avatarTitle}
            hint={copy.media.avatarHint}
            maxItems={1}
            initialItems={avatarMedia}
          />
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

      {/* Main Profile Form */}
      <CapsterProfileForm
        initialData={initialData}
        userName={user?.name ?? ""}
        userEmail={user?.email ?? ""}
      />

      {/* Ulasan tentang Capster + tombol Laporkan Ulasan */}
      <ReceivedReviewsSection
        title={copy.reviewsAboutMe.capsterTitle}
        reviews={receivedReviews}
      />
    </div>
  );
}

import { getCurrentUser } from "@/lib/auth";
import { CapsterProfileForm } from "@/components/forms/CapsterProfileForm";
import { VisibilityToggleCard } from "@/components/capster/VisibilityToggleCard";
import { ReceivedReviewsSection } from "@/components/shared/ReceivedReviewsSection";
import { getCapsterProfileSummary } from "@/lib/queries/capster";
import { getReceivedReviewsWithReportStatus } from "@/lib/queries/reviews";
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

  const receivedReviews = user
    ? await getReceivedReviewsWithReportStatus(user.id, "CAPSTER")
    : [];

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

      {/* Toggle Visibilitas Direktori */}
      {user?.capsterProfile && (
        <VisibilityToggleCard initialVisible={user.capsterProfile.isProfileVisible} />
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

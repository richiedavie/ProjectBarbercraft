import { getCurrentUser } from "@/lib/auth";
import { resolveOwnerBranchContext } from "@/server/auth";
import { BarberProfileForm } from "@/components/forms/BarberProfileForm";
import { MediaUploader } from "@/components/shared/MediaUploader";
import { PushNotificationToggle } from "@/components/shared/PushNotificationToggle";
import { ReceivedReviewsSection } from "@/components/shared/ReceivedReviewsSection";
import { RevokeAllSessionsCard } from "@/components/shared/RevokeAllSessionsCard";
import { getReceivedReviewsWithReportStatus } from "@/lib/queries/reviews";
import { listUserActiveMedia } from "@/server/services/media";
import { copy } from "@/lib/copy";

export default async function OwnerBarbershopPage() {
  const user = await getCurrentUser();
  const activeBranch = await resolveOwnerBranchContext(user);
  const targetOwnerUserId = activeBranch?.userId ?? user?.id;

  const [receivedReviews, mediaItems] = targetOwnerUserId
    ? await Promise.all([
        getReceivedReviewsWithReportStatus(targetOwnerUserId, "OWNER"),
        listUserActiveMedia(user?.id ?? targetOwnerUserId),
      ])
    : [[], []];

  const avatarMedia = mediaItems.filter((m) => m.kind === "AVATAR");
  const shopPhotos = mediaItems.filter((m) => m.kind === "SHOP_PHOTO");

  const initialData = activeBranch ?? {
    shopName: "Raapid Barbershop",
    address: "",
    city: "",
    whatsapp: "",
    chairCount: 2,
    openTime: "09.00",
    closeTime: "21.00",
    openDays: [1, 2, 3, 4, 5, 6, 7],
    sop: "",
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-[#1B1B1B]">
        {copy.ownerBarbershop.title}
      </h1>

      <BarberProfileForm
        initialData={initialData}
        userEmail={user?.email ?? ""}
      />

      {user && <PushNotificationToggle />}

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
            kind="SHOP_PHOTO"
            title={copy.media.shopPhotoTitle}
            hint={copy.media.shopPhotoHint}
            emptyText={copy.media.shopPhotoEmpty}
            maxItems={5}
            initialItems={shopPhotos}
            allowReorder
          />
        </div>
      )}

      {/* Ulasan tentang Barbershop + tombol Laporkan Ulasan */}
      <ReceivedReviewsSection
        title={copy.reviewsAboutMe.ownerTitle}
        reviews={receivedReviews}
      />

      {user && <RevokeAllSessionsCard />}
    </div>
  );
}

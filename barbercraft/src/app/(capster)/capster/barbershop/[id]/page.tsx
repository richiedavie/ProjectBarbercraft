import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, MapPin, MessageSquare, Clock } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { getBarbershopPublicProfile } from "@/server/services/profiles";
import { DomainError } from "@/server/errors";
import { StarRatingDisplay } from "@/components/shared/StarRating";
import { LeafletMap } from "@/components/shared/LeafletMap";
import { formatDateId, formatWhatsAppLink } from "@/lib/format";
import { copy } from "@/lib/copy";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

const DAY_LABELS: Record<number, string> = {
  1: "Sen",
  2: "Sel",
  3: "Rab",
  4: "Kam",
  5: "Jum",
  6: "Sab",
  7: "Min",
};

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function CapsterBarbershopDetailPage({ params }: PageProps) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.suspendedAt) redirect("/ditangguhkan");
  if (user.role !== "CAPSTER" && user.role !== "ADMIN") {
    redirect("/owner");
  }

  const { id } = await params;

  let shop;
  try {
    shop = await getBarbershopPublicProfile(id, {
      userId: user.id,
      role: user.role,
    });
  } catch (err) {
    if (err instanceof DomainError && (err.code === "NOT_FOUND" || err.code === "FORBIDDEN")) {
      notFound();
    }
    throw err;
  }

  const waUrl = shop.whatsapp
    ? formatWhatsAppLink(shop.whatsapp, `Halo ${shop.shopName}, saya capster di BarberCraft.`)
    : null;

  const openDaysText = shop.openDays
    .map((d) => DAY_LABELS[d])
    .filter(Boolean)
    .join(", ");

  return (
    <div className="space-y-6">
      <Link
        href="/capster"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5C5C5C] hover:text-[#1B1B1B]"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>{copy.publicProfile.backToShifts}</span>
      </Link>

      {/* Header Profil Barbershop */}
      <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold text-[#1B1B1B]">{shop.shopName}</h1>
          <p className="text-xs text-[#5C5C5C] flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5 shrink-0" />
            <span>
              {shop.city} • {shop.address}
            </span>
          </p>
          <div className="pt-1">
            <StarRatingDisplay rating={shop.averageRating} totalReviews={shop.totalReviews} />
          </div>
        </div>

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

      {/* Info Operasional */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5">
          <p className="text-xs text-[#5C5C5C] font-medium">
            {copy.publicProfile.barbershopOpenHours}
          </p>
          <p className="text-sm font-bold text-[#1B1B1B] mt-1 inline-flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-[#5C5C5C]" />
            <span>
              {shop.openTime && shop.closeTime
                ? `${shop.openTime} - ${shop.closeTime}`
                : "Belum diatur"}
            </span>
          </p>
          {openDaysText && <p className="text-xs text-[#5C5C5C] mt-1">{openDaysText}</p>}
        </div>

        <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5">
          <p className="text-xs text-[#5C5C5C] font-medium">
            {copy.publicProfile.barbershopChairCount}
          </p>
          <p className="text-2xl font-bold text-[#1B1B1B] mt-1">{shop.chairCount}</p>
        </div>

        <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5">
          <p className="text-xs text-[#5C5C5C] font-medium">
            {copy.publicProfile.completedShiftsLabel}
          </p>
          <p className="text-2xl font-bold text-[#1B1B1B] mt-1">{shop.completedShiftsCount}</p>
        </div>
      </div>

      {/* SOP Barbershop */}
      <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-6 space-y-2">
        <h2 className="text-base font-bold text-[#1B1B1B]">
          {copy.publicProfile.barbershopSopTitle}
        </h2>
        <p className="text-sm text-[#5C5C5C] whitespace-pre-wrap">
          {shop.sop || copy.publicProfile.barbershopSopEmpty}
        </p>
      </div>

      {/* Foto Barbershop */}
      {shop.shopPhotoUrls.length > 0 && (
        <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-6 space-y-3">
          <h2 className="text-base font-bold text-[#1B1B1B]">
            {copy.media.shopPhotoTitle}
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {shop.shopPhotoUrls.map((url) => (
              <div
                key={url}
                className="aspect-video rounded-[8px] overflow-hidden border border-[#E6DFD3] bg-[#FFF9F0]"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={url}
                  alt={shop.shopName}
                  className="w-full h-full object-cover"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Peta Lokasi Barbershop */}
      {typeof shop.latitude === "number" && typeof shop.longitude === "number" && (
        <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-6 space-y-3">
          <h2 className="text-base font-bold text-[#1B1B1B]">
            {copy.map.shopMapTitle}
          </h2>
          <LeafletMap
            mode="viewer"
            latitude={shop.latitude}
            longitude={shop.longitude}
            heightClassName="h-56"
          />
        </div>
      )}

      {/* 10 Ulasan Terbaru dari Capster */}
      <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-6 space-y-4">
        <h2 className="text-base font-bold text-[#1B1B1B] border-b border-[#E6DFD3] pb-2">
          {copy.publicProfile.reviewsTitle}
        </h2>

        {shop.reviews.length === 0 ? (
          <p className="text-sm text-[#5C5C5C]">{copy.publicProfile.reviewsEmpty}</p>
        ) : (
          <div className="divide-y divide-[#E6DFD3]">
            {shop.reviews.map((r) => (
              <div key={r.id} className="py-4 first:pt-0 last:pb-0 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <StarRatingDisplay rating={r.rating} />
                    <span className="text-xs font-bold text-[#1B1B1B]">
                      {r.capsterFirstName}
                    </span>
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


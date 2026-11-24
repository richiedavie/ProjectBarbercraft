import { prisma } from "@/lib/prisma";
import { visibleReviewWhere } from "@/lib/queries/review-helpers";

export type ReceivedReviewItem = {
  id: string;
  rating: number;
  comment: string | null;
  createdAt: Date;
  shiftTitle: string;
  authorLabel: string;
  latestReportStatus: "OPEN" | "RESOLVED" | "REJECTED" | null;
};

/**
 * Mengambil 20 ulasan terbaru yang diterima oleh Capster atau Owner (untuk halaman profil/barbershop sendiri),
 * mengecualikan ulasan yang disembunyikan admin (visibleReviewWhere), dan menyertakan status laporan REVIEW_ABUSE.
 * - Jika role === "CAPSTER": tampilkan nama barbershop pengulas (bukan nama pribadi owner).
 * - Jika role === "OWNER": tampilkan nama depan capster pengulas.
 */
export async function getReceivedReviewsWithReportStatus(
  revieweeUserId: string,
  role: "CAPSTER" | "OWNER"
): Promise<ReceivedReviewItem[]> {
  try {
    const expectedReviewerRole = role === "CAPSTER" ? "OWNER" : "CAPSTER";

    const reviews = await prisma.review.findMany({
      where: {
        revieweeId: revieweeUserId,
        ...visibleReviewWhere,
        reviewer: { role: expectedReviewerRole },
      },
      select: {
        id: true,
        rating: true,
        comment: true,
        createdAt: true,
        reviewer: {
          select: { name: true },
        },
        booking: {
          select: {
            shift: {
              select: {
                title: true,
                shop: {
                  select: { shopName: true },
                },
              },
            },
          },
        },
        reports: {
          where: {
            reporterId: revieweeUserId,
            type: "REVIEW_ABUSE",
          },
          orderBy: { createdAt: "desc" },
          take: 1,
          select: {
            status: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 20,
    });

    return reviews.map((r) => {
      const authorLabel =
        role === "CAPSTER"
          ? r.booking.shift.shop.shopName
          : (r.reviewer.name || "Capster").trim().split(/\s+/)[0];

      return {
        id: r.id,
        rating: r.rating,
        comment: r.comment,
        createdAt: r.createdAt,
        shiftTitle: r.booking.shift.title,
        authorLabel,
        latestReportStatus: r.reports[0]?.status ?? null,
      };
    });
  } catch (err) {
    console.error("Gagal mengambil daftar ulasan yang diterima:", err);
    return [];
  }
}


import { getAdminReviews } from "@/lib/queries/admin";
import { AdminReviewsList } from "./ReviewsList";

interface PageProps {
  searchParams: Promise<{
    onlyHidden?: string;
    page?: string;
  }>;
}

export default async function AdminReviewsPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const onlyHidden = params.onlyHidden === "true";
  const page = params.page ? parseInt(params.page, 10) : 1;

  const data = await getAdminReviews({ onlyHidden, page });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-neutral-900">
            Moderasi Ulasan
          </h1>
          <p className="text-sm text-neutral-500 mt-1">
            Pantau dan sembunyikan ulasan yang melanggar pedoman komunitas.
          </p>
        </div>
      </div>

      <AdminReviewsList reviews={data.reviews} />
    </div>
  );
}


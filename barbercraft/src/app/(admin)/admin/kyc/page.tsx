import { requireAdmin } from "@/server/auth";
import { getAdminPendingKycList } from "@/lib/queries/admin";
import { AdminKycReviewClient } from "@/components/admin/AdminKycReviewClient";
import { copy } from "@/lib/copy";

export const dynamic = "force-dynamic";

export default async function AdminKycPage() {
  await requireAdmin();
  const rows = await getAdminPendingKycList();

  const initialItems = rows.map((r) => ({
    id: r.id,
    userId: r.userId,
    kycMediaId: r.kycMediaId,
    kycSubmittedAt: r.kycSubmittedAt ? r.kycSubmittedAt.toISOString() : null,
    tier: r.tier,
    completedShiftsCount: r.completedShiftsCount,
    reliabilityScore: r.reliabilityScore,
    user: {
      id: r.user.id,
      name: r.user.name,
      email: r.user.email,
    },
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#1B1B1B]">{copy.kyc.adminPageTitle}</h1>
        <p className="text-sm text-[#5C5C5C] mt-1">{copy.kyc.adminPageSubtitle}</p>
      </div>
      <AdminKycReviewClient initialItems={initialItems} />
    </div>
  );
}


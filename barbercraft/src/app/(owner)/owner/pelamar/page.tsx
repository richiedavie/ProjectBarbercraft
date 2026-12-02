import { getCurrentUser } from "@/lib/auth";
import { resolveOwnerBranchContext } from "@/server/auth";
import { getOwnerApplicants, getOwnerApplicantCounts } from "@/lib/queries/owner";
import { OwnerApplicantList } from "@/components/owner/OwnerApplicantList";
import { OwnerNoBranchNotice } from "@/components/owner/OwnerNoBranchNotice";
import { copy } from "@/lib/copy";

export default async function OwnerApplicantsPage() {
  const user = await getCurrentUser();
  const activeBranch = await resolveOwnerBranchContext(user);

  if (!activeBranch) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-[#1B1B1B]">{copy.ownerNav.applicants}</h1>
        <OwnerNoBranchNotice isAdmin={user?.role === "ADMIN"} />
      </div>
    );
  }

  const [applicants, counts] = await Promise.all([
    getOwnerApplicants(activeBranch.id),
    getOwnerApplicantCounts(activeBranch.id),
  ]);

  return <OwnerApplicantList applicants={applicants} counts={counts} />;
}

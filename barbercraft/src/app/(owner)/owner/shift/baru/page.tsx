import { getCurrentUser } from "@/lib/auth";
import { resolveOwnerBranchContext } from "@/server/auth";
import { listShiftTemplates } from "@/server/services/shifts";
import { CreateShiftForm } from "@/components/owner/CreateShiftForm";
import { OwnerNoBranchNotice } from "@/components/owner/OwnerNoBranchNotice";
import { copy } from "@/lib/copy";

export default async function OwnerNewShiftPage() {
  const user = await getCurrentUser();
  const activeBranch = await resolveOwnerBranchContext(user);

  if (!activeBranch) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-[#1B1B1B]">
          {copy.ownerNewShift.title}
        </h1>
        <OwnerNoBranchNotice isAdmin={user?.role === "ADMIN"} />
      </div>
    );
  }

  const templates = await listShiftTemplates(activeBranch.id);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-[#1B1B1B]">
        {copy.ownerNewShift.title}
      </h1>
      <CreateShiftForm initialTemplates={templates} />
    </div>
  );
}

import { getCurrentUser } from "@/lib/auth";
import { resolveOwnerBranchContext } from "@/server/auth";
import { getOwnerAllShifts } from "@/lib/queries/owner";
import { OwnerShiftList } from "@/components/owner/OwnerShiftList";
import { OwnerNoBranchNotice } from "@/components/owner/OwnerNoBranchNotice";
import { copy } from "@/lib/copy";

export default async function OwnerShiftPage() {
  const user = await getCurrentUser();
  const activeBranch = await resolveOwnerBranchContext(user);

  if (!activeBranch) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-[#1B1B1B]">{copy.ownerNav.shift}</h1>
        <OwnerNoBranchNotice isAdmin={user?.role === "ADMIN"} />
      </div>
    );
  }

  const shifts = await getOwnerAllShifts(activeBranch.id);

  return <OwnerShiftList shifts={shifts} />;
}

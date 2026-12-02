import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { resolveOwnerBranchContext } from "@/server/auth";
import { getOwnerPayrollTransactions } from "@/lib/queries/owner";
import { OwnerPayrollView } from "@/components/owner/OwnerPayrollView";
import { OwnerNoBranchNotice } from "@/components/owner/OwnerNoBranchNotice";
import { copy } from "@/lib/copy";

export const dynamic = "force-dynamic";

export default async function OwnerPayrollPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.suspendedAt) redirect("/ditangguhkan");
  if (user.role !== "OWNER" && user.role !== "ADMIN") {
    redirect("/capster");
  }

  const activeBranch = await resolveOwnerBranchContext(user);
  if (!activeBranch) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-[#1B1B1B]">{copy.payroll.pageTitle}</h1>
        <OwnerNoBranchNotice isAdmin={user.role === "ADMIN"} />
      </div>
    );
  }

  const data = await getOwnerPayrollTransactions(activeBranch.id);

  return <OwnerPayrollView data={data} />;
}

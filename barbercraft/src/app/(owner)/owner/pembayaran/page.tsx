import { requireOwner } from "@/server/auth";
import { getOwnerPayrollTransactions } from "@/lib/queries/owner";
import { OwnerPayrollView } from "@/components/owner/OwnerPayrollView";

export const dynamic = "force-dynamic";

export default async function OwnerPayrollPage() {
  const { profile } = await requireOwner();
  const data = await getOwnerPayrollTransactions(profile.id);

  return <OwnerPayrollView data={data} />;
}

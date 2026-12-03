import { getAdminPaymentVerifications } from "@/lib/queries/admin";
import { PaymentVerificationList } from "./PaymentVerificationList";
import { copy } from "@/lib/copy";

export const dynamic = "force-dynamic";

export default async function AdminPaymentsPage() {
  const data = await getAdminPaymentVerifications();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#1B1B1B]">
          {copy.adminPayments.pageTitle}
        </h1>
        <p className="text-sm text-[#5C5C5C] mt-1">
          {copy.adminPayments.pageSubtitle}
        </p>
      </div>

      <PaymentVerificationList data={data} />
    </div>
  );
}

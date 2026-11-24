import { getCurrentUser } from "@/lib/auth";
import { getCapsterWalletData } from "@/lib/queries/capster";
import { CapsterWalletView } from "@/components/capster/CapsterWalletView";
import { maskPayoutPhone } from "@/server/crypto";

export default async function CapsterWalletPage() {
  const user = await getCurrentUser();
  const userId = user?.id ?? "mock-capster-id";
  const { metrics, transactions } = await getCapsterWalletData(userId);
  const cp = user?.capsterProfile;

  return (
    <CapsterWalletView
      metrics={metrics}
      transactions={transactions}
      payoutSummary={
        cp?.payoutChannel && cp?.payoutAccountName && cp?.payoutPhoneLast4
          ? {
              channel: cp.payoutChannel,
              accountName: cp.payoutAccountName,
              maskedPhone: maskPayoutPhone("", cp.payoutPhoneLast4),
            }
          : null
      }
    />
  );
}

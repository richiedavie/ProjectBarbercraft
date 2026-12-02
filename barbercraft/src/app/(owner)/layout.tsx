import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { listActiveBranches, resolveOwnerBranchContext } from "@/server/auth";
import { OwnerShell } from "@/components/shells/OwnerShell";
import { RealtimeSyncProvider } from "@/components/realtime/RealtimeSyncProvider";
import { getInitials } from "@/lib/format";

export default async function OwnerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/login");
  }

  if (user.suspendedAt) {
    redirect("/ditangguhkan");
  }

  if (user.role === "UNASSIGNED") {
    redirect("/register");
  }

  if (user.role === "CAPSTER") {
    redirect("/capster");
  }

  const isAdmin = user.role === "ADMIN";
  const [activeBranch, branches] = await Promise.all([
    resolveOwnerBranchContext(user),
    isAdmin ? listActiveBranches() : Promise.resolve([]),
  ]);

  const shopName = activeBranch?.shopName ?? "Raapid Barbershop";
  const city = activeBranch?.city ?? "Indonesia";
  const userInitials = getInitials(activeBranch?.shopName || user.name);

  return (
    <RealtimeSyncProvider>
      <OwnerShell
        shopName={shopName}
        city={city}
        activeBranchId={activeBranch?.id ?? null}
        branches={branches}
        isAdmin={isAdmin}
        userInitials={userInitials}
        userName={user.name}
        userEmail={user.email}
        avatarUrl={user.avatarUrl}
      >
        {children}
      </OwnerShell>
    </RealtimeSyncProvider>
  );
}

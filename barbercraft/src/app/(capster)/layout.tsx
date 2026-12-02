import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { CapsterShell } from "@/components/shells/CapsterShell";
import { RealtimeSyncProvider } from "@/components/realtime/RealtimeSyncProvider";
import { getInitials } from "@/lib/format";

export default async function CapsterLayout({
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

  if (user.role === "OWNER") {
    redirect("/owner");
  }

  const userInitials = getInitials(user.name);

  return (
    <RealtimeSyncProvider>
      <CapsterShell
        userInitials={userInitials}
        userName={user.name}
        userEmail={user.email}
        avatarUrl={user.avatarUrl}
      >
        {children}
      </CapsterShell>
    </RealtimeSyncProvider>
  );
}


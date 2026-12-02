import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { AdminShell } from "@/components/shells/AdminShell";
import { RealtimeSyncProvider } from "@/components/realtime/RealtimeSyncProvider";
import { getInitials } from "@/lib/format";

export default async function AdminLayout({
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

  if (user.role !== "ADMIN") {
    if (user.role === "OWNER") redirect("/owner");
    if (user.role === "CAPSTER") redirect("/capster");
    redirect("/register");
  }

  const userInitials = getInitials(user.name);

  return (
    <RealtimeSyncProvider>
      <AdminShell
        userInitials={userInitials}
        userName={user.name}
        userEmail={user.email}
      >
        {children}
      </AdminShell>
    </RealtimeSyncProvider>
  );
}


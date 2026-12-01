import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";

export default async function RegisterOwnerPage() {
  const user = await getCurrentUser();
  if (user) {
    if (user.role === "OWNER") redirect("/owner");
    if (user.role === "CAPSTER") redirect("/capster");
    if (user.role === "ADMIN") redirect("/admin");
  }
  redirect("/register");
}

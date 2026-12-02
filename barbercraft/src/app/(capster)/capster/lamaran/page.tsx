import { getCurrentUser } from "@/lib/auth";
import { getCapsterApplications } from "@/lib/queries/capster";
import { autoCompleteOverdueBookings } from "@/server/services/shifts";
import { CapsterApplicationList } from "@/components/capster/CapsterApplicationList";

export default async function CapsterApplicationsPage() {
  const user = await getCurrentUser();
  const capsterId = user?.capsterProfile?.id ?? "mock-capster-id";

  try {
    await autoCompleteOverdueBookings(20);
  } catch (err) {
    console.error("[CapsterApplicationsPage] Gagal menjalankan autoCompleteOverdueBookings:", err);
  }

  const applications = await getCapsterApplications(capsterId);

  return <CapsterApplicationList applications={applications} />;
}

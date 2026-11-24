import { getCurrentUser } from "@/lib/auth";
import { listShiftTemplates } from "@/server/services/shifts";
import { CreateShiftForm } from "@/components/owner/CreateShiftForm";
import { copy } from "@/lib/copy";

export default async function OwnerNewShiftPage() {
  const user = await getCurrentUser();
  const templates = user?.barberProfile?.id
    ? await listShiftTemplates(user.barberProfile.id)
    : [];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-[#1B1B1B]">
        {copy.ownerNewShift.title}
      </h1>
      <CreateShiftForm initialTemplates={templates} />
    </div>
  );
}

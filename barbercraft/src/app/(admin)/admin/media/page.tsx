import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/server/auth";
import { copy } from "@/lib/copy";
import { AdminMediaModerationClient } from "@/components/admin/AdminMediaModerationClient";

export const dynamic = "force-dynamic";

export default async function AdminMediaPage() {
  await requireAdmin();

  const mediaRows = await prisma.media.findMany({
    where: { removedAt: null, kind: { notIn: ["KYC_ID", "PAYMENT_PROOF"] } },
    orderBy: { createdAt: "desc" },
    take: 60,
    select: {
      id: true,
      kind: true,
      label: true,
      visibility: true,
      createdAt: true,
      owner: {
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
        },
      },
    },
  });

  const initialItems = mediaRows.map((m) => ({
    ...m,
    createdAt: m.createdAt.toISOString(),
  }));

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-[#1B1B1B]">
        {copy.media.adminModerationTitle}
      </h1>
      <AdminMediaModerationClient initialItems={initialItems} />
    </div>
  );
}


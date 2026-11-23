import { getAdminReports } from "@/lib/queries/admin";
import { AdminReportsList } from "./ReportsList";
import type { ReportStatus, ReportType } from "@prisma/client";

interface PageProps {
  searchParams: Promise<{
    status?: string;
    type?: string;
    page?: string;
  }>;
}

export default async function AdminReportsPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const status = params.status as ReportStatus | undefined;
  const type = params.type as ReportType | undefined;
  const page = params.page ? parseInt(params.page, 10) : 1;

  const data = await getAdminReports({ status, type, page });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-neutral-900">
            Daftar Laporan & Sengketa
          </h1>
          <p className="text-sm text-neutral-500 mt-1">
            Tangani laporan pembayaran belum diterima, sanggahan ketidakhadiran, dan aduan lainnya.
          </p>
        </div>
      </div>

      <AdminReportsList reports={data.reports} />
    </div>
  );
}


import { getAdminAuditLogs } from "@/lib/queries/admin";
import { formatRelativeTimeId } from "@/lib/notifications";

interface PageProps {
  searchParams: Promise<{
    page?: string;
    action?: string;
  }>;
}

export default async function AdminAuditPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const page = params.page ? parseInt(params.page, 10) : 1;
  const action = params.action;

  const data = await getAdminAuditLogs({ page, action });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-neutral-900">
          Log Audit Sistem
        </h1>
        <p className="text-sm text-neutral-500 mt-1">
          Rekam jejak setiap aksi administratif bersifat append-only dan tidak dapat diubah atau dihapus.
        </p>
      </div>

      {data.logs.length === 0 ? (
        <div className="p-8 text-center bg-white border border-neutral-200 rounded-lg text-neutral-500 text-sm">
          Belum ada aktivitas audit log.
        </div>
      ) : (
        <div className="bg-white border border-neutral-200 rounded-lg overflow-hidden">
          <table className="min-w-full divide-y divide-neutral-200 text-sm">
            <thead className="bg-neutral-50">
              <tr>
                <th className="px-4 py-3 text-left font-medium text-neutral-500">Waktu</th>
                <th className="px-4 py-3 text-left font-medium text-neutral-500">Aktor (Admin)</th>
                <th className="px-4 py-3 text-left font-medium text-neutral-500">Aksi</th>
                <th className="px-4 py-3 text-left font-medium text-neutral-500">Entitas</th>
                <th className="px-4 py-3 text-left font-medium text-neutral-500">Detail Metadata</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200">
              {data.logs.map((log) => (
                <tr key={log.id} className="hover:bg-neutral-50/50">
                  <td className="px-4 py-3 whitespace-nowrap text-xs text-neutral-500">
                    {formatRelativeTimeId(log.createdAt)}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <div className="font-medium text-neutral-900 text-xs">{log.actor.name}</div>
                    <div className="text-[11px] text-neutral-400">{log.actor.email}</div>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className="inline-block px-2 py-0.5 rounded text-xs font-semibold bg-neutral-100 text-neutral-800">
                      {log.action}
                    </span>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-xs text-neutral-700">
                    <span className="font-semibold">{log.entityType}</span>: {log.entityId.slice(0, 8)}...
                  </td>
                  <td className="px-4 py-3 text-xs text-neutral-600 font-mono">
                    <pre className="max-w-xs truncate whitespace-pre-wrap bg-neutral-50 p-1 rounded border border-neutral-200">
                      {JSON.stringify(log.metadata, null, 2)}
                    </pre>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}


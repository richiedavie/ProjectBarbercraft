import { getAdminUsers } from "@/lib/queries/admin";
import { AdminUsersList } from "./UsersList";
import { CreateBranchOwnerModal } from "./CreateBranchOwnerModal";
import type { Role } from "@prisma/client";

interface PageProps {
  searchParams: Promise<{
    role?: string;
    suspendedOnly?: string;
    search?: string;
    page?: string;
  }>;
}

export default async function AdminUsersPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const role = params.role as Role | undefined;
  const suspendedOnly = params.suspendedOnly === "true";
  const search = params.search;
  const page = params.page ? parseInt(params.page, 10) : 1;

  const data = await getAdminUsers({ role, suspendedOnly, search, page });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-neutral-900">
            Kelola Pengguna
          </h1>
          <p className="text-sm text-neutral-500 mt-1">
            Pantau status akun, tambahkan pengelola cabang Raapid Barbershop, serta lakukan penangguhan akun.
          </p>
        </div>
        <CreateBranchOwnerModal />
      </div>

      <AdminUsersList users={data.users} />
    </div>
  );
}


import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildCsv } from "@/lib/csv";
import { recordAuditLog } from "@/server/services/audit";
import { checkExportRateLimit } from "@/lib/security/export-rate-limit";

export const dynamic = "force-dynamic";

const ALLOWED_TYPES = new Set(["transactions", "users", "disputes"]);

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.suspendedAt) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!checkExportRateLimit(user.id)) {
    return NextResponse.json(
      { error: "Terlalu banyak permintaan ekspor. Coba lagi beberapa menit lagi." },
      { status: 429 }
    );
  }

  const url = new URL(request.url);
  const type = url.searchParams.get("type") ?? "transactions";
  if (!ALLOWED_TYPES.has(type)) {
    return NextResponse.json({ error: "Tipe laporan tidak valid." }, { status: 400 });
  }

  let csv = "";
  let rowCount = 0;

  if (type === "transactions") {
    const rows = await prisma.transaction.findMany({
      orderBy: { createdAt: "desc" },
      take: 5000,
      include: {
        user: { select: { name: true } },
        booking: {
          select: {
            shift: {
              select: {
                title: true,
                shop: { select: { shopName: true } },
              },
            },
          },
        },
      },
    });
    rowCount = rows.length;
    csv = buildCsv(
      ["ID", "Tanggal", "Barbershop", "Capster", "Shift", "Nominal", "Status"],
      rows.map((r) => [
        r.id,
        r.createdAt.toISOString(),
        r.booking?.shift.shop.shopName ?? "-",
        r.user.name,
        r.booking?.shift.title ?? "-",
        r.amount,
        r.status,
      ])
    );
  } else if (type === "users") {
    const rows = await prisma.user.findMany({
      orderBy: { createdAt: "desc" },
      take: 5000,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        suspendedAt: true,
        createdAt: true,
      },
    });
    rowCount = rows.length;
    csv = buildCsv(
      ["ID", "Nama", "Email", "Peran", "Status Suspend", "Terdaftar"],
      rows.map((u) => [
        u.id,
        u.name,
        u.email,
        u.role,
        u.suspendedAt ? u.suspendedAt.toISOString() : "AKTIF",
        u.createdAt.toISOString(),
      ])
    );
  } else {
    const rows = await prisma.report.findMany({
      orderBy: { createdAt: "desc" },
      take: 5000,
      include: {
        reporter: { select: { name: true } },
      },
    });
    rowCount = rows.length;
    csv = buildCsv(
      ["ID", "Tipe", "Status", "Pelapor", "Pesan", "Dibuat"],
      rows.map((r) => [
        r.id,
        r.type,
        r.status,
        r.reporter.name,
        r.message,
        r.createdAt.toISOString(),
      ])
    );
  }

  await recordAuditLog({
    actorId: user.id,
    action: "EXPORT_CSV",
    entityType: "REPORT",
    entityId: type,
    metadata: { reportType: type, rowCount },
  });

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="admin-${type}.csv"`,
    },
  });
}


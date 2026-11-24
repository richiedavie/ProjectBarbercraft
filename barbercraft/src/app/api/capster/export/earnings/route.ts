import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildCsv } from "@/lib/csv";
import { checkExportRateLimit } from "@/lib/security/export-rate-limit";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user || user.suspendedAt) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role !== "CAPSTER") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!checkExportRateLimit(user.id)) {
    return NextResponse.json(
      { error: "Terlalu banyak permintaan ekspor. Coba lagi beberapa menit lagi." },
      { status: 429 }
    );
  }

  const rows = await prisma.transaction.findMany({
    where: {
      userId: user.id,
      type: "EARNING",
    },
    orderBy: { createdAt: "desc" },
    take: 5000,
    include: {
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

  const csv = buildCsv(
    ["ID Transaksi", "Tanggal", "Barbershop", "Judul Shift", "Nominal (Rp)", "Status", "Dibayar Pada"],
    rows.map((r) => [
      r.id,
      r.createdAt.toISOString(),
      r.booking?.shift.shop.shopName ?? "-",
      r.booking?.shift.title ?? "-",
      r.amount,
      r.status,
      r.paidAt ? r.paidAt.toISOString() : "-",
    ])
  );

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="capster-earnings.csv"',
    },
  });
}


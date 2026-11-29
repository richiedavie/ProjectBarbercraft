import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { checkExportRateLimit } from "@/lib/security/export-rate-limit";
import {
  buildCapsterMonthlyFinanceCsv,
  getCapsterMonthlyFinancialReport,
  getCurrentWibYearMonth,
} from "@/lib/queries/monthly-finance";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user || user.suspendedAt) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (user.role !== "CAPSTER" || !user.capsterProfile) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!checkExportRateLimit(user.id)) {
    return NextResponse.json(
      { error: "Terlalu banyak permintaan ekspor. Coba lagi beberapa menit lagi." },
      { status: 429 }
    );
  }

  const url = new URL(request.url);
  const current = getCurrentWibYearMonth();
  const year = parseInt(url.searchParams.get("year") ?? String(current.year), 10) || current.year;
  const month = parseInt(url.searchParams.get("month") ?? String(current.month), 10) || current.month;

  const report = await getCapsterMonthlyFinancialReport(
    user.capsterProfile.id,
    year,
    month
  );
  const csv = buildCapsterMonthlyFinanceCsv(report);
  const safeMonth = String(report.month).padStart(2, "0");

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="capster-laporan-${report.year}-${safeMonth}.csv"`,
    },
  });
}

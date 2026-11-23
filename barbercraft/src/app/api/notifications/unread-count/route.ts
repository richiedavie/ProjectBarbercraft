import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getUnreadNotificationCount } from "@/server/services/notifications";

export const dynamic = "force-dynamic";

/**
 * Route handler ringan untuk polling 30 detik:
 * - Cache-Control: no-store
 * - 401 jika belum login (client berhenti polling saat 401)
 * - Mengembalikan jumlah notifikasi belum dibaca { count: number }
 */
export async function GET() {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json(
      { error: "Unauthorized" },
      {
        status: 401,
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    );
  }

  const count = await getUnreadNotificationCount(user.id);

  return NextResponse.json(
    { count },
    {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    }
  );
}

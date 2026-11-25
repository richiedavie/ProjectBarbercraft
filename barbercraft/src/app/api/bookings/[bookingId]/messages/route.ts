import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { DomainError } from "@/server/errors";
import { getBookingMessages } from "@/server/services/chat";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ bookingId: string }> }
) {
  const user = await getCurrentUser();
  if (!user || user.suspendedAt) {
    return NextResponse.json(
      { error: "Sesi tidak valid." },
      { status: 401, headers: { "Cache-Control": "no-store, private" } }
    );
  }

  const { bookingId } = await context.params;
  try {
    const data = await getBookingMessages({
      bookingId,
      userId: user.id,
    });

    return NextResponse.json(data, {
      headers: { "Cache-Control": "no-store, private" },
    });
  } catch (err) {
    if (err instanceof DomainError) {
      const status =
        err.code === "FORBIDDEN"
          ? 403
          : err.code === "NOT_FOUND"
          ? 404
          : err.code === "UNAUTHORIZED"
          ? 401
          : 400;
      return NextResponse.json(
        { error: err.message },
        { status, headers: { "Cache-Control": "no-store, private" } }
      );
    }
    return NextResponse.json(
      { error: "Gagal memuat pesan diskusi." },
      { status: 500, headers: { "Cache-Control": "no-store, private" } }
    );
  }
}


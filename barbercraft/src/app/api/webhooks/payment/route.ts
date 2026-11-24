import { NextResponse } from "next/server";
import { DomainError } from "@/server/errors";
import { handlePaymentWebhook } from "@/server/services/payments";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const result = await handlePaymentWebhook({
      rawBody,
      headers: request.headers,
    });
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    if (err instanceof DomainError) {
      const status =
        err.code === "UNAUTHORIZED"
          ? 401
          : err.code === "FORBIDDEN"
          ? 403
          : err.code === "NOT_FOUND"
          ? 404
          : 400;
      return NextResponse.json({ error: err.message }, { status });
    }
    console.error("[POST /api/webhooks/payment] Error tak terduga:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}


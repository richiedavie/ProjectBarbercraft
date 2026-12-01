import { NextResponse } from "next/server";
import crypto from "crypto";
import { processEligiblePayouts } from "@/server/services/payments";
import { autoConfirmOverduePayouts } from "@/server/services/wallet";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return handleCron(request);
}

export async function POST(request: Request) {
  return handleCron(request);
}

async function handleCron(request: Request) {
  const cronSecret = process.env.CRON_SECRET;

  if (!cronSecret) {
    console.error("CRON_SECRET belum disetel di environment variables.");
    return NextResponse.json(
      { error: "Server misconfiguration: CRON_SECRET is missing." },
      { status: 500 }
    );
  }

  const authHeader = request.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

  const tokenBuf = Buffer.from(token);
  const secretBuf = Buffer.from(cronSecret);

  const isValid =
    tokenBuf.length === secretBuf.length &&
    crypto.timingSafeEqual(tokenBuf, secretBuf);

  if (!isValid) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const [escrowResult, autoConfirmResult] = await Promise.all([
      processEligiblePayouts({ limit: 100 }),
      autoConfirmOverduePayouts({ limit: 100 }),
    ]);
    return NextResponse.json({
      ok: true,
      message: "Proses pencairan & auto-konfirmasi payroll selesai.",
      ...escrowResult,
      ...autoConfirmResult,
    });
  } catch (error) {
    console.error("Gagal menjalankan cron processEligiblePayouts:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}


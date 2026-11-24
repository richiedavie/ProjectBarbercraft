import { NextResponse } from "next/server";
import crypto from "crypto";
import { cleanupRemovedAndQuarantineMedia } from "@/server/services/media";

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
    const result = await cleanupRemovedAndQuarantineMedia(50);
    return NextResponse.json({
      ok: true,
      message: "Pembersihan media selesai.",
      ...result,
    });
  } catch (error) {
    console.error("Gagal menjalankan cron cleanupRemovedAndQuarantineMedia:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}


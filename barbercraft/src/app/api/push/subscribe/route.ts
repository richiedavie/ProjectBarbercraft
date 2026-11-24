import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { verifySameOrigin } from "@/lib/security/origin";
import { DomainError } from "@/server/errors";
import {
  getVapidPublicKey,
  savePushSubscription,
} from "@/server/services/push";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sesi tidak ditemukan." }, { status: 401 });
  }
  if (user.suspendedAt) {
    return NextResponse.json({ error: "Akun sedang ditangguhkan." }, { status: 403 });
  }

  const publicKey = getVapidPublicKey();
  const subscriptionCount = await prisma.pushSubscription.count({
    where: { userId: user.id },
  });

  return NextResponse.json({
    configured: Boolean(publicKey),
    publicKey,
    subscriptionCount,
  });
}

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json(
      { error: "Origin permintaan tidak diizinkan." },
      { status: 403 }
    );
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sesi tidak ditemukan." }, { status: 401 });
  }
  if (user.suspendedAt) {
    return NextResponse.json({ error: "Akun sedang ditangguhkan." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const userAgent = request.headers.get("user-agent") || undefined;

    const saved = await savePushSubscription({
      userId: user.id,
      input: {
        endpoint: body?.endpoint,
        keys: body?.keys,
        userAgent,
      },
    });

    return NextResponse.json(
      { ok: true, id: saved.id },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof DomainError) {
      const status =
        err.code === "VALIDATION_ERROR"
          ? 400
          : err.code === "FORBIDDEN"
          ? 403
          : 400;
      return NextResponse.json({ error: err.message }, { status });
    }
    return NextResponse.json(
      { error: "Gagal menyimpan langganan notifikasi push." },
      { status: 500 }
    );
  }
}


import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { verifySameOrigin } from "@/lib/security/origin";
import { DomainError } from "@/server/errors";
import { removePushSubscription } from "@/server/services/push";

export const dynamic = "force-dynamic";

export async function DELETE(request: Request) {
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
    const res = await removePushSubscription({
      userId: user.id,
      endpoint: body?.endpoint,
    });

    return NextResponse.json({ ok: true, deletedCount: res.deletedCount });
  } catch (err) {
    if (err instanceof DomainError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: "Gagal menghapus langganan notifikasi push." },
      { status: 500 }
    );
  }
}


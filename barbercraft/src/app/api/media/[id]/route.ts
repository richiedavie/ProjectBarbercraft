import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { verifySameOrigin } from "@/lib/security/origin";
import {
  getAuthorizedMediaForServing,
  MediaError,
  softDeleteOwnMedia,
} from "@/server/services/media";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = await getCurrentUser();

  try {
    const { media, buffer } = await getAuthorizedMediaForServing(
      id,
      user ? { id: user.id, role: user.role, suspendedAt: user.suspendedAt } : null
    );

    const cacheControl =
      media.visibility === "PRIVATE"
        ? "no-store, private"
        : "private, max-age=300";

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": media.mimeType,
        "Content-Length": String(buffer.length),
        "Content-Disposition": "inline",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": cacheControl,
      },
    });
  } catch (err) {
    if (err instanceof MediaError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Gagal memuat media." }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json(
      { error: "Origin permintaan tidak diizinkan." },
      { status: 403 }
    );
  }

  const user = await getCurrentUser();
  if (!user || user.suspendedAt) {
    return NextResponse.json(
      { error: "Sesi tidak valid." },
      { status: 401 }
    );
  }

  const { id } = await context.params;
  try {
    await softDeleteOwnMedia(user.id, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof MediaError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Gagal menghapus media." }, { status: 500 });
  }
}


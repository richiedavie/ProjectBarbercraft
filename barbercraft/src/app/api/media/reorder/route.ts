import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { verifySameOrigin } from "@/lib/security/origin";
import { MediaError, reorderUserMedia } from "@/server/services/media";

const reorderSchema = z.object({
  kind: z.enum(["AVATAR", "PORTFOLIO", "CERTIFICATE", "SHOP_PHOTO"]),
  orderedIds: z.array(z.string().uuid()).min(1).max(20),
});

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json(
      { error: "Origin permintaan tidak diizinkan." },
      { status: 403 }
    );
  }

  const user = await getCurrentUser();
  if (!user || user.suspendedAt) {
    return NextResponse.json({ error: "Sesi tidak valid." }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = reorderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Data urutan tidak valid." },
        { status: 400 }
      );
    }

    await reorderUserMedia(user.id, parsed.data.kind, parsed.data.orderedIds);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof MediaError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Gagal mengurutkan media." }, { status: 500 });
  }
}


import { NextResponse } from "next/server";
import type { MediaKind } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { verifySameOrigin } from "@/lib/security/origin";
import {
  MAX_MEDIA_BYTES,
  MediaError,
  uploadUserMedia,
} from "@/server/services/media";

const ALLOWED_KINDS = new Set<MediaKind>([
  "AVATAR",
  "PORTFOLIO",
  "CERTIFICATE",
  "SHOP_PHOTO",
  "KYC_ID",
  "PAYMENT_PROOF",
]);

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json(
      { error: "Origin permintaan tidak diizinkan." },
      { status: 403 }
    );
  }

  // Tolak Content-Length di atas 5 MB (+ sedikit overhead multipart) sejak awal
  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const contentLength = Number(contentLengthHeader);
    if (Number.isFinite(contentLength) && contentLength > MAX_MEDIA_BYTES + 256 * 1024) {
      return NextResponse.json(
        { error: "Ukuran permintaan melebihi batas maksimal 5 MB." },
        { status: 413 }
      );
    }
  }

  const user = await getCurrentUser();
  if (!user || user.suspendedAt) {
    return NextResponse.json(
      { error: "Sesi tidak valid atau akun tersuspend." },
      { status: 401 }
    );
  }

  try {
    const formData = await request.formData();
    const kindRaw = formData.get("kind");
    const labelRaw = formData.get("label");
    const file = formData.get("file");

    if (typeof kindRaw !== "string" || !ALLOWED_KINDS.has(kindRaw as MediaKind)) {
      return NextResponse.json(
        { error: "Jenis media tidak valid." },
        { status: 400 }
      );
    }

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "File wajib disertakan." },
        { status: 400 }
      );
    }

    if (file.size > MAX_MEDIA_BYTES) {
      return NextResponse.json(
        { error: "Ukuran file melebihi batas maksimal 5 MB." },
        { status: 413 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const media = await uploadUserMedia({
      userId: user.id,
      userRole: user.role,
      kind: kindRaw as MediaKind,
      buffer,
      originalFilename: file.name,
      label: typeof labelRaw === "string" ? labelRaw : null,
    });

    return NextResponse.json(
      {
        media: {
          id: media.id,
          kind: media.kind,
          url: `/api/media/${media.id}`,
          label: media.label,
          width: media.width,
          height: media.height,
          mimeType: media.mimeType,
          sizeBytes: media.sizeBytes,
          sortOrder: media.sortOrder,
          visibility: media.visibility,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof MediaError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    }
    console.error("Gagal mengunggah media:", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat memproses unggahan." },
      { status: 500 }
    );
  }
}


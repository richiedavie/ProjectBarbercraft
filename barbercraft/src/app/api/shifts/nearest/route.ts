import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { getCapsterFeedShifts } from "@/lib/queries/capster";
import { formatApproxDistanceKm, haversineDistanceKm } from "@/lib/geo";
import { verifySameOrigin } from "@/lib/security/origin";

const nearestSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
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
    const parsed = nearestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Koordinat lokasi tidak valid." },
        { status: 400 }
      );
    }

    const { latitude, longitude } = parsed.data;
    const shifts = await getCapsterFeedShifts(user.capsterProfile?.id);

    // Barbershop tanpa koordinat tidak muncul di urutan terdekat.
    // Koordinat capster hanya dipakai di memori untuk menghitung jarak lalu dibuang.
    const withDistance = shifts
      .filter(
        (s) =>
          typeof s.shop.latitude === "number" &&
          typeof s.shop.longitude === "number"
      )
      .map((s) => {
        const distanceKm = haversineDistanceKm(
          latitude,
          longitude,
          s.shop.latitude as number,
          s.shop.longitude as number
        );
        return {
          ...s,
          distanceKm,
          distanceLabel: formatApproxDistanceKm(distanceKm),
        };
      })
      .sort((a, b) => a.distanceKm - b.distanceKm);

    return NextResponse.json({ shifts: withDistance });
  } catch {
    return NextResponse.json(
      { error: "Gagal menghitung jarak terdekat." },
      { status: 500 }
    );
  }
}


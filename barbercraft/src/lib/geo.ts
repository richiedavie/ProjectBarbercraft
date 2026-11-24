const EARTH_RADIUS_KM = 6371;

export function isValidLatitude(lat: number): boolean {
  return typeof lat === "number" && Number.isFinite(lat) && lat >= -90 && lat <= 90;
}

export function isValidLongitude(lng: number): boolean {
  return typeof lng === "number" && Number.isFinite(lng) && lng >= -180 && lng <= 180;
}

export function isValidCoordinatePair(lat: number, lng: number): boolean {
  return isValidLatitude(lat) && isValidLongitude(lng);
}

/**
 * Bulatkan koordinat ke 3 desimal (~110 meter akurasi) sebelum dikirim ke server
 * untuk menjaga privasi lokasi persis pengguna.
 */
export function roundCoord3(val: number): number {
  return Math.round(val * 1000) / 1000;
}

/**
 * Hitung jarak Haversine (dalam kilometer) antara dua titik koordinat.
 */
export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  if (!isValidCoordinatePair(lat1, lon1) || !isValidCoordinatePair(lat2, lon2)) {
    throw new Error("Koordinat tidak valid");
  }

  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

/**
 * Format jarak dibulatkan untuk tampilan UI ("sekitar 3 km").
 */
export function formatApproxDistanceKm(km: number): string {
  const rounded = Math.round(km);
  if (rounded <= 0) {
    return "sekitar 1 km";
  }
  return `sekitar ${rounded} km`;
}


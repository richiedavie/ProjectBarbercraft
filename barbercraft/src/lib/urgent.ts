export const URGENT_SHIFT_WINDOW_MS = 6 * 60 * 60 * 1000; // 6 jam = 21.600.000 ms
export const URGENT_BROADCAST_RADIUS_KM = 15;
export const URGENT_BROADCAST_MAX_RECIPIENTS = 30;

/**
 * Mengembalikan true jika shift berstatus OPEN (bila status diberikan)
 * dan selisih waktu ke startAt berada pada rentang > 0 hingga <= 6 jam.
 */
export function isUrgentShift(
  startAt: Date | string,
  now: Date = new Date(),
  status?: string
): boolean {
  if (status !== undefined && status !== "OPEN") {
    return false;
  }
  const startMs = new Date(startAt).getTime();
  if (!Number.isFinite(startMs)) {
    return false;
  }
  const diffMs = startMs - now.getTime();
  return diffMs > 0 && diffMs <= URGENT_SHIFT_WINDOW_MS;
}


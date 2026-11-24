const EXPORT_WINDOW_MS = 5 * 60 * 1000; // 5 menit
const MAX_EXPORTS_PER_WINDOW = 10;

const exportBuckets = new Map<string, number[]>();

export function checkExportRateLimit(userId: string): boolean {
  const now = Date.now();
  const cutoff = now - EXPORT_WINDOW_MS;
  const timestamps = (exportBuckets.get(userId) ?? []).filter((t) => t > cutoff);

  if (timestamps.length >= MAX_EXPORTS_PER_WINDOW) {
    exportBuckets.set(userId, timestamps);
    return false;
  }

  timestamps.push(now);
  exportBuckets.set(userId, timestamps);
  return true;
}


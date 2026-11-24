import { getWibDateString, getWibDayOfWeek } from "@/lib/format";

export type CapsterUnavailableReason = "BLACKOUT_DATE" | "DAY_OFF" | null;

export interface CapsterAvailabilityEvaluation {
  isAvailableOnDate: boolean;
  reason: CapsterUnavailableReason;
  wibDate: string;
  wibDayOfWeek: number;
}

export function isValidYmdCalendarDate(ymd: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return false;
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

/**
 * Mengevaluasi ketersediaan Capster pada tanggal/waktu tertentu (UTC -> dikonversi ke WIB Asia/Jakarta).
 * - Prioritas alasan tidak tersedia: BLACKOUT_DATE (tanggal libur khusus) -> DAY_OFF (hari libur rutin).
 */
export function checkCapsterAvailabilityForDate(
  capsterProfile: {
    availableDays?: number[] | null;
    blackoutDates?: string[] | null;
  },
  targetDateUtc: Date | string
): CapsterAvailabilityEvaluation {
  const wibDate = getWibDateString(targetDateUtc);
  const wibDayOfWeek = getWibDayOfWeek(targetDateUtc);

  const availableDays = Array.isArray(capsterProfile.availableDays)
    ? capsterProfile.availableDays
    : [0, 1, 2, 3, 4, 5, 6];
  const blackoutDates = Array.isArray(capsterProfile.blackoutDates)
    ? capsterProfile.blackoutDates
    : [];

  if (blackoutDates.includes(wibDate)) {
    return {
      isAvailableOnDate: false,
      reason: "BLACKOUT_DATE",
      wibDate,
      wibDayOfWeek,
    };
  }

  if (!availableDays.includes(wibDayOfWeek)) {
    return {
      isAvailableOnDate: false,
      reason: "DAY_OFF",
      wibDate,
      wibDayOfWeek,
    };
  }

  return {
    isAvailableOnDate: true,
    reason: null,
    wibDate,
    wibDayOfWeek,
  };
}


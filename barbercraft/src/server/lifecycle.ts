import type { BookingStatus, ShiftStatus } from "@prisma/client";
import { DomainError } from "./errors";

/**
 * Valid transitions table for Booking:
 * PENDING -> ACCEPTED, REJECTED, CANCELLED
 * ACCEPTED -> COMPLETED (Phase 10), CANCELLED
 * No other transitions allowed.
 */
export const ALLOWED_BOOKING_TRANSITIONS: Record<BookingStatus, readonly BookingStatus[]> = {
  INVITED: ["PENDING", "AWAITING_PAYMENT", "ACCEPTED", "REJECTED", "CANCELLED"],
  PENDING: ["AWAITING_PAYMENT", "ACCEPTED", "REJECTED", "CANCELLED"],
  AWAITING_PAYMENT: ["ACCEPTED", "CANCELLED"],
  ACCEPTED: ["COMPLETED", "CANCELLED", "NO_SHOW"],
  REJECTED: [],
  CANCELLED: ["PENDING"], // Lamar ulang oleh capster jika cancelledBy === 'CAPSTER'
  COMPLETED: [],
  NO_SHOW: ["COMPLETED"], // Pembalikan NO_SHOW ke COMPLETED hanya oleh ADMIN via sengketa
};

/**
 * Valid transitions table for Shift:
 * OPEN -> BOOKED, CANCELLED, COMPLETED
 * BOOKED -> OPEN, CANCELLED, COMPLETED
 * CANCELLED -> []
 * COMPLETED -> []
 */
export const ALLOWED_SHIFT_TRANSITIONS: Record<ShiftStatus, readonly ShiftStatus[]> = {
  OPEN: ["BOOKED", "CANCELLED", "COMPLETED"],
  BOOKED: ["OPEN", "CANCELLED", "COMPLETED"],
  CANCELLED: [],
  COMPLETED: [],
};

export function assertBookingTransition(current: BookingStatus, next: BookingStatus): void {
  const allowed = ALLOWED_BOOKING_TRANSITIONS[current] || [];
  if (!allowed.includes(next)) {
    throw new DomainError(
      "INVALID_STATUS",
      `Perubahan status booking dari ${current} ke ${next} tidak diizinkan.`
    );
  }
}

export function assertShiftTransition(current: ShiftStatus, next: ShiftStatus): void {
  const allowed = ALLOWED_SHIFT_TRANSITIONS[current] || [];
  if (!allowed.includes(next)) {
    throw new DomainError(
      "INVALID_STATUS",
      `Perubahan status shift dari ${current} ke ${next} tidak diizinkan.`
    );
  }
}


export const REALTIME_BROWSER_EVENT = "raapid:realtime" as const;

export type RealtimeTopic =
  | "SHIFT_UPDATED"
  | "BOOKING_UPDATED"
  | "ATTENDANCE_UPDATED"
  | "PAYOUT_UPDATED"
  | "KYC_UPDATED"
  | "REPORT_UPDATED"
  | "CHAT_UPDATED"
  | "NOTIFICATION_UPDATED";

export type RealtimeRole = "OWNER" | "CAPSTER" | "ADMIN";

export interface RealtimeClientEvent {
  id: string;
  topic: RealtimeTopic;
  timestamp: number;
  bookingId?: string;
  shiftId?: string;
}

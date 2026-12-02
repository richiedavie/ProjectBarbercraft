import { EventEmitter } from "events";
import crypto from "crypto";
import type {
  RealtimeTopic,
  RealtimeRole,
  RealtimeClientEvent,
} from "@/lib/realtime";

export { REALTIME_BROWSER_EVENT } from "@/lib/realtime";
export type {
  RealtimeTopic,
  RealtimeRole,
  RealtimeClientEvent,
} from "@/lib/realtime";

const REALTIME_CHANNEL = "realtime:event";

declare global {
  var __raapidRealtimeBus: EventEmitter | undefined;
}

function getRealtimeBus(): EventEmitter {
  if (!globalThis.__raapidRealtimeBus) {
    const bus = new EventEmitter();
    bus.setMaxListeners(200);
    globalThis.__raapidRealtimeBus = bus;
  } else {
    globalThis.__raapidRealtimeBus.setMaxListeners(200);
  }
  return globalThis.__raapidRealtimeBus;
}

export const realtimeBus = getRealtimeBus();

export interface RealtimeEventInput {
  topic: RealtimeTopic;
  userIds?: string[];
  roles?: RealtimeRole[];
  bookingId?: string;
  shiftId?: string;
}

export interface RealtimeServerEvent extends RealtimeEventInput {
  id: string;
  timestamp: number;
}

export function emitRealtimeEvent(event: RealtimeEventInput): void {
  const userIds = event.userIds
    ? Array.from(new Set(event.userIds.filter((id): id is string => Boolean(id))))
    : undefined;
  const roles = event.roles ? Array.from(new Set(event.roles)) : undefined;

  if (!userIds?.length && !roles?.length) {
    return;
  }

  const payload: RealtimeServerEvent = {
    id: crypto.randomUUID(),
    topic: event.topic,
    timestamp: Date.now(),
    ...(userIds?.length ? { userIds } : {}),
    ...(roles?.length ? { roles } : {}),
    ...(event.bookingId ? { bookingId: event.bookingId } : {}),
    ...(event.shiftId ? { shiftId: event.shiftId } : {}),
  };

  try {
    realtimeBus.emit(REALTIME_CHANNEL, payload);
  } catch (err) {
    console.error("[realtime] Gagal memancarkan event:", err);
  }
}

export function matchesRealtimeTarget(
  event: RealtimeServerEvent,
  target: { userId: string; role: string }
): boolean {
  const matchesUser = event.userIds?.includes(target.userId) ?? false;
  const matchesRole = event.roles?.includes(target.role as RealtimeRole) ?? false;
  return matchesUser || matchesRole;
}

export function toRealtimeClientEvent(
  event: RealtimeServerEvent
): RealtimeClientEvent {
  return {
    id: event.id,
    topic: event.topic,
    timestamp: event.timestamp,
    ...(event.bookingId ? { bookingId: event.bookingId } : {}),
    ...(event.shiftId ? { shiftId: event.shiftId } : {}),
  };
}

export function subscribeRealtimeEvents(
  listener: (event: RealtimeServerEvent) => void
): () => void {
  realtimeBus.on(REALTIME_CHANNEL, listener);
  return () => {
    realtimeBus.off(REALTIME_CHANNEL, listener);
  };
}

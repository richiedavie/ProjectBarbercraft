"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  REALTIME_BROWSER_EVENT,
  type RealtimeClientEvent,
} from "@/lib/realtime";
import { copy } from "@/lib/copy";

export type RealtimeConnectionStatus =
  | "connecting"
  | "connected"
  | "reconnecting"
  | "offline";

const RealtimeStatusContext =
  React.createContext<RealtimeConnectionStatus>("connecting");

export function useRealtimeStatus(): RealtimeConnectionStatus {
  return React.useContext(RealtimeStatusContext);
}

const REFRESH_DEBOUNCE_MS = 450;
const RESYNC_COOLDOWN_MS = 3000;

export function RealtimeSyncProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [status, setStatus] =
    React.useState<RealtimeConnectionStatus>("connecting");

  const refreshTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(
    null
  );
  const lastResyncAtRef = React.useRef<number>(0);
  const eventSourceRef = React.useRef<EventSource | null>(null);

  React.useEffect(() => {
    const scheduleRefresh = () => {
      if (refreshTimerRef.current) {
        clearTimeout(refreshTimerRef.current);
      }
      refreshTimerRef.current = setTimeout(() => {
        refreshTimerRef.current = null;
        router.refresh();
      }, REFRESH_DEBOUNCE_MS);
    };

    const triggerResyncWithCooldown = () => {
      const now = Date.now();
      if (now - lastResyncAtRef.current < RESYNC_COOLDOWN_MS) {
        return;
      }
      lastResyncAtRef.current = now;
      router.refresh();
    };

    const connect = () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }

      const es = new EventSource("/api/realtime/events");
      eventSourceRef.current = es;

      es.onopen = () => {
        setStatus("connected");
      };

      es.onmessage = (evt) => {
        try {
          const payload = JSON.parse(evt.data) as RealtimeClientEvent;
          window.dispatchEvent(
            new CustomEvent<RealtimeClientEvent>(REALTIME_BROWSER_EVENT, {
              detail: payload,
            })
          );
          scheduleRefresh();
        } catch {
          // Abaikan payload non-JSON
        }
      };

      es.onerror = () => {
        if (typeof navigator !== "undefined" && !navigator.onLine) {
          setStatus("offline");
        } else if (es.readyState === EventSource.CLOSED) {
          setStatus("offline");
        } else {
          setStatus("reconnecting");
        }
      };
    };

    connect();

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        triggerResyncWithCooldown();
        if (
          !eventSourceRef.current ||
          eventSourceRef.current.readyState === EventSource.CLOSED
        ) {
          setStatus("reconnecting");
          connect();
        }
      }
    };

    const handleFocus = () => {
      triggerResyncWithCooldown();
    };

    const handleOnline = () => {
      setStatus("reconnecting");
      if (
        !eventSourceRef.current ||
        eventSourceRef.current.readyState === EventSource.CLOSED
      ) {
        connect();
      }
      triggerResyncWithCooldown();
    };

    const handleOffline = () => {
      setStatus("offline");
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", handleFocus);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);

      if (refreshTimerRef.current) {
        clearTimeout(refreshTimerRef.current);
        refreshTimerRef.current = null;
      }
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
    };
  }, [router]);

  return (
    <RealtimeStatusContext.Provider value={status}>
      {children}
    </RealtimeStatusContext.Provider>
  );
}

export function RealtimeStatusBadge({
  compact = false,
}: {
  compact?: boolean;
}) {
  const status = useRealtimeStatus();

  const dotClass =
    status === "connected"
      ? "bg-[#0F5C3A]"
      : status === "offline"
      ? "bg-[#5C5C5C]"
      : "bg-[#F26B21]";

  const label =
    status === "connected"
      ? copy.realtime.connected
      : status === "offline"
      ? copy.realtime.offline
      : copy.realtime.reconnecting;

  return (
    <span
      title={`${copy.realtime.statusAriaLabel}: ${label}`}
      aria-label={`${copy.realtime.statusAriaLabel}: ${label}`}
      className="inline-flex items-center gap-1.5 px-2 py-1 rounded-[6px] border border-[#E6DFD3] bg-[#FFF9F0] text-[11px] font-semibold text-[#1B1B1B] shrink-0"
    >
      <span className={`w-2 h-2 rounded-full shrink-0 ${dotClass}`} />
      <span className={compact ? "hidden sm:inline" : "inline"}>{label}</span>
    </span>
  );
}

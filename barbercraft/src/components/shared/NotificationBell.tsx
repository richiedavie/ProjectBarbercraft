"use client";

import React, { useState, useEffect, useRef, useCallback, useTransition } from "react";
import Link from "next/link";
import { Bell, CheckCheck } from "lucide-react";
import { copy } from "@/lib/copy";
import {
  REALTIME_BROWSER_EVENT,
  type RealtimeClientEvent,
} from "@/lib/realtime";
import {
  getNotificationsAction,
  markAsReadAction,
  markAllAsReadAction,
  type FormattedNotification,
} from "@/app/actions/notifications";

export function NotificationBell() {
  const [isOpen, setIsOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState<FormattedNotification[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isPending, startTransition] = useTransition();

  const popoverRef = useRef<HTMLDivElement>(null);
  const isPollingEnabledRef = useRef(true);
  const isOpenRef = useRef(false);

  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

  // 1. Polling unread count (setiap 30 detik, berhenti saat 401 atau tab hidden)
  const fetchUnreadCount = useCallback(async () => {
    if (!isPollingEnabledRef.current || document.hidden) return;

    try {
      const res = await fetch("/api/notifications/unread-count", {
        cache: "no-store",
      });

      if (res.status === 401) {
        // Berhenti polling jika belum/tidak login
        isPollingEnabledRef.current = false;
        return;
      }

      if (res.ok) {
        const data = await res.json();
        setUnreadCount(data.count ?? 0);
      }
    } catch {
      // Ignore network errors silently during background polling
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchUnreadCount();
    }, 0);

    const interval = setInterval(fetchUnreadCount, 30000);

    const handleVisibilityChange = () => {
      if (!document.hidden && isPollingEnabledRef.current) {
        fetchUnreadCount();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      clearTimeout(timer);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [fetchUnreadCount]);

  // 2. Fetch daftar 30 notifikasi saat popover dibuka
  const loadNotifications = useCallback(async (silent: boolean = false) => {
    if (!silent) {
      setIsLoading(true);
    }
    const res = await getNotificationsAction();
    if (res.ok && res.data) {
      setNotifications(res.data);
    }
    if (!silent) {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const handleRealtime = (event: Event) => {
      const detail = (event as CustomEvent<RealtimeClientEvent>).detail;
      if (detail?.topic !== "NOTIFICATION_UPDATED") return;

      void fetchUnreadCount();
      if (isOpenRef.current) {
        void loadNotifications(true);
      }
    };

    window.addEventListener(REALTIME_BROWSER_EVENT, handleRealtime);
    return () => {
      window.removeEventListener(REALTIME_BROWSER_EVENT, handleRealtime);
    };
  }, [fetchUnreadCount, loadNotifications]);

  const handleToggle = () => {
    const nextState = !isOpen;
    setIsOpen(nextState);
    if (nextState) {
      loadNotifications();
    }
  };

  // 3. Menangani penutupan popover lewat klik di luar atau tombol Esc
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    };

    const handleClickOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  // 4. Tandai satu notifikasi telah dibaca
  const handleItemClick = (notif: FormattedNotification) => {
    if (!notif.readAt) {
      startTransition(async () => {
        await markAsReadAction(notif.id);
        setNotifications((prev) =>
          prev.map((n) => (n.id === notif.id ? { ...n, readAt: new Date().toISOString() } : n))
        );
        setUnreadCount((prev) => Math.max(0, prev - 1));
      });
    }
    setIsOpen(false);
  };

  // 5. Tandai semua telah dibaca
  const handleMarkAllRead = () => {
    startTransition(async () => {
      await markAllAsReadAction();
      setNotifications((prev) =>
        prev.map((n) => ({ ...n, readAt: new Date().toISOString() }))
      );
      setUnreadCount(0);
    });
  };

  return (
    <div className="relative inline-block" ref={popoverRef}>
      {/* Tombol Lonceng */}
      <button
        type="button"
        onClick={handleToggle}
        aria-label={
          unreadCount > 0
            ? `${copy.notifications.unreadAriaLabel}: ${unreadCount}`
            : copy.notifications.title
        }
        className="relative p-2 rounded-lg text-[#1B1B1B] hover:bg-black/5 transition-colors focus:outline-none focus:ring-2 focus:ring-neutral-400"
      >
        <Bell className="w-5 h-5 text-[#1B1B1B]" strokeWidth={1.5} />
        {unreadCount > 0 && (
          <span className="absolute top-1 right-1 flex items-center justify-center min-w-4 h-4 px-1 rounded-full bg-[#1B1B1B] text-[#FFF9F0] text-[10px] font-bold leading-none">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {/* Pop-out Card Dropdown */}
      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-xl border border-neutral-200 z-50 overflow-hidden">
          {/* Header Popover */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-neutral-100 bg-neutral-50/50">
            <div className="flex items-center gap-2">
              <h4 className="text-xs font-bold text-[#1B1B1B] uppercase tracking-wider">
                {copy.notifications.title}
              </h4>
              {unreadCount > 0 && (
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-[#1B1B1B] text-[#FFF9F0]">
                  {unreadCount} baru
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                disabled={isPending}
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-neutral-600 hover:text-[#1B1B1B] transition-colors disabled:opacity-50"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>{copy.notifications.markAllRead}</span>
              </button>
            )}
          </div>

          {/* List Notifikasi */}
          <div className="max-h-[380px] overflow-y-auto divide-y divide-neutral-100">
            {isLoading ? (
              <div className="py-8 text-center text-xs text-neutral-500">
                {copy.notifications.loading}
              </div>
            ) : notifications.length === 0 ? (
              <div className="py-8 text-center text-xs text-neutral-500">
                {copy.notifications.empty}
              </div>
            ) : (
              notifications.map((notif) => {
                const isUnread = notif.readAt === null;
                return (
                  <Link
                    key={notif.id}
                    href={notif.link}
                    onClick={() => handleItemClick(notif)}
                    className={`block px-4 py-3 text-left transition-colors hover:bg-neutral-50 ${
                      isUnread ? "bg-neutral-50/80" : "bg-white"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-semibold text-[#1B1B1B]">
                        {notif.title}
                      </span>
                      <span className="text-[10px] text-neutral-400 whitespace-nowrap mt-0.5">
                        {notif.relativeTime}
                      </span>
                    </div>
                    <p className="text-xs text-neutral-600 mt-0.5 line-clamp-2">
                      {notif.message}
                    </p>
                    {isUnread && (
                      <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#1B1B1B] mt-1.5" />
                    )}
                  </Link>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

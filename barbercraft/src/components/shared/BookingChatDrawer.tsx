"use client";

import * as React from "react";
import { MessageSquare, Send, X, AlertCircle, CheckCheck, Lock } from "lucide-react";
import type { BookingStatus } from "@prisma/client";
import { copy } from "@/lib/copy";
import { getInitials } from "@/lib/format";
import {
  REALTIME_BROWSER_EVENT,
  type RealtimeClientEvent,
} from "@/lib/realtime";
import { sendBookingMessageAction } from "@/app/actions/chat";
import type { BookingMessageDTO } from "@/server/services/chat";

interface BookingChatDrawerProps {
  bookingId: string;
  bookingStatus: BookingStatus;
  shiftTitle: string;
  counterpartyName: string;
  initialUnreadCount?: number;
  compact?: boolean;
}

function formatTimeWib(dateInput: Date | string): string {
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Jakarta",
  }).format(date);
}

function formatDatePillWib(dateInput: Date | string): string {
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

export function BookingChatDrawer({
  bookingId,
  bookingStatus,
  shiftTitle,
  counterpartyName,
  initialUnreadCount = 0,
  compact = false,
}: BookingChatDrawerProps) {
  const [isOpen, setIsOpen] = React.useState(false);
  const [unreadCount, setUnreadCount] = React.useState(initialUnreadCount);
  const [prevInitialUnread, setPrevInitialUnread] = React.useState(initialUnreadCount);
  if (initialUnreadCount !== prevInitialUnread) {
    setPrevInitialUnread(initialUnreadCount);
    if (!isOpen) {
      setUnreadCount(initialUnreadCount);
    }
  }
  const [messages, setMessages] = React.useState<BookingMessageDTO[]>([]);
  const [currentUserId, setCurrentUserId] = React.useState<string | null>(null);
  const [canSend, setCanSend] = React.useState(
    bookingStatus === "INVITED" ||
      bookingStatus === "PENDING" ||
      bookingStatus === "AWAITING_PAYMENT" ||
      bookingStatus === "ACCEPTED"
  );
  const [isMaskedMode, setIsMaskedMode] = React.useState(bookingStatus !== "ACCEPTED");
  const [loading, setLoading] = React.useState(false);
  const [sending, setSending] = React.useState(false);
  const [draft, setDraft] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const bottomRef = React.useRef<HTMLDivElement | null>(null);

  const loadMessages = React.useCallback(async () => {
    try {
      const res = await fetch(`/api/bookings/${bookingId}/messages`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Gagal memuat pesan diskusi.");
        return;
      }
      setMessages(json.messages ?? []);
      setCurrentUserId(json.currentUserId ?? null);
      setCanSend(Boolean(json.canSend));
      setIsMaskedMode(Boolean(json.isMaskedMode));
      setUnreadCount(0);
    } catch {
      setError("Gagal terhubung ke server untuk memuat pesan.");
    }
  }, [bookingId]);

  React.useEffect(() => {
    if (!isOpen) return;
    let active = true;

    const runInitial = async () => {
      setLoading(true);
      setError(null);
      await loadMessages();
      if (active) setLoading(false);
    };
    void runInitial();

    const interval = window.setInterval(() => {
      void loadMessages();
    }, 15000);

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [isOpen, loadMessages]);

  React.useEffect(() => {
    const handleRealtime = (event: Event) => {
      const detail = (event as CustomEvent<RealtimeClientEvent>).detail;
      if (!detail) return;

      if (
        (detail.topic === "CHAT_UPDATED" || detail.topic === "BOOKING_UPDATED") &&
        (!detail.bookingId || detail.bookingId === bookingId) &&
        isOpen
      ) {
        void loadMessages();
      }
    };

    window.addEventListener(REALTIME_BROWSER_EVENT, handleRealtime);
    return () => {
      window.removeEventListener(REALTIME_BROWSER_EVENT, handleRealtime);
    };
  }, [bookingId, isOpen, loadMessages]);

  React.useEffect(() => {
    if (isOpen && messages.length > 0) {
      bottomRef.current?.scrollIntoView({ behavior: "auto" });
    }
  }, [isOpen, messages.length]);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || sending) return;

    setError(null);
    setSending(true);
    const res = await sendBookingMessageAction(bookingId, trimmed);
    setSending(false);

    if (!res.ok) {
      setError(res.error || "Gagal mengirim pesan.");
      return;
    }

    if (res.data?.message) {
      setMessages((prev) => [...prev, res.data!.message]);
    }
    setDraft("");
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className={`inline-flex items-center gap-1.5 rounded-[8px] border border-[#E6DFD3] bg-white hover:border-[#1B1B1B] text-[#1B1B1B] font-bold cursor-pointer transition-colors ${
          compact ? "px-2.5 py-1 text-[11px]" : "px-3.5 py-1.5 text-xs"
        }`}
      >
        <MessageSquare className={compact ? "w-3 h-3 text-[#F26B21]" : "w-3.5 h-3.5 text-[#F26B21]"} />
        <span>{copy.chat.openBtn}</span>
        {unreadCount > 0 && (
          <span className="px-1.5 py-0.5 rounded-[4px] bg-[#C0392B] text-white text-[10px] font-bold leading-none">
            {unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#1B1B1B]/50 flex items-center justify-center sm:p-6"
          onClick={() => setIsOpen(false)}
        >
          <div
            className="w-full h-full sm:h-[82vh] sm:max-w-3xl bg-[#F6F0E4] sm:border border-[#E6DFD3] sm:rounded-[12px] overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header ala WhatsApp Desktop */}
            <div className="px-4 py-3 bg-white border-b border-[#E6DFD3] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-full bg-[#FFF9F0] border border-[#E6DFD3] flex items-center justify-center text-[#F26B21] font-extrabold text-sm shrink-0">
                  {getInitials(counterpartyName)}
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-[#1B1B1B] truncate leading-tight">
                    {counterpartyName}
                  </h3>
                  <p className="text-xs text-[#5C5C5C] truncate mt-0.5">{shiftTitle}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label={copy.chat.closeBtn}
                className="w-9 h-9 rounded-full border border-[#E6DFD3] bg-[#FFF9F0] text-[#1B1B1B] hover:border-[#1B1B1B] flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Area Percakapan ala WhatsApp Desktop */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-4 space-y-2.5">
              {canSend && isMaskedMode && (
                <div className="flex justify-center mb-3">
                  <div className="inline-flex items-center gap-1.5 bg-white border border-[#E6DFD3] rounded-[8px] px-3 py-1.5 text-[11px] text-[#5C5C5C] max-w-lg text-center">
                    <Lock className="w-3 h-3 text-[#F26B21] shrink-0" />
                    <span>{copy.chat.antiBypassBanner}</span>
                  </div>
                </div>
              )}

              {loading ? (
                <p className="text-xs text-[#5C5C5C] text-center py-8">Memuat percakapan...</p>
              ) : messages.length === 0 ? (
                <div className="flex justify-center py-8">
                  <div className="bg-white border border-[#E6DFD3] rounded-[10px] px-5 py-3 text-center text-xs text-[#5C5C5C] max-w-sm">
                    {copy.chat.emptyMessages}
                  </div>
                </div>
              ) : (
                messages.map((msg, idx) => {
                  const isMine = currentUserId !== null && msg.senderId === currentUserId;
                  const currentDateLabel = formatDatePillWib(msg.createdAt);
                  const prevDateLabel =
                    idx > 0 ? formatDatePillWib(messages[idx - 1].createdAt) : null;
                  const showDatePill = idx === 0 || currentDateLabel !== prevDateLabel;

                  return (
                    <React.Fragment key={msg.id}>
                      {showDatePill && (
                        <div className="flex justify-center py-2">
                          <span className="bg-white border border-[#E6DFD3] text-[#5C5C5C] text-[11px] font-semibold px-3 py-1 rounded-[8px]">
                            {currentDateLabel}
                          </span>
                        </div>
                      )}

                      <div className={`flex ${isMine ? "justify-end" : "justify-start"}`}>
                        <div
                          className={`max-w-[82%] sm:max-w-[68%] px-3.5 py-2 border ${
                            isMine
                              ? "bg-[#FDECE2] border-[#F26B21]/40 rounded-[12px] rounded-tr-[2px]"
                              : "bg-white border-[#E6DFD3] rounded-[12px] rounded-tl-[2px]"
                          }`}
                        >
                          {!isMine && (
                            <p className="text-[11px] font-bold text-[#F26B21] mb-0.5">
                              {msg.sender.name}
                            </p>
                          )}

                          <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-0.5">
                            <p className="text-[13px] text-[#1B1B1B] leading-relaxed whitespace-pre-wrap break-words">
                              {msg.body}
                            </p>
                            <span className="inline-flex items-center gap-1 text-[10px] text-[#5C5C5C] ml-auto shrink-0 pt-0.5">
                              <span>{formatTimeWib(msg.createdAt)}</span>
                              {isMine && <CheckCheck className="w-3.5 h-3.5 text-[#0F5C3A]" />}
                            </span>
                          </div>

                          {msg.isMasked && (
                            <p className="text-[10px] text-[#C0392B] mt-1 font-medium">
                              {copy.chat.maskedNotice}
                            </p>
                          )}
                        </div>
                      </div>
                    </React.Fragment>
                  );
                })
              )}
              <div ref={bottomRef} />
            </div>

            {/* Composer Input Bar ala WhatsApp Desktop */}
            <div className="px-4 py-3 bg-white border-t border-[#E6DFD3] space-y-2 shrink-0">
              {error && (
                <div className="p-2.5 rounded-[8px] border border-[#C0392B] bg-[#FFF9F0] text-[#C0392B] text-xs flex items-center gap-2">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {canSend ? (
                <form onSubmit={handleSend} className="flex items-center gap-2.5">
                  <input
                    type="text"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    maxLength={500}
                    placeholder={copy.chat.inputPlaceholder}
                    className="flex-1 h-11 px-4 rounded-full border border-[#E6DFD3] bg-[#FFF9F0] text-sm text-[#1B1B1B] placeholder:text-[#8C8375] focus:outline-none focus:border-[#F26B21]"
                  />
                  <button
                    type="submit"
                    disabled={sending || !draft.trim()}
                    aria-label={sending ? copy.chat.sendingBtn : copy.chat.sendBtn}
                    className="w-11 h-11 rounded-full bg-[#F26B21] hover:bg-[#D85812] text-white inline-flex items-center justify-center cursor-pointer disabled:opacity-40 shrink-0 transition-colors"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              ) : (
                <div className="p-2.5 rounded-[8px] border border-[#E6DFD3] bg-[#FFF9F0] text-xs text-[#5C5C5C] text-center">
                  {copy.chat.readOnlyBanner}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

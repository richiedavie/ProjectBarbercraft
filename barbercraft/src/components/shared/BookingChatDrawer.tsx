"use client";

import * as React from "react";
import { MessageSquare, Send, X, AlertCircle } from "lucide-react";
import type { BookingStatus } from "@prisma/client";
import { copy } from "@/lib/copy";
import { formatDateTimeWib } from "@/lib/format";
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
    }, 5000);

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [isOpen, loadMessages]);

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
        <div className="fixed inset-0 z-50 bg-[#1B1B1B]/50 flex justify-end">
          <div className="w-full max-w-md bg-[#FFF9F0] border-l border-[#E6DFD3] h-full flex flex-col">
            {/* Header */}
            <div className="p-4 bg-white border-b border-[#E6DFD3] flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-[#1B1B1B] truncate">
                  {copy.chat.drawerTitle}: {counterpartyName}
                </h3>
                <p className="text-xs text-[#5C5C5C] truncate mt-0.5">{shiftTitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label={copy.chat.closeBtn}
                className="p-1.5 rounded-[8px] border border-[#E6DFD3] text-[#1B1B1B] hover:border-[#1B1B1B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {loading ? (
                <p className="text-xs text-[#5C5C5C] text-center py-6">Memuat percakapan...</p>
              ) : messages.length === 0 ? (
                <div className="bg-white border border-[#E6DFD3] rounded-[10px] p-5 text-center text-xs text-[#5C5C5C]">
                  {copy.chat.emptyMessages}
                </div>
              ) : (
                messages.map((msg) => {
                  const isMine = currentUserId !== null && msg.senderId === currentUserId;
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isMine ? "items-end" : "items-start"}`}
                    >
                      <div
                        className={`max-w-[85%] rounded-[10px] p-3 border bg-white ${
                          isMine ? "border-[#F26B21]" : "border-[#E6DFD3]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3 mb-1">
                          <span className="text-[11px] font-bold text-[#1B1B1B]">
                            {msg.sender.name}
                          </span>
                          <span className="text-[10px] text-[#5C5C5C]">
                            {formatDateTimeWib(msg.createdAt)}
                          </span>
                        </div>
                        <p className="text-xs text-[#1B1B1B] whitespace-pre-wrap break-words">
                          {msg.body}
                        </p>
                        {msg.isMasked && (
                          <p className="text-[10px] text-[#C0392B] mt-1 font-medium">
                            {copy.chat.maskedNotice}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={bottomRef} />
            </div>

            {/* Footer / Input */}
            <div className="p-4 bg-white border-t border-[#E6DFD3] space-y-2.5">
              {error && (
                <div className="p-2.5 rounded-[8px] border border-[#C0392B] bg-[#FFF9F0] text-[#C0392B] text-xs flex items-center gap-2">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {canSend ? (
                <>
                  {isMaskedMode && (
                    <div className="p-2.5 rounded-[8px] border border-[#E6DFD3] bg-[#FFF9F0] text-[11px] text-[#5C5C5C]">
                      {copy.chat.antiBypassBanner}
                    </div>
                  )}
                  <form onSubmit={handleSend} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      maxLength={500}
                      placeholder={copy.chat.inputPlaceholder}
                      className="flex-1 h-10 px-3 rounded-[8px] border border-[#E6DFD3] bg-[#FFF9F0] text-xs text-[#1B1B1B] focus:outline-none focus:border-[#F26B21]"
                    />
                    <button
                      type="submit"
                      disabled={sending || !draft.trim()}
                      className="h-10 px-4 rounded-[8px] bg-[#F26B21] hover:bg-[#D85812] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{sending ? copy.chat.sendingBtn : copy.chat.sendBtn}</span>
                    </button>
                  </form>
                </>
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


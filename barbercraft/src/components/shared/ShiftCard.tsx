import * as React from "react";
import Link from "next/link";
import { Calendar, Clock, Users } from "lucide-react";
import { formatDateId, formatRupiah, formatTimeRange } from "@/lib/format";
import { SkillChip } from "@/components/shared/Chips";
import { DeleteShiftButton } from "@/components/owner/DeleteShiftButton";
import { OwnerShiftCheckInBox } from "@/components/owner/OwnerShiftCheckInBox";
import { FavoriteCapsterButton } from "@/components/owner/FavoriteCapsterButton";
import { RebookCapsterModal } from "@/components/owner/RebookCapsterModal";
import { GiveTipModal } from "@/components/owner/GiveTipModal";
import { CapsterTierBadge, KycVerifiedBadge } from "@/components/shared/CapsterBadges";
import { BookingChatDrawer } from "@/components/shared/BookingChatDrawer";
import { copy } from "@/lib/copy";
import { cn } from "@/lib/utils";
import type { ShiftWithBookings } from "@/lib/queries/owner";

interface ShiftCardProps {
  shift: ShiftWithBookings;
  variant?: "owner" | "capster";
  actionButton?: React.ReactNode;
  className?: string;
}

export function ShiftCard({
  shift,
  variant = "owner",
  actionButton,
  className,
}: ShiftCardProps) {
  // Hitung jumlah booking yang ACCEPTED
  const acceptedBookings = shift.bookings?.filter((b) => b.status === "ACCEPTED") ?? [];
  const pendingOrInvitedBookings =
    shift.bookings?.filter((b) => b.status === "PENDING" || b.status === "INVITED") ?? [];
  const completedBookings = shift.bookings?.filter((b) => b.status === "COMPLETED") ?? [];
  const favoriteSet = new Set(shift.favoriteCapsterIds ?? []);
  const unreadByBooking = shift.unreadMessagesCountByBookingId ?? {};
  const acceptedCount = acceptedBookings.length;
  const isFilled = acceptedCount >= shift.capsterCount;

  return (
    <div
      className={cn(
        "bg-white border border-[#E6DFD3] rounded-[12px] p-5 flex flex-col justify-between transition-colors",
        className
      )}
    >
      <div>
        {/* Header: Title / Shop Name & Pay */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base text-[#1B1B1B]">{shift.title}</h3>
              {variant === "owner" && shift.status !== "CANCELLED" && shift.status !== "COMPLETED" && (
                <DeleteShiftButton
                  shiftId={shift.id}
                  hasBookings={Boolean(shift.bookings && shift.bookings.length > 0)}
                />
              )}
            </div>
            {variant === "owner" && (
              <div className="flex items-center gap-2 mt-1 text-xs text-[#5C5C5C]">
                {shift.status === "CANCELLED" ? (
                  <span className="font-semibold text-[#C0392B]">
                    Dibatalkan
                  </span>
                ) : shift.status === "COMPLETED" ? (
                  <span className="font-semibold text-[#5C5C5C]">
                    Selesai
                  </span>
                ) : (
                  <>
                    <span className="flex items-center gap-1">
                      <Users className="w-3.5 h-3.5" strokeWidth={1.5} />
                      <span>
                        {acceptedCount}/{shift.capsterCount} Capster terisi
                      </span>
                    </span>
                    <span>•</span>
                    <span
                      className={cn(
                        "font-semibold",
                        isFilled ? "text-[#0F5C3A]" : "text-[#F26B21]"
                      )}
                    >
                      {isFilled ? "Terisi" : "Terbuka"}
                    </span>
                  </>
                )}
              </div>
            )}
          </div>
          <div className="text-right shrink-0">
            <span className="font-bold text-base text-[#1B1B1B]">
              {formatRupiah(shift.payAmount)}
            </span>
            <span className="text-xs text-[#5C5C5C] block">/ shift</span>
          </div>
        </div>

        {/* Date and Time */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-4 pt-3 border-t border-[#E6DFD3]/60 text-xs text-[#5C5C5C]">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#5C5C5C] shrink-0" strokeWidth={1.5} />
            <span>{formatDateId(shift.date)}</span>
          </div>
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#5C5C5C] shrink-0" strokeWidth={1.5} />
            <span>
              {shift.startAt && shift.endAt
                ? formatTimeRange(new Date(shift.startAt), new Date(shift.endAt))
                : formatTimeRange(shift.startTime, shift.endTime)}
            </span>
          </div>
        </div>

        {/* Required Skills & Notes */}
        {shift.requiredSkills && shift.requiredSkills.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-3">
            {shift.requiredSkills.map((skill) => (
              <SkillChip key={skill} label={skill} />
            ))}
          </div>
        )}

        {shift.notes && (
          <p className="text-xs text-[#5C5C5C] mt-3 line-clamp-2 italic">
            &quot;{shift.notes}&quot;
          </p>
        )}

        {shift.cancelReason && (
          <p className="text-xs text-[#C0392B] mt-2 italic">
            Alasan Pembatalan: &quot;{shift.cancelReason}&quot;
          </p>
        )}

        {variant === "owner" &&
          shift.heldPaymentOrderId &&
          shift.escrowCreditAmount > 0 &&
          shift.status === "OPEN" && (
            <div className="mt-3 px-3 py-2 rounded-[8px] border border-[#0F5C3A] bg-[#0F5C3A]/10 text-[#0F5C3A] text-xs font-bold">
              {copy.urgent.escrowCreditBanner(formatRupiah(shift.escrowCreditAmount))}
            </div>
          )}

        {variant === "owner" && acceptedBookings.length > 0 && shift.checkInPin && (
          <div className="space-y-2">
            <OwnerShiftCheckInBox
              checkInPin={shift.checkInPin}
              acceptedBookings={acceptedBookings.map((b) => ({
                id: b.id,
                capsterName: b.capster?.user?.name || "Capster",
                checkedInAt: b.checkedInAt ?? null,
                checkInMethod: b.checkInMethod ?? null,
              }))}
            />
            <div className="flex flex-wrap gap-2">
              {acceptedBookings.map((b) => (
                <BookingChatDrawer
                  key={b.id}
                  bookingId={b.id}
                  bookingStatus={b.status}
                  shiftTitle={shift.title}
                  counterpartyName={b.capster?.user?.name || "Capster"}
                  initialUnreadCount={unreadByBooking[b.id] ?? 0}
                  compact
                />
              ))}
            </div>
          </div>
        )}

        {variant === "owner" &&
          (shift.status === "OPEN" || shift.status === "BOOKED") &&
          pendingOrInvitedBookings.length > 0 && (
            <div className="mt-3 pt-3 border-t border-[#E6DFD3]/60 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold uppercase text-[#5C5C5C]">
                  Pelamar & Undangan ({pendingOrInvitedBookings.length})
                </p>
                <Link
                  href="/owner/pelamar"
                  className="text-[11px] font-bold text-[#F26B21] hover:underline"
                >
                  Kelola Pelamar
                </Link>
              </div>
              <div className="space-y-1.5">
                {pendingOrInvitedBookings.map((b) => {
                  const isFav = favoriteSet.has(b.capsterId);
                  const canFavorite =
                    Boolean(b.capster?.isProfileVisible) && !b.capster?.user?.suspendedAt;
                  return (
                    <div
                      key={b.id}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-[8px] border border-[#E6DFD3] bg-[#FFF9F0] flex-wrap"
                    >
                      <div className="flex items-center gap-2 flex-wrap min-w-0">
                        <Link
                          href={`/owner/capster/${b.capsterId}`}
                          className="text-xs font-bold text-[#1B1B1B] hover:underline truncate"
                        >
                          {b.capster?.user?.name || "Capster"}
                        </Link>
                        <CapsterTierBadge tier={b.capster?.tier} compact />
                        <KycVerifiedBadge kycStatus={b.capster?.kycStatus} compact />
                        {isFav && (
                          <span className="px-2 py-0.5 rounded-[6px] border border-[#F26B21] bg-white text-[#F26B21] text-[10px] font-bold">
                            {copy.favorites.favoriteBadge}
                          </span>
                        )}
                        <span className="text-[11px] text-[#5C5C5C]">
                          • {b.status === "INVITED" ? "Diundang" : "Menunggu"}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <BookingChatDrawer
                          bookingId={b.id}
                          bookingStatus={b.status}
                          shiftTitle={shift.title}
                          counterpartyName={b.capster?.user?.name || "Capster"}
                          initialUnreadCount={unreadByBooking[b.id] ?? 0}
                          compact
                        />
                        {canFavorite && (
                          <FavoriteCapsterButton
                            capsterProfileId={b.capsterId}
                            initialIsFavorite={isFav}
                            compact
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

        {variant === "owner" && completedBookings.length > 0 && (
          <div className="mt-3 pt-3 border-t border-[#E6DFD3]/60 space-y-2">
            <p className="text-[11px] font-bold uppercase text-[#5C5C5C]">
              Riwayat Capster Selesai ({completedBookings.length})
            </p>
            <div className="space-y-2">
              {completedBookings.map((b) => {
                const isFav = favoriteSet.has(b.capsterId);
                const canRebook =
                  Boolean(b.capster?.isProfileVisible) && !b.capster?.user?.suspendedAt;
                return (
                  <div
                    key={b.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-[8px] border border-[#E6DFD3] bg-[#FFF9F0] flex-wrap"
                  >
                    <div className="flex items-center gap-2 flex-wrap min-w-0">
                      <Link
                        href={`/owner/capster/${b.capsterId}`}
                        className="text-xs font-bold text-[#1B1B1B] hover:underline truncate"
                      >
                        {b.capster?.user?.name || "Capster"}
                      </Link>
                      {isFav && (
                        <span className="px-2 py-0.5 rounded-[6px] border border-[#F26B21] bg-white text-[#F26B21] text-[10px] font-bold">
                          {copy.favorites.favoriteBadge}
                        </span>
                      )}
                    </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        {b.tip ? (
                          <span className="px-2 py-0.5 rounded-[6px] border border-[#0F5C3A] bg-white text-[#0F5C3A] text-[10px] font-bold">
                            {b.tip.status === "PAID" || b.tip.status === "DISBURSED"
                              ? copy.tips.tipSentBadge(formatRupiah(b.tip.amount))
                              : copy.tips.tipPendingBadge(formatRupiah(b.tip.amount))}
                          </span>
                        ) : (
                          <GiveTipModal
                            bookingId={b.id}
                            capsterName={b.capster?.user?.name || "Capster"}
                            shiftTitle={shift.title}
                            compact
                          />
                        )}
                        <Link
                          href={`/invoice/${b.id}`}
                          className="px-2.5 py-1 rounded-[8px] border border-[#E6DFD3] bg-white text-[#1B1B1B] text-[11px] font-bold hover:border-[#1B1B1B]"
                        >
                          {copy.invoice.viewBtn}
                        </Link>
                        {canRebook && (
                          <>
                            <FavoriteCapsterButton
                              capsterProfileId={b.capsterId}
                              initialIsFavorite={isFav}
                              compact
                            />
                            <RebookCapsterModal
                              capsterProfileId={b.capsterId}
                              capsterName={b.capster?.user?.name || "Capster"}
                              capsterAvailableDays={b.capster?.availableDays ?? [0, 1, 2, 3, 4, 5, 6]}
                              capsterBlackoutDates={b.capster?.blackoutDates ?? []}
                              compact
                              defaultShift={{
                                title: shift.title,
                                startTime: shift.startTime,
                                endTime: shift.endTime,
                                payAmount: shift.payAmount,
                                requiredSkills: shift.requiredSkills ?? [],
                                minExperienceYears: shift.minExperienceYears,
                              }}
                            />
                          </>
                        )}
                      </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Action Area */}
      {actionButton && <div className="mt-4 pt-3 border-t border-[#E6DFD3]/60">{actionButton}</div>}
    </div>
  );
}


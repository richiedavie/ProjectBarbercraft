"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Star, Check, MessageSquare, Clock, Calendar, X, AlertCircle, Ban, Wallet } from "lucide-react";
import { SkillChip } from "@/components/shared/Chips";
import { formatDateId, formatRupiah, formatTimeRange, formatWhatsAppLink, getInitials } from "@/lib/format";
import { copy } from "@/lib/copy";
import { acceptApplicantAction, rejectApplicantAction, cancelBookingOwnerAction, decideCounterOfferAction } from "@/app/(owner)/owner/pelamar/actions";
import { CancelReasonModal } from "@/components/shared/CancelReasonModal";
import { FavoriteCapsterButton } from "@/components/owner/FavoriteCapsterButton";
import { RebookCapsterModal } from "@/components/owner/RebookCapsterModal";
import { MarkPaidModal } from "@/components/owner/MarkPaidModal";
import { CapsterTierBadge, KycVerifiedBadge } from "@/components/shared/CapsterBadges";
import { BookingChatDrawer } from "@/components/shared/BookingChatDrawer";
import type { ApplicantItem } from "@/lib/queries/owner";

interface ApplicantCardProps {
  applicant: ApplicantItem;
}

export function ApplicantCard({ applicant }: ApplicantCardProps) {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [error, setError] = React.useState<string | null>(null);
  const [isCancelModalOpen, setIsCancelModalOpen] = React.useState(false);
  const [isRejectModalOpen, setIsRejectModalOpen] = React.useState(false);
  const [isMarkPaidModalOpen, setIsMarkPaidModalOpen] = React.useState(false);

  const { capster, shift, status } = applicant;

  // Format link WhatsApp menggunakan normalizer terpusat
  const waMessage = `Halo ${capster.name}, selamat! Lamaran Anda untuk shift "${shift.title}" pada ${formatDateId(shift.date)} di barbershop kami telah diterima.`;
  const waUrl = formatWhatsAppLink(capster.whatsapp, waMessage);

  const handleAccept = () => {
    setError(null);
    startTransition(async () => {
      const res = await acceptApplicantAction(applicant.id);
      if (!res.ok) {
        setError(res.error || "Gagal menerima pelamar.");
      } else if (res.data?.status === "AWAITING_PAYMENT") {
        router.push(`/owner/pembayaran/${res.data.bookingId}`);
      }
    });
  };

  const handleReject = (reason: string) => {
    setError(null);
    startTransition(async () => {
      const res = await rejectApplicantAction({
        bookingId: applicant.id,
        reason,
      });
      if (!res.ok) {
        setError(res.error || "Gagal menolak pelamar.");
      } else {
        setIsRejectModalOpen(false);
      }
    });
  };

  const handleCancelAccepted = (reason: string) => {
    setError(null);
    startTransition(async () => {
      const res = await cancelBookingOwnerAction({
        bookingId: applicant.id,
        reason,
      });
      if (!res.ok) {
        setError(res.error || "Gagal membatalkan booking.");
      } else {
        setIsCancelModalOpen(false);
      }
    });
  };

  const handleMarkPaid = () => {
    if (!applicant.transaction?.id) return;
    setIsMarkPaidModalOpen(true);
  };

  const handleDecideCounterOffer = (decision: "ACCEPT" | "REJECT") => {
    setError(null);
    startTransition(async () => {
      const res = await decideCounterOfferAction({
        bookingId: applicant.id,
        decision,
      });
      if (!res.ok) {
        setError(res.error || "Gagal memproses negosiasi tarif.");
      } else if (res.data?.status === "AWAITING_PAYMENT") {
        router.push(`/owner/pembayaran/${res.data.bookingId}`);
      }
    });
  };

  return (
    <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5 sm:p-6 transition-all duration-200">
      {error && (
        <div className="mb-4 p-3 rounded-[8px] bg-[#C0392B]/10 border border-[#C0392B]/20 text-[#C0392B] text-xs font-medium flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        {/* Capster Info & Avatar */}
        <div className="flex items-start gap-3.5">
          {/* Avatar */}
          <Link
            href={`/owner/capster/${capster.id}`}
            className="w-12 h-12 rounded-full bg-[#FDE8D8] text-[#F26B21] border border-[#F26B21]/30 flex items-center justify-center font-bold text-sm shrink-0 overflow-hidden hover:opacity-90 transition-opacity"
          >
            {capster.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={capster.avatarUrl}
                alt={capster.name}
                className="w-full h-full object-cover"
              />
            ) : (
              <span>{getInitials(capster.name)}</span>
            )}
          </Link>

          {/* Details */}
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <Link
                href={`/owner/capster/${capster.id}`}
                className="text-base font-bold text-[#1B1B1B] hover:underline"
              >
                {capster.name}
              </Link>
              {capster.isFavorite && (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-[6px] bg-[#FFF9F0] border border-[#F26B21] text-[#F26B21]">
                  {copy.favorites.favoriteBadge}
                </span>
              )}
              <CapsterTierBadge tier={capster.tier} compact />
              <KycVerifiedBadge kycStatus={capster.kycStatus} compact />
              {capster.experienceYears && (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-[6px] bg-[#FFF9F0] border border-[#E6DFD3] text-[#5C5C5C]">
                  {capster.experienceYears} thn exp
                </span>
              )}
            </div>

            {/* Metrik: Rating ulasan & Shift selesai */}
            <div className="flex items-center gap-3 mt-1 text-xs text-[#5C5C5C]">
              {capster.rating !== null ? (
                <span className="inline-flex items-center gap-1 font-bold text-[#1B1B1B]">
                  <Star className="w-3.5 h-3.5 fill-[#F26B21] text-[#F26B21]" />
                  {capster.rating.toFixed(1)}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 font-medium text-[#5C5C5C] bg-[#FFF9F0] px-2 py-0.5 rounded-[4px] border border-[#E6DFD3]">
                  Baru
                </span>
              )}
              <span>•</span>
              <span>{capster.completedShiftsCount} shift selesai</span>
            </div>

            {/* Skills */}
            {capster.skills.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2.5">
                {capster.skills.map((skill) => (
                  <SkillChip key={skill} label={skill} className="text-[11px] px-2.5 py-1" />
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Shift detail snippet */}
        <div className="sm:text-right p-3 sm:p-0 bg-[#FFF9F0] sm:bg-transparent rounded-[8px] border border-[#E6DFD3] sm:border-0">
          <p className="text-xs font-semibold text-[#5C5C5C]">Shift yang Dilamar:</p>
          <p className="text-sm font-bold text-[#1B1B1B] mt-0.5">{shift.title}</p>
          <div className="flex items-center sm:justify-end gap-2 mt-1 text-xs text-[#5C5C5C]">
            <span className="inline-flex items-center gap-1">
              <Calendar className="w-3 h-3 text-[#5C5C5C]" />
              {formatDateId(shift.date)}
            </span>
            <span>•</span>
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3 h-3 text-[#5C5C5C]" />
              {shift.startAt && shift.endAt
                ? formatTimeRange(new Date(shift.startAt), new Date(shift.endAt))
                : `${shift.startTime} - ${shift.endTime}`}
            </span>
          </div>
          <p className="text-xs font-bold text-[#F26B21] mt-1.5">
            {formatRupiah(applicant.agreedPayAmount ?? shift.payAmount)} / shift
          </p>
          {applicant.counterOfferStatus === "PENDING" && applicant.proposedPayAmount && (
            <div className="mt-2 p-2 rounded-[8px] border border-[#F26B21] bg-[#FFF9F0] text-left sm:text-right space-y-1">
              <span className="inline-block text-[11px] font-bold text-[#F26B21]">
                {copy.negotiation.badgePending(formatRupiah(applicant.proposedPayAmount))}
              </span>
              {applicant.counterOfferReason && (
                <p className="text-[11px] text-[#5C5C5C] italic">
                  &quot;{applicant.counterOfferReason}&quot;
                </p>
              )}
            </div>
          )}
          {applicant.counterOfferStatus === "ACCEPTED" && applicant.agreedPayAmount && (
            <span className="inline-block mt-1 px-2 py-0.5 rounded-[6px] border border-[#0F5C3A] bg-[#FFF9F0] text-[#0F5C3A] text-[10px] font-bold">
              {copy.negotiation.badgeAccepted(formatRupiah(applicant.agreedPayAmount))}
            </span>
          )}
        </div>
      </div>

      {/* Divider */}
      <div className="border-t border-[#E6DFD3] my-4" />

      {/* Action Footer */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="text-xs text-[#5C5C5C]">
            Diajukan pada {formatDateId(applicant.appliedAt)}
          </span>
          {capster.isProfileVisible && !capster.isSuspended && (
            <FavoriteCapsterButton
              capsterProfileId={capster.id}
              initialIsFavorite={capster.isFavorite}
              compact
            />
          )}
          <BookingChatDrawer
            bookingId={applicant.id}
            bookingStatus={status}
            shiftTitle={shift.title}
            counterpartyName={capster.name}
            initialUnreadCount={applicant.unreadMessagesCount ?? 0}
            compact
          />
        </div>

        {/* Action Buttons based on status */}
        <div className="flex items-center gap-2 w-full sm:w-auto">
          {status === "PENDING" && (
            <>
              <button
                type="button"
                onClick={() => setIsRejectModalOpen(true)}
                disabled={isPending}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2 border border-[#E6DFD3] hover:border-[#C0392B] hover:text-[#C0392B] text-xs font-bold rounded-[8px] text-[#5C5C5C] bg-white transition-all cursor-pointer disabled:opacity-50"
              >
                <X className="w-3.5 h-3.5" />
                <span>{copy.ownerApplicants.reject}</span>
              </button>

              {shift.status === "BOOKED" ? (
                <button
                  type="button"
                  disabled
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-neutral-100 text-[#5C5C5C] border border-[#E6DFD3] text-xs font-bold rounded-[8px] cursor-not-allowed"
                >
                  <span>Kuota penuh</span>
                </button>
              ) : applicant.counterOfferStatus === "PENDING" ? (
                <>
                  <button
                    type="button"
                    onClick={() => handleDecideCounterOffer("REJECT")}
                    disabled={isPending}
                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1 px-3 py-2 border border-[#E6DFD3] text-xs font-bold rounded-[8px] text-[#5C5C5C] bg-white cursor-pointer disabled:opacity-50"
                  >
                    <span>{copy.negotiation.rejectBtn}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDecideCounterOffer("ACCEPT")}
                    disabled={isPending}
                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1 px-3 py-2 bg-[#F26B21] text-white text-xs font-bold rounded-[8px] cursor-pointer disabled:opacity-50"
                  >
                    <span>{copy.negotiation.acceptBtn}</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={handleAccept}
                  disabled={isPending}
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#0F5C3A] hover:bg-[#0c492e] text-white text-xs font-bold rounded-[8px] transition-all cursor-pointer disabled:opacity-50"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{copy.ownerApplicants.accept}</span>
                </button>
              )}
            </>
          )}

          {status === "AWAITING_PAYMENT" && (
            <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end flex-wrap">
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-[#FFF9F0] text-[#F26B21] text-xs font-bold border border-[#F26B21]">
                <Clock className="w-3.5 h-3.5" />
                <span>{copy.escrow.awaitingPaymentOwnerBadge}</span>
              </div>
              <Link
                href={`/owner/pembayaran/${applicant.id}`}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[8px] bg-[#F26B21] hover:bg-[#D85812] text-white text-xs font-bold"
              >
                <Wallet className="w-3.5 h-3.5" />
                <span>{copy.escrow.payNowBtn}</span>
              </Link>
            </div>
          )}

          {status === "ACCEPTED" && (
            <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end flex-wrap">
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-[#0F5C3A]/10 text-[#0F5C3A] text-xs font-bold border border-[#0F5C3A]/20">
                <Check className="w-3.5 h-3.5" />
                <span>{copy.ownerApplicants.acceptedStatus}</span>
              </div>

              {capster.whatsapp && (
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[8px] bg-[#0F5C3A] hover:bg-[#0c492e] text-white text-xs font-bold transition-all cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Hubungi via WhatsApp</span>
                </a>
              )}

              <button
                type="button"
                onClick={() => setIsCancelModalOpen(true)}
                disabled={isPending}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[8px] border border-[#C0392B]/30 text-[#C0392B] hover:bg-red-50 text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
              >
                <Ban className="w-3.5 h-3.5" />
                <span>Batalkan Capster</span>
              </button>
            </div>
          )}

          {status === "REJECTED" && (
            <div className="text-right">
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-neutral-100 text-[#5C5C5C] text-xs font-bold border border-[#E6DFD3]">
                <X className="w-3.5 h-3.5" />
                <span>{copy.ownerApplicants.tabs.rejected}</span>
              </div>
              {applicant.cancelReason && (
                <p className="text-xs text-[#5C5C5C] mt-1 italic">
                  Alasan: {applicant.cancelReason}
                </p>
              )}
            </div>
          )}

          {status === "COMPLETED" && (
            <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end flex-wrap">
              {applicant.transaction?.status === "COMPLETED" ? (
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-[#0F5C3A]/10 text-[#0F5C3A] text-xs font-bold border border-[#0F5C3A]/20">
                  <Check className="w-3.5 h-3.5" />
                  <span>{copy.ownerPayment.statusPaid}</span>
                </div>
              ) : applicant.transaction?.status === "AWAITING_CONFIRMATION" ? (
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-[#FFF9F0] text-[#F26B21] text-xs font-bold border border-[#F26B21]">
                  <Clock className="w-3.5 h-3.5" />
                  <span>{copy.payroll.statusAwaiting}</span>
                </div>
              ) : applicant.transaction ? (
                <button
                  type="button"
                  onClick={handleMarkPaid}
                  disabled={isPending}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[8px] bg-[#0F5C3A] hover:bg-[#0c492e] text-white text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{isPending ? "Memproses..." : copy.ownerPayment.markPaidBtn}</span>
                </button>
              ) : (
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-neutral-100 text-[#5C5C5C] text-xs font-bold border border-[#E6DFD3]">
                  <span>Selesai</span>
                </div>
              )}
              {capster.isProfileVisible && !capster.isSuspended && (
                <RebookCapsterModal
                  capsterProfileId={capster.id}
                  capsterName={capster.name}
                  capsterAvailableDays={capster.availableDays}
                  capsterBlackoutDates={capster.blackoutDates}
                  compact
                  defaultShift={{
                    title: shift.title,
                    startTime: shift.startTime,
                    endTime: shift.endTime,
                    payAmount: shift.payAmount,
                    requiredSkills: [],
                  }}
                />
              )}
              <Link
                href={`/invoice/${applicant.id}`}
                className="inline-flex items-center px-3 py-1.5 rounded-[8px] border border-[#E6DFD3] bg-white text-xs font-bold text-[#1B1B1B] hover:border-[#1B1B1B]"
              >
                {copy.invoice.viewBtn}
              </Link>
            </div>
          )}

          {status === "CANCELLED" && (
            <div className="text-right">
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-neutral-100 text-[#5C5C5C] text-xs font-bold border border-[#E6DFD3]">
                <Ban className="w-3.5 h-3.5" />
                <span>Dibatalkan</span>
              </div>
              {applicant.cancelReason && (
                <p className="text-xs text-[#5C5C5C] mt-1 italic">
                  Alasan: {applicant.cancelReason}
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      <CancelReasonModal
        isOpen={isCancelModalOpen}
        title="Batalkan Booking Capster"
        onClose={() => setIsCancelModalOpen(false)}
        onConfirm={handleCancelAccepted}
        isPending={isPending}
      />

      <CancelReasonModal
        isOpen={isRejectModalOpen}
        title={copy.rejectModal.title}
        reasonLabel={copy.rejectModal.reasonLabel}
        reasonPlaceholder={copy.rejectModal.reasonPlaceholder}
        confirmLabel={copy.rejectModal.confirmBtn}
        onClose={() => setIsRejectModalOpen(false)}
        onConfirm={handleReject}
        isPending={isPending}
      />

      {applicant.transaction && isMarkPaidModalOpen && (
        <MarkPaidModal
          isOpen={isMarkPaidModalOpen}
          onClose={() => setIsMarkPaidModalOpen(false)}
          transactionId={applicant.transaction.id}
          capsterName={capster.name}
          shiftTitle={shift.title}
          amount={applicant.transaction.amount}
          onSuccess={() => router.refresh()}
        />
      )}
    </div>
  );
}


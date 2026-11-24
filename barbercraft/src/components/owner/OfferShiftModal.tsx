"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, Send, X } from "lucide-react";
import { inviteCapsterToShiftAction } from "@/app/(owner)/owner/offers/actions";
import { copy } from "@/lib/copy";
import { formatDateId, formatRupiah, formatTimeRange } from "@/lib/format";
import type { CapsterUnavailableReason } from "@/lib/availability";

export interface InvitableShiftOption {
  id: string;
  title: string;
  date: string;
  startAt: string;
  endAt: string;
  payAmount: number;
  isAvailableOnDate?: boolean;
  unavailableReason?: CapsterUnavailableReason;
  wibDate?: string;
  wibDayOfWeek?: number;
}

interface OfferShiftModalProps {
  capsterProfileId: string;
  availableShifts: InvitableShiftOption[];
}

export function OfferShiftModal({
  capsterProfileId,
  availableShifts,
}: OfferShiftModalProps) {
  const [open, setOpen] = React.useState(false);
  const [selectedShiftId, setSelectedShiftId] = React.useState(
    availableShifts[0]?.id ?? ""
  );
  const [notes, setNotes] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);

  const selectedShift = React.useMemo(
    () => availableShifts.find((s) => s.id === selectedShiftId) ?? null,
    [availableShifts, selectedShiftId]
  );

  const availabilityWarning = React.useMemo(() => {
    if (!selectedShift || selectedShift.isAvailableOnDate !== false) {
      return null;
    }
    if (selectedShift.unavailableReason === "BLACKOUT_DATE") {
      return copy.availability.offerBlackoutWarning(formatDateId(selectedShift.startAt));
    }
    const dayIdx = selectedShift.wibDayOfWeek ?? 0;
    const dayName = copy.availability.dayFullLabels[dayIdx] ?? "tersebut";
    return copy.availability.offerDayOffWarning(dayName);
  }, [selectedShift]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedShiftId) return;

    setError(null);
    setSuccess(null);
    setSubmitting(true);

    const res = await inviteCapsterToShiftAction({
      shiftId: selectedShiftId,
      capsterProfileId,
      notes: notes.trim() || undefined,
    });

    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || "Gagal mengirim tawaran shift.");
      return;
    }

    setSuccess(copy.directOffer.successMsg);
    setNotes("");
    setTimeout(() => {
      setOpen(false);
      setSuccess(null);
    }, 900);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[8px] bg-[#F26B21] text-white text-xs font-bold hover:opacity-90 shrink-0 cursor-pointer"
      >
        <Send className="w-4 h-4" />
        <span>{copy.directOffer.offerBtn}</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md bg-white border border-[#E6DFD3] rounded-[12px] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#1B1B1B]">
                {copy.directOffer.modalTitle}
              </h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1 text-[#5C5C5C] hover:text-[#1B1B1B]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {error && (
              <div className="p-3 rounded-[8px] border border-[#C0392B] bg-[#FFF9F0] text-xs font-medium text-[#C0392B]">
                {error}
              </div>
            )}
            {success && (
              <div className="p-3 rounded-[8px] border border-[#0F5C3A] bg-[#FFF9F0] text-xs font-medium text-[#0F5C3A]">
                {success}
              </div>
            )}

            {availableShifts.length === 0 ? (
              <div className="space-y-4 py-2">
                <p className="text-sm text-[#5C5C5C]">
                  {copy.directOffer.emptyShiftsHeading}
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="px-4 py-2 rounded-[8px] border border-[#E6DFD3] text-xs font-semibold text-[#1B1B1B]"
                  >
                    {copy.directOffer.cancelBtn}
                  </button>
                  <Link
                    href="/owner/shift/baru"
                    className="px-4 py-2 rounded-[8px] bg-[#F26B21] text-white text-xs font-bold"
                  >
                    {copy.directOffer.createShiftShortcut}
                  </Link>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#1B1B1B] mb-1.5">
                    {copy.directOffer.selectShiftLabel}
                  </label>
                  <select
                    value={selectedShiftId}
                    onChange={(e) => setSelectedShiftId(e.target.value)}
                    className="w-full rounded-[8px] border border-[#E6DFD3] bg-[#FFF9F0] px-3 py-2 text-sm text-[#1B1B1B]"
                  >
                    {availableShifts.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title} • {formatDateId(s.startAt)} (
                        {formatTimeRange(new Date(s.startAt), new Date(s.endAt))}) •{" "}
                        {formatRupiah(s.payAmount)}
                      </option>
                    ))}
                  </select>
                </div>

                {availabilityWarning && (
                  <div className="p-3 rounded-[8px] border border-[#F26B21] bg-[#FFF9F0] text-xs font-medium text-[#1B1B1B] flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-[#F26B21] shrink-0 mt-0.5" />
                    <span>{availabilityWarning}</span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-[#1B1B1B] mb-1.5">
                    {copy.directOffer.notesLabel}
                  </label>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    rows={3}
                    maxLength={300}
                    placeholder={copy.directOffer.notesPlaceholder}
                    className="w-full rounded-[8px] border border-[#E6DFD3] bg-[#FFF9F0] px-3 py-2 text-sm text-[#1B1B1B]"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="px-4 py-2 rounded-[8px] border border-[#E6DFD3] text-xs font-semibold text-[#1B1B1B]"
                  >
                    {copy.directOffer.cancelBtn}
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-4 py-2 rounded-[8px] bg-[#F26B21] text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
                  >
                    {submitting
                      ? copy.directOffer.sendingBtn
                      : copy.directOffer.sendOfferBtn}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}

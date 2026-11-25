"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, RotateCcw, X } from "lucide-react";
import { rebookFavoriteCapsterAction } from "@/app/(owner)/owner/offers/actions";
import { checkCapsterAvailabilityForDate } from "@/lib/availability";
import { copy } from "@/lib/copy";
import { formatDateId, formatRupiah, getWibDateString } from "@/lib/format";
import { MoneyInput } from "@/components/shared/FormComponents";
import { SkillChip } from "@/components/shared/Chips";

export interface RebookShiftDefaults {
  title: string;
  startTime: string;
  endTime: string;
  payAmount: number;
  requiredSkills: string[];
  minExperienceYears?: number | null;
}

interface RebookCapsterModalProps {
  capsterProfileId: string;
  capsterName: string;
  capsterAvailableDays?: number[];
  capsterBlackoutDates?: string[];
  defaultShift: RebookShiftDefaults;
  compact?: boolean;
}

export function RebookCapsterModal({
  capsterProfileId,
  capsterName,
  capsterAvailableDays = [0, 1, 2, 3, 4, 5, 6],
  capsterBlackoutDates = [],
  defaultShift,
  compact = false,
}: RebookCapsterModalProps) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);

  const [todayWib] = React.useState(() => getWibDateString(new Date()));

  const [title, setTitle] = React.useState(defaultShift.title);
  const [date, setDate] = React.useState(() =>
    getWibDateString(new Date(Date.now() + 24 * 60 * 60 * 1000))
  );
  const [startTime, setStartTime] = React.useState(defaultShift.startTime);
  const [endTime, setEndTime] = React.useState(defaultShift.endTime);
  const [payAmount, setPayAmount] = React.useState(defaultShift.payAmount);
  const [notes, setNotes] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);

  const availabilityStatus = React.useMemo(() => {
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
    return checkCapsterAvailabilityForDate(
      {
        availableDays: capsterAvailableDays,
        blackoutDates: capsterBlackoutDates,
      },
      `${date}T12:00:00+07:00`
    );
  }, [date, capsterAvailableDays, capsterBlackoutDates]);

  const availabilityMessage = React.useMemo(() => {
    if (!availabilityStatus) return null;
    if (availabilityStatus.isAvailableOnDate) {
      return {
        ok: true,
        text: copy.favorites.rebookAvailableMsg,
      };
    }
    if (availabilityStatus.reason === "BLACKOUT_DATE") {
      return {
        ok: false,
        text: copy.availability.offerBlackoutWarning(
          formatDateId(`${availabilityStatus.wibDate}T12:00:00+07:00`)
        ),
      };
    }
    const dayName =
      copy.availability.dayFullLabels[availabilityStatus.wibDayOfWeek] ?? "tersebut";
    return {
      ok: false,
      text: copy.availability.offerDayOffWarning(dayName),
    };
  }, [availabilityStatus]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSubmitting(true);

    const res = await rebookFavoriteCapsterAction({
      capsterProfileId,
      title: title.trim(),
      date,
      startTime: startTime.trim(),
      endTime: endTime.trim(),
      payAmount,
      requiredSkills: defaultShift.requiredSkills,
      minExperienceYears: defaultShift.minExperienceYears ?? null,
      notes: notes.trim() || undefined,
    });

    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || "Gagal mengirim tawaran panggil lagi.");
      return;
    }

    setSuccess(copy.favorites.rebookSuccessMsg);
    setNotes("");
    router.refresh();
    setTimeout(() => {
      setOpen(false);
      setSuccess(null);
    }, 900);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError(null);
          setSuccess(null);
          setOpen(true);
        }}
        className={
          compact
            ? "inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-[#F26B21] hover:bg-[#D85812] text-white text-xs font-bold cursor-pointer"
            : "inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-[8px] bg-[#F26B21] hover:bg-[#D85812] text-white text-xs font-bold cursor-pointer"
        }
      >
        <RotateCcw className="w-3.5 h-3.5" />
        <span>{copy.favorites.rebookBtn}</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white border border-[#E6DFD3] rounded-[12px] p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#1B1B1B]">
                {copy.favorites.rebookModalTitle}
              </h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1 text-[#5C5C5C] hover:text-[#1B1B1B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-[8px] border border-[#E6DFD3] bg-[#FFF9F0] flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold uppercase text-[#5C5C5C]">
                  {copy.favorites.rebookCapsterLabel}
                </p>
                <p className="text-sm font-bold text-[#1B1B1B]">{capsterName}</p>
              </div>
              <span className="text-xs font-bold text-[#F26B21]">
                {formatRupiah(payAmount)}
              </span>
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

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-[#1B1B1B] mb-1">
                  {copy.favorites.rebookTitleLabel}
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                  minLength={3}
                  className="w-full h-10 px-3 rounded-[8px] border border-[#E6DFD3] bg-white text-sm text-[#1B1B1B] outline-none focus:border-[#F26B21]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1B1B1B] mb-1">
                  {copy.favorites.rebookDateLabel}
                </label>
                <input
                  type="date"
                  min={todayWib}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                  className="w-full h-10 px-3 rounded-[8px] border border-[#E6DFD3] bg-white text-sm text-[#1B1B1B] outline-none focus:border-[#F26B21]"
                />
              </div>

              {availabilityMessage && (
                <div
                  className={`p-3 rounded-[8px] border bg-[#FFF9F0] text-xs font-medium flex items-start gap-2 ${
                    availabilityMessage.ok
                      ? "border-[#0F5C3A] text-[#0F5C3A]"
                      : "border-[#F26B21] text-[#1B1B1B]"
                  }`}
                >
                  {availabilityMessage.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-[#0F5C3A] shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-[#F26B21] shrink-0 mt-0.5" />
                  )}
                  <span>{availabilityMessage.text}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#1B1B1B] mb-1">
                    {copy.favorites.rebookStartTimeLabel}
                  </label>
                  <input
                    type="text"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    required
                    placeholder="10.00"
                    className="w-full h-10 px-3 rounded-[8px] border border-[#E6DFD3] bg-white text-sm text-[#1B1B1B] outline-none focus:border-[#F26B21]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#1B1B1B] mb-1">
                    {copy.favorites.rebookEndTimeLabel}
                  </label>
                  <input
                    type="text"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    required
                    placeholder="18.00"
                    className="w-full h-10 px-3 rounded-[8px] border border-[#E6DFD3] bg-white text-sm text-[#1B1B1B] outline-none focus:border-[#F26B21]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1B1B1B] mb-1">
                  {copy.favorites.rebookPayAmountLabel}
                </label>
                <MoneyInput value={payAmount} onChange={setPayAmount} />
              </div>

              {defaultShift.requiredSkills.length > 0 && (
                <div>
                  <p className="text-xs font-bold text-[#1B1B1B] mb-1.5">
                    {copy.favorites.rebookSkillsLabel}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {defaultShift.requiredSkills.map((skill) => (
                      <SkillChip key={skill} label={skill} className="text-[11px] px-2.5 py-1" />
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-[#1B1B1B] mb-1">
                  {copy.favorites.rebookNotesLabel}
                </label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  maxLength={300}
                  placeholder={copy.favorites.rebookNotesPlaceholder}
                  className="w-full px-3 py-2 rounded-[8px] border border-[#E6DFD3] bg-[#FFF9F0] text-sm text-[#1B1B1B] outline-none focus:border-[#F26B21]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="px-4 py-2 rounded-[8px] border border-[#E6DFD3] text-xs font-semibold text-[#1B1B1B] cursor-pointer"
                >
                  {copy.favorites.rebookCancelBtn}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-[8px] bg-[#F26B21] hover:bg-[#D85812] text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
                >
                  {submitting
                    ? copy.favorites.rebookSendingBtn
                    : copy.favorites.rebookSendBtn}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}


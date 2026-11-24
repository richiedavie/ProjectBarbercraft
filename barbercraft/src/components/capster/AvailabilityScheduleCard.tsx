"use client";

import * as React from "react";
import { Plus, X } from "lucide-react";
import { updateCapsterAvailabilityAction } from "@/app/actions/profile";
import { formatDateId, getWibDateString } from "@/lib/format";
import { copy } from "@/lib/copy";

interface AvailabilityScheduleCardProps {
  initialAvailableDays: number[];
  initialBlackoutDates: string[];
}

export function AvailabilityScheduleCard({
  initialAvailableDays,
  initialBlackoutDates,
}: AvailabilityScheduleCardProps) {
  const [availableDays, setAvailableDays] = React.useState<number[]>(initialAvailableDays);
  const [blackoutDates, setBlackoutDates] = React.useState<string[]>(initialBlackoutDates);
  const [newDate, setNewDate] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);

  const todayWib = React.useMemo(() => getWibDateString(new Date()), []);

  const toggleDay = (dayIdx: number) => {
    setSuccess(null);
    setError(null);
    setAvailableDays((prev) =>
      prev.includes(dayIdx)
        ? prev.filter((d) => d !== dayIdx)
        : [...prev, dayIdx].sort((a, b) => a - b)
    );
  };

  const handleAddBlackoutDate = () => {
    if (!newDate) return;
    setError(null);
    setSuccess(null);

    if (newDate < todayWib) {
      setError("Pilih hari ini atau tanggal mendatang (WIB).");
      return;
    }
    if (blackoutDates.includes(newDate)) {
      setNewDate("");
      return;
    }
    if (blackoutDates.length >= 60) {
      setError("Maksimal 60 tanggal libur khusus.");
      return;
    }

    setBlackoutDates((prev) => [...prev, newDate].sort());
    setNewDate("");
  };

  const handleRemoveBlackoutDate = (target: string) => {
    setSuccess(null);
    setBlackoutDates((prev) => prev.filter((d) => d !== target));
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    setSuccess(null);

    const res = await updateCapsterAvailabilityAction({
      availableDays,
      blackoutDates,
    });
    setSaving(false);

    if (!res.ok) {
      setError(res.error || "Gagal menyimpan jadwal ketersediaan.");
      return;
    }

    setAvailableDays(res.data.availableDays);
    setBlackoutDates(res.data.blackoutDates);
    setSuccess(copy.availability.savedMsg);
  };

  return (
    <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5 sm:p-6 space-y-5">
      <div>
        <h2 className="text-sm font-bold text-[#1B1B1B]">
          {copy.availability.cardTitle}
        </h2>
        <p className="text-xs text-[#5C5C5C] mt-1">
          {copy.availability.cardHint}
        </p>
      </div>

      {/* Hari Aktif Rutin */}
      <div className="space-y-2">
        <label className="block text-xs font-bold text-[#1B1B1B] uppercase">
          {copy.availability.routineDaysLabel}
        </label>
        <div className="flex flex-wrap gap-2">
          {copy.availability.dayShortLabels.map((label, idx) => {
            const active = availableDays.includes(idx);
            return (
              <button
                key={label}
                type="button"
                onClick={() => toggleDay(idx)}
                className={`px-3.5 py-2 rounded-[8px] border text-xs font-bold cursor-pointer transition-colors ${
                  active
                    ? "bg-[#1B1B1B] text-white border-[#1B1B1B]"
                    : "bg-[#FFF9F0] text-[#5C5C5C] border-[#E6DFD3]"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tanggal Libur Khusus */}
      <div className="space-y-2.5 pt-2 border-t border-[#E6DFD3]">
        <div>
          <label className="block text-xs font-bold text-[#1B1B1B] uppercase">
            {copy.availability.blackoutDatesLabel}
          </label>
          <p className="text-xs text-[#5C5C5C] mt-0.5">
            {copy.availability.blackoutDatesHint}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            min={todayWib}
            value={newDate}
            onChange={(e) => setNewDate(e.target.value)}
            className="h-10 px-3 rounded-[8px] border border-[#E6DFD3] bg-[#FFF9F0] text-sm text-[#1B1B1B] outline-none focus:border-[#F26B21]"
          />
          <button
            type="button"
            onClick={handleAddBlackoutDate}
            disabled={!newDate}
            className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-[8px] border border-[#E6DFD3] bg-white text-xs font-bold text-[#1B1B1B] hover:border-[#1B1B1B] disabled:opacity-50 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{copy.availability.addDateBtn}</span>
          </button>
        </div>

        {blackoutDates.length === 0 ? (
          <p className="text-xs text-[#5C5C5C]">{copy.availability.emptyBlackout}</p>
        ) : (
          <div className="flex flex-wrap gap-2 pt-1">
            {blackoutDates.map((ymd) => (
              <span
                key={ymd}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[8px] bg-[#FFF9F0] border border-[#E6DFD3] text-xs font-medium text-[#1B1B1B]"
              >
                <span>
                  {formatDateId(`${ymd}T12:00:00+07:00`)} ({ymd})
                </span>
                <button
                  type="button"
                  onClick={() => handleRemoveBlackoutDate(ymd)}
                  aria-label={`Hapus ${ymd}`}
                  className="text-[#5C5C5C] hover:text-[#C0392B] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            ))}
          </div>
        )}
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

      <div className="flex justify-end pt-1">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="px-5 py-2.5 rounded-[10px] bg-[#F26B21] hover:bg-[#D85812] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
        >
          {saving ? copy.availability.savingBtn : copy.availability.saveBtn}
        </button>
      </div>
    </div>
  );
}


"use client";

import * as React from "react";
import { KeyRound, MapPin, X } from "lucide-react";
import { checkInShiftAction } from "@/app/(capster)/capster/actions";
import { copy } from "@/lib/copy";

interface CheckInModalProps {
  isOpen: boolean;
  bookingId: string;
  shiftTitle: string;
  onClose: () => void;
  onSuccess: (checkedInAtIso: string) => void;
}

export function CheckInModal({
  isOpen,
  bookingId,
  shiftTitle,
  onClose,
  onSuccess,
}: CheckInModalProps) {
  const [activeMethod, setActiveMethod] = React.useState<"GEO" | "PIN">("GEO");
  const [pin, setPin] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  if (!isOpen) return null;

  const handleGeoCheckIn = () => {
    setError(null);
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setError(copy.checkIn.geoBrowserError);
      return;
    }

    setSubmitting(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const res = await checkInShiftAction({
          bookingId,
          method: "GEO",
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
        setSubmitting(false);

        if (!res.ok) {
          setError(res.error || "Gagal memverifikasi kehadiran via GPS.");
          return;
        }

        onSuccess(res.data.checkedInAt);
        onClose();
      },
      () => {
        setSubmitting(false);
        setError(copy.checkIn.geoBrowserError);
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 0,
      }
    );
  };

  const handlePinCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    const res = await checkInShiftAction({
      bookingId,
      method: "PIN",
      pin: pin.trim(),
    });
    setSubmitting(false);

    if (!res.ok) {
      setError(res.error || "Gagal memverifikasi PIN kehadiran.");
      return;
    }

    setPin("");
    onSuccess(res.data.checkedInAt);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-md bg-white border border-[#E6DFD3] rounded-[12px] p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#1B1B1B]">
              {copy.checkIn.modalTitle}
            </h2>
            <p className="text-xs text-[#5C5C5C] mt-0.5">{shiftTitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="p-1 text-[#5C5C5C] hover:text-[#1B1B1B]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-[#5C5C5C]">{copy.checkIn.modalSubtitle}</p>

        {/* Tab Metode */}
        <div className="grid grid-cols-2 gap-2 p-1 rounded-[10px] bg-[#FFF9F0] border border-[#E6DFD3]">
          <button
            type="button"
            onClick={() => {
              setActiveMethod("GEO");
              setError(null);
            }}
            className={`py-2 px-3 rounded-[8px] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
              activeMethod === "GEO"
                ? "bg-[#1B1B1B] text-white"
                : "text-[#1B1B1B]"
            }`}
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>{copy.checkIn.geoTabLabel}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveMethod("PIN");
              setError(null);
            }}
            className={`py-2 px-3 rounded-[8px] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
              activeMethod === "PIN"
                ? "bg-[#1B1B1B] text-white"
                : "text-[#1B1B1B]"
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>{copy.checkIn.pinTabLabel}</span>
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-[8px] border border-[#C0392B] bg-[#FFF9F0] text-xs font-medium text-[#C0392B]">
            {error}
          </div>
        )}

        {activeMethod === "GEO" ? (
          <div className="space-y-4">
            <p className="text-xs text-[#5C5C5C] leading-relaxed">
              {copy.checkIn.geoDesc}
            </p>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="px-4 py-2 rounded-[8px] border border-[#E6DFD3] text-xs font-semibold text-[#1B1B1B]"
              >
                {copy.checkIn.closeBtn}
              </button>
              <button
                type="button"
                onClick={handleGeoCheckIn}
                disabled={submitting}
                className="px-4 py-2 rounded-[8px] bg-[#F26B21] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                {submitting
                  ? copy.checkIn.geoSubmittingBtn
                  : copy.checkIn.geoSubmitBtn}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handlePinCheckIn} className="space-y-4">
            <p className="text-xs text-[#5C5C5C] leading-relaxed">
              {copy.checkIn.pinDesc}
            </p>
            <div>
              <label className="block text-xs font-bold text-[#1B1B1B] uppercase mb-1.5">
                {copy.checkIn.pinInputLabel}
              </label>
              <input
                type="text"
                inputMode="numeric"
                pattern="\d{4}"
                maxLength={4}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
                placeholder={copy.checkIn.pinPlaceholder}
                required
                className="w-full h-12 px-3.5 rounded-[10px] border border-[#E6DFD3] bg-[#FFF9F0] font-mono text-center text-lg font-bold tracking-widest text-[#1B1B1B] outline-none focus:border-[#F26B21]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="px-4 py-2 rounded-[8px] border border-[#E6DFD3] text-xs font-semibold text-[#1B1B1B]"
              >
                {copy.checkIn.closeBtn}
              </button>
              <button
                type="submit"
                disabled={submitting || pin.length !== 4}
                className="px-4 py-2 rounded-[8px] bg-[#F26B21] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                {submitting
                  ? copy.checkIn.pinSubmittingBtn
                  : copy.checkIn.pinSubmitBtn}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}


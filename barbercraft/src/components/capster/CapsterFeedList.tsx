"use client";

import * as React from "react";
import { FilterChip } from "@/components/shared/Chips";
import { EmptyState } from "@/components/shared/EmptyState";
import { CapsterShiftCard } from "@/components/capster/CapsterShiftCard";
import { copy } from "@/lib/copy";
import { getWibDateString } from "@/lib/format";
import { roundCoord3 } from "@/lib/geo";
import { computeShiftMatchScore } from "@/lib/matchmaking";
import { isUrgentShift } from "@/lib/urgent";
import type { AvailableShiftItem } from "@/lib/queries/capster";

type ShiftWithDistance = AvailableShiftItem & {
  distanceKm?: number;
  distanceLabel?: string;
  matchScore?: number;
};

interface CapsterFeedListProps {
  initialShifts: AvailableShiftItem[];
  userCity?: string;
  capsterSkills?: string[];
  capsterReliabilityScore?: number;
  allowCounterOffer?: boolean;
}

type FilterType = "all" | "urgent" | "bestMatch" | "today" | "tomorrow" | "highestPay" | "nearest";

export function CapsterFeedList({
  initialShifts,
  capsterSkills = [],
  capsterReliabilityScore = 100,
  allowCounterOffer = true,
}: CapsterFeedListProps) {
  const [activeFilter, setActiveFilter] = React.useState<FilterType>("all");
  const [nearestShifts, setNearestShifts] = React.useState<ShiftWithDistance[] | null>(null);
  const [loadingNearest, setLoadingNearest] = React.useState(false);
  const [locationNotice, setLocationNotice] = React.useState<string | null>(null);

  function handleSelectFilter(nextFilter: FilterType) {
    setLocationNotice(null);
    if (nextFilter !== "nearest") {
      setActiveFilter(nextFilter);
      return;
    }

    if (!navigator.geolocation) {
      setLocationNotice(copy.map.locationDeniedError);
      setActiveFilter("all");
      return;
    }

    setLoadingNearest(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const roundedLat = roundCoord3(pos.coords.latitude);
          const roundedLng = roundCoord3(pos.coords.longitude);

          const res = await fetch("/api/shifts/nearest", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              latitude: roundedLat,
              longitude: roundedLng,
            }),
          });
          if (!res.ok) {
            setLocationNotice(copy.map.nearestError);
            setActiveFilter("all");
            return;
          }
          const json = await res.json();
          setNearestShifts(json.shifts ?? []);
          setActiveFilter("nearest");
        } catch {
          setLocationNotice(copy.map.nearestError);
          setActiveFilter("all");
        } finally {
          setLoadingNearest(false);
        }
      },
      () => {
        setLoadingNearest(false);
        setLocationNotice(copy.map.locationDeniedError);
        setActiveFilter("all");
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  }

  const filteredShifts = React.useMemo<ShiftWithDistance[]>(() => {
    if (activeFilter === "nearest" && nearestShifts !== null) {
      return nearestShifts;
    }

    const list = [...initialShifts];
    const now = new Date();
    const todayWib = getWibDateString(now);
    const tomorrowWib = getWibDateString(new Date(now.getTime() + 24 * 60 * 60 * 1000));

    switch (activeFilter) {
      case "urgent":
        return list
          .filter(
            (s) =>
              s.status === "OPEN" &&
              (s.isUrgent ||
                isUrgentShift(s.startAt, now, s.status) ||
                getWibDateString(s.startAt) === todayWib)
          )
          .sort((a, b) => {
            const aUrg = a.isUrgent ? 1 : 0;
            const bUrg = b.isUrgent ? 1 : 0;
            if (bUrg !== aUrg) return bUrg - aUrg;
            return new Date(a.startAt).getTime() - new Date(b.startAt).getTime();
          });
      case "bestMatch": {
        const distanceById = new Map<string, { distanceKm?: number; distanceLabel?: string }>();
        if (nearestShifts) {
          for (const ns of nearestShifts) {
            distanceById.set(ns.id, {
              distanceKm: ns.distanceKm,
              distanceLabel: ns.distanceLabel,
            });
          }
        }
        return list
          .map((s) => {
            const distInfo = distanceById.get(s.id);
            const matchScore = computeShiftMatchScore({
              capsterSkills,
              shiftRequiredSkills: s.requiredSkills ?? [],
              shopRating: s.shopRating ?? null,
              capsterReliabilityScore,
              distanceKm: distInfo?.distanceKm ?? null,
            });
            return {
              ...s,
              distanceKm: distInfo?.distanceKm,
              distanceLabel: distInfo?.distanceLabel,
              matchScore,
            };
          })
          .sort((a, b) => (b.matchScore ?? 0) - (a.matchScore ?? 0));
      }
      case "today":
        return list.filter((s) => getWibDateString(s.startAt) === todayWib);
      case "tomorrow":
        return list.filter((s) => getWibDateString(s.startAt) === tomorrowWib);
      case "highestPay":
        return list.sort((a, b) => b.payAmount - a.payAmount);
      default:
        return list.sort((a, b) => {
          const aUrg = a.isUrgent ? 1 : 0;
          const bUrg = b.isUrgent ? 1 : 0;
          if (bUrg !== aUrg) return bUrg - aUrg;
          return new Date(a.startAt).getTime() - new Date(b.startAt).getTime();
        });
    }
  }, [initialShifts, activeFilter, nearestShifts, capsterSkills, capsterReliabilityScore]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#1B1B1B]">{copy.capsterFeed.title}</h1>
        <p className="text-sm text-[#5C5C5C] mt-1">
          Pilih shift yang sesuai dengan keahlian dan jadwal Anda.
        </p>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
        <FilterChip
          label="Semua Shift"
          active={activeFilter === "all"}
          onClick={() => handleSelectFilter("all")}
        />
        <FilterChip
          label={copy.urgent.filterBtn}
          active={activeFilter === "urgent"}
          onClick={() => handleSelectFilter("urgent")}
        />
        <FilterChip
          label={copy.matchmaking.bestMatchLabel}
          active={activeFilter === "bestMatch"}
          onClick={() => handleSelectFilter("bestMatch")}
        />
        <FilterChip
          label={loadingNearest ? copy.map.locatingBtn : copy.capsterFeed.filters.nearest}
          active={activeFilter === "nearest"}
          onClick={() => handleSelectFilter("nearest")}
        />
        <FilterChip
          label={copy.capsterFeed.filters.today}
          active={activeFilter === "today"}
          onClick={() => handleSelectFilter("today")}
        />
        <FilterChip
          label={copy.capsterFeed.filters.tomorrow}
          active={activeFilter === "tomorrow"}
          onClick={() => handleSelectFilter("tomorrow")}
        />
        <FilterChip
          label={copy.capsterFeed.filters.highestPay}
          active={activeFilter === "highestPay"}
          onClick={() => handleSelectFilter("highestPay")}
        />
      </div>

      {locationNotice && (
        <div className="p-3 rounded-[8px] border border-[#E6DFD3] bg-white text-xs text-[#5C5C5C]">
          {locationNotice}
        </div>
      )}

      {filteredShifts.length === 0 ? (
        <EmptyState
          heading={
            activeFilter === "nearest"
              ? copy.map.nearestNoCoords
              : copy.capsterFeed.emptyHeading
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filteredShifts.map((shift) => (
            <CapsterShiftCard
              key={shift.id}
              shift={shift}
              allowCounterOffer={allowCounterOffer}
            />
          ))}
        </div>
      )}
    </div>
  );
}

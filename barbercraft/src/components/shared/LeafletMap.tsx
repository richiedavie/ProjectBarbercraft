"use client";

import * as React from "react";
import { MapPin } from "lucide-react";
import { copy } from "@/lib/copy";
import "leaflet/dist/leaflet.css";

interface LeafletMapProps {
  mode: "picker" | "viewer";
  latitude: number | null;
  longitude: number | null;
  onChange?: (lat: number, lng: number) => void;
  heightClassName?: string;
}

const DEFAULT_CENTER: [number, number] = [-6.2, 106.816666]; // Jakarta default

export function LeafletMap({
  mode,
  latitude,
  longitude,
  onChange,
  heightClassName = "h-64",
}: LeafletMapProps) {
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const mapRef = React.useRef<import("leaflet").Map | null>(null);
  const markerRef = React.useRef<import("leaflet").Marker | null>(null);
  const [locating, setLocating] = React.useState(false);
  const [geoError, setGeoError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;

    async function initMap() {
      if (!containerRef.current || mapRef.current) return;
      const L = (await import("leaflet")).default;
      if (cancelled || !containerRef.current) return;

      const hasCoords =
        typeof latitude === "number" && typeof longitude === "number";
      const initialCenter: [number, number] = hasCoords
        ? [latitude, longitude]
        : DEFAULT_CENTER;

      const map = L.map(containerRef.current, {
        center: initialCenter,
        zoom: hasCoords ? 15 : 12,
        scrollWheelZoom: mode === "picker",
      });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: copy.map.attributionText,
        maxZoom: 19,
      }).addTo(map);

      const pinIcon = L.divIcon({
        className: "barbercraft-map-pin",
        html: `<div style="width:18px;height:18px;border-radius:9999px;background:#F26B21;border:3px solid #1B1B1B;"></div>`,
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      });

      const placeMarker = (lat: number, lng: number) => {
        if (markerRef.current) {
          markerRef.current.setLatLng([lat, lng]);
        } else {
          const m = L.marker([lat, lng], {
            draggable: mode === "picker",
            icon: pinIcon,
          }).addTo(map);

          if (mode === "picker") {
            m.on("dragend", () => {
              const pos = m.getLatLng();
              onChange?.(pos.lat, pos.lng);
            });
          }
          markerRef.current = m;
        }
      };

      if (hasCoords) {
        placeMarker(latitude, longitude);
      }

      if (mode === "picker") {
        map.on("click", (e: import("leaflet").LeafletMouseEvent) => {
          placeMarker(e.latlng.lat, e.latlng.lng);
          onChange?.(e.latlng.lat, e.latlng.lng);
        });
      }

      mapRef.current = map;
    }

    initMap();

    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        markerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  React.useEffect(() => {
    if (
      mapRef.current &&
      typeof latitude === "number" &&
      typeof longitude === "number"
    ) {
      mapRef.current.setView([latitude, longitude], mapRef.current.getZoom());
      if (markerRef.current) {
        markerRef.current.setLatLng([latitude, longitude]);
      }
    }
  }, [latitude, longitude]);

  function handleUseMyLocation() {
    setGeoError(null);
    if (!navigator.geolocation) {
      setGeoError(copy.map.locationDeniedError);
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        onChange?.(lat, lng);
        if (mapRef.current) {
          mapRef.current.setView([lat, lng], 16);
        }
      },
      () => {
        setLocating(false);
        setGeoError(copy.map.locationDeniedError);
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  }

  return (
    <div className="space-y-2">
      {mode === "picker" && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-[#5C5C5C]">
            {typeof latitude === "number" && typeof longitude === "number"
              ? `${copy.map.locationSetLabel} (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`
              : copy.map.locationUnsetLabel}
          </span>
          <button
            type="button"
            disabled={locating}
            onClick={handleUseMyLocation}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] border border-[#1B1B1B] bg-white text-xs font-semibold text-[#1B1B1B] hover:bg-[#FFF9F0] disabled:opacity-60"
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>
              {locating ? copy.map.locatingBtn : copy.map.useMyLocationBtn}
            </span>
          </button>
        </div>
      )}

      {geoError && (
        <p className="text-xs text-[#C0392B] font-medium">{geoError}</p>
      )}

      <div
        ref={containerRef}
        className={`w-full ${heightClassName} rounded-[10px] border border-[#E6DFD3] overflow-hidden z-0`}
      />
    </div>
  );
}


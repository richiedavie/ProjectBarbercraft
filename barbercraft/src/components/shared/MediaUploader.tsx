"use client";

import * as React from "react";
import { ArrowLeft, ArrowRight, Lock, Trash2, Upload } from "lucide-react";
import type { MediaKind } from "@prisma/client";
import { copy } from "@/lib/copy";

export interface MediaItemDTO {
  id: string;
  kind: MediaKind;
  label: string | null;
  sortOrder: number;
  visibility: "PUBLIC_TO_LOGGED_IN" | "PRIVATE";
}

interface MediaUploaderProps {
  kind: "AVATAR" | "PORTFOLIO" | "CERTIFICATE" | "SHOP_PHOTO";
  title: string;
  hint: string;
  emptyText?: string;
  maxItems: number;
  initialItems: MediaItemDTO[];
  allowReorder?: boolean;
  onChanged?: () => void;
}

const MAX_CLIENT_BYTES = 5 * 1024 * 1024;

export function MediaUploader({
  kind,
  title,
  hint,
  emptyText,
  maxItems,
  initialItems,
  allowReorder = false,
  onChanged,
}: MediaUploaderProps) {
  const [items, setItems] = React.useState<MediaItemDTO[]>(initialItems);
  const [certLabel, setCertLabel] = React.useState("");
  const [uploading, setUploading] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const canUploadMore = kind === "AVATAR" ? true : items.length < maxItems;

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setError(null);

    if (kind === "CERTIFICATE" && certLabel.trim().length < 2) {
      setError("Isi nama sertifikat terlebih dahulu (minimal 2 karakter).");
      return;
    }

    if (file.size > MAX_CLIENT_BYTES) {
      setError("Ukuran file melebihi batas maksimal 5 MB.");
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("kind", kind);
      formData.append("file", file);
      if (kind === "CERTIFICATE") {
        formData.append("label", certLabel.trim());
      }

      const res = await fetch("/api/media/upload", {
        method: "POST",
        body: formData,
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Gagal mengunggah file.");
        return;
      }

      const created: MediaItemDTO = {
        id: json.media.id,
        kind: json.media.kind,
        label: json.media.label ?? null,
        sortOrder: json.media.sortOrder ?? 0,
        visibility: json.media.visibility,
      };

      if (kind === "AVATAR") {
        setItems([created]);
      } else {
        setItems((prev) => [...prev, created]);
      }
      if (kind === "CERTIFICATE") {
        setCertLabel("");
      }
      onChanged?.();
    } catch {
      setError("Terjadi kesalahan jaringan saat mengunggah.");
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(id: string) {
    setError(null);
    setBusyId(id);
    try {
      const res = await fetch(`/api/media/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setError(json.error || "Gagal menghapus media.");
        return;
      }
      setItems((prev) => prev.filter((item) => item.id !== id));
      onChanged?.();
    } catch {
      setError("Gagal menghapus media.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleMove(index: number, direction: -1 | 1) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= items.length) return;

    const next = [...items];
    const [moved] = next.splice(index, 1);
    next.splice(targetIndex, 0, moved);

    setError(null);
    setItems(next);

    try {
      const res = await fetch("/api/media/reorder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind,
          orderedIds: next.map((i) => i.id),
        }),
      });
      if (!res.ok) {
        setItems(items);
        const json = await res.json().catch(() => ({}));
        setError(json.error || "Gagal mengubah urutan.");
      }
    } catch {
      setItems(items);
      setError("Gagal mengubah urutan.");
    }
  }

  return (
    <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-[#1B1B1B]">{title}</h2>
          <p className="text-xs text-[#5C5C5C] mt-0.5">{hint}</p>
        </div>
        <span className="text-xs font-medium text-[#5C5C5C]">
          {items.length} / {maxItems}
        </span>
      </div>

      {error && (
        <div className="p-3 rounded-[8px] border border-[#C0392B] bg-[#FFF9F0] text-xs font-medium text-[#C0392B]">
          {error}
        </div>
      )}

      {kind === "CERTIFICATE" && canUploadMore && (
        <div>
          <label className="block text-xs font-medium text-[#1B1B1B] mb-1">
            {copy.media.certificateNameLabel}
          </label>
          <input
            type="text"
            value={certLabel}
            onChange={(e) => setCertLabel(e.target.value)}
            placeholder={copy.media.certificateNamePlaceholder}
            maxLength={100}
            className="w-full rounded-[8px] border border-[#E6DFD3] bg-[#FFF9F0] px-3 py-2 text-sm text-[#1B1B1B] focus:outline-none focus:border-[#1B1B1B]"
          />
        </div>
      )}

      {items.length === 0 ? (
        emptyText ? (
          <p className="text-xs text-[#5C5C5C] py-2">{emptyText}</p>
        ) : null
      ) : (
        <div
          className={
            kind === "AVATAR"
              ? "flex items-center gap-4"
              : "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3"
          }
        >
          {items.map((item, idx) => (
            <div
              key={item.id}
              className="border border-[#E6DFD3] rounded-[10px] overflow-hidden bg-[#FFF9F0] flex flex-col"
            >
              <div
                className={
                  kind === "AVATAR"
                    ? "w-24 h-24 overflow-hidden bg-white"
                    : "aspect-square w-full overflow-hidden bg-white"
                }
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/media/${item.id}`}
                  alt={item.label || title}
                  className="w-full h-full object-cover"
                />
              </div>

              {item.label && (
                <div className="px-2.5 pt-2 text-xs font-semibold text-[#1B1B1B] truncate">
                  {item.label}
                </div>
              )}

              {item.visibility === "PRIVATE" && (
                <div className="px-2.5 pt-1 flex items-center gap-1 text-[11px] text-[#5C5C5C]">
                  <Lock className="w-3 h-3 shrink-0" />
                  <span className="truncate">{copy.media.privateBadge}</span>
                </div>
              )}

              <div className="p-2 flex items-center justify-between gap-1 mt-auto">
                {allowReorder && items.length > 1 ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMove(idx, -1)}
                      aria-label={copy.media.moveLeftBtn}
                      className="p-1.5 rounded-[6px] border border-[#E6DFD3] bg-white text-[#1B1B1B] disabled:opacity-40"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === items.length - 1}
                      onClick={() => handleMove(idx, 1)}
                      aria-label={copy.media.moveRightBtn}
                      className="p-1.5 rounded-[6px] border border-[#E6DFD3] bg-white text-[#1B1B1B] disabled:opacity-40"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <span />
                )}

                <button
                  type="button"
                  disabled={busyId === item.id}
                  onClick={() => handleDelete(item.id)}
                  aria-label={copy.media.deleteBtn}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] border border-[#E6DFD3] bg-white text-xs font-medium text-[#C0392B] hover:border-[#C0392B] disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{copy.media.deleteBtn}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {canUploadMore && (
        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileSelect}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-[8px] bg-[#F26B21] text-white text-xs font-semibold hover:bg-[#d95b17] disabled:opacity-60"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>
              {uploading ? copy.media.uploadingBtn : copy.media.uploadBtn}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}


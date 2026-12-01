"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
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
const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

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
  const router = useRouter();
  const [items, setItems] = React.useState<MediaItemDTO[]>(initialItems);
  const [certLabel, setCertLabel] = React.useState("");
  const [uploading, setUploading] = React.useState(false);
  const [isDragging, setIsDragging] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const allowMultiple = kind === "PORTFOLIO" || kind === "SHOP_PHOTO";
  const canUploadMore = kind === "AVATAR" ? true : items.length < maxItems;

  async function processFiles(fileList: File[]) {
    if (fileList.length === 0 || uploading) return;

    setError(null);

    if (kind === "CERTIFICATE" && certLabel.trim().length < 2) {
      setError("Isi nama sertifikat terlebih dahulu (minimal 2 karakter).");
      return;
    }

    const remainingSlots = kind === "AVATAR" ? 1 : Math.max(0, maxItems - items.length);
    if (remainingSlots <= 0) return;

    const selectedFiles = allowMultiple
      ? fileList.slice(0, remainingSlots)
      : [fileList[0]];

    for (const file of selectedFiles) {
      if (!ALLOWED_MIME_TYPES.has(file.type)) {
        setError(copy.media.invalidTypeError);
        return;
      }
      if (file.size > MAX_CLIENT_BYTES) {
        setError("Ukuran file melebihi batas maksimal 5 MB.");
        return;
      }
    }

    setUploading(true);
    try {
      const uploadedItems: MediaItemDTO[] = [];

      for (const file of selectedFiles) {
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
          break;
        }

        uploadedItems.push({
          id: json.media.id,
          kind: json.media.kind,
          label: json.media.label ?? null,
          sortOrder: json.media.sortOrder ?? 0,
          visibility: json.media.visibility,
        });
      }

      if (uploadedItems.length > 0) {
        if (kind === "AVATAR") {
          setItems([uploadedItems[uploadedItems.length - 1]]);
          router.refresh();
        } else {
          setItems((prev) => [...prev, ...uploadedItems]);
        }
        if (kind === "CERTIFICATE") {
          setCertLabel("");
        }
        onChanged?.();
      }
    } catch {
      setError("Terjadi kesalahan jaringan saat mengunggah.");
    } finally {
      setUploading(false);
    }
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = "";
    await processFiles(files);
  }

  function handleDragEnter(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    if (!uploading && canUploadMore) {
      setIsDragging(true);
    }
  }

  function handleDragOver(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    if (!uploading && canUploadMore) {
      e.dataTransfer.dropEffect = "copy";
      setIsDragging(true);
    }
  }

  function handleDragLeave(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setIsDragging(false);
  }

  async function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (uploading || !canUploadMore) return;

    const droppedFiles = e.dataTransfer.files ? Array.from(e.dataTransfer.files) : [];
    await processFiles(droppedFiles);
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
      if (kind === "AVATAR") {
        router.refresh();
      }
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
        headers: { "Content-Type" : "application/json" },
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
    <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-[#E6DFD3] pb-3">
        <div>
          <h2 className="text-base font-bold text-[#1B1B1B]">{title}</h2>
          <p className="text-xs text-[#5C5C5C] mt-0.5">{hint}</p>
        </div>
        <span className="text-xs font-bold text-[#5C5C5C] shrink-0">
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
          <label className="block text-xs font-bold text-[#1B1B1B] mb-1.5">
            {copy.media.certificateNameLabel}
          </label>
          <input
            type="text"
            value={certLabel}
            onChange={(e) => setCertLabel(e.target.value)}
            placeholder={copy.media.certificateNamePlaceholder}
            maxLength={100}
            className="w-full rounded-[8px] border border-[#E6DFD3] bg-[#FFF9F0] px-3.5 py-2.5 text-sm text-[#1B1B1B] focus:outline-none focus:border-[#F26B21]"
          />
        </div>
      )}

      {items.length === 0 ? (
        emptyText ? (
          <p className="text-xs text-[#5C5C5C]">{emptyText}</p>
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
                      className="p-1.5 rounded-[6px] border border-[#E6DFD3] bg-white text-[#1B1B1B] disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === items.length - 1}
                      onClick={() => handleMove(idx, 1)}
                      aria-label={copy.media.moveRightBtn}
                      className="p-1.5 rounded-[6px] border border-[#E6DFD3] bg-white text-[#1B1B1B] disabled:opacity-40 cursor-pointer"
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
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-[6px] border border-[#E6DFD3] bg-white text-xs font-medium text-[#C0392B] hover:border-[#C0392B] disabled:opacity-50 cursor-pointer"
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
        <div
          onDragEnter={handleDragEnter}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => {
            if (!uploading) fileInputRef.current?.click();
          }}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if ((e.key === "Enter" || e.key === " ") && !uploading) {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className={`rounded-[10px] border-2 border-dashed p-5 text-center transition-colors cursor-pointer ${
            isDragging
              ? "border-[#F26B21] bg-[#FFF9F0]"
              : "border-[#E6DFD3] bg-[#FFF9F0] hover:border-[#F26B21]"
          } ${uploading ? "opacity-60 cursor-wait" : ""}`}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple={allowMultiple}
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileSelect}
            className="hidden"
          />
          <div className="w-10 h-10 rounded-[8px] bg-white border border-[#E6DFD3] flex items-center justify-center text-[#F26B21] mx-auto mb-2.5">
            <Upload className="w-4 h-4" />
          </div>
          <p className="text-xs sm:text-sm font-bold text-[#1B1B1B]">
            {uploading
              ? copy.media.uploadingBtn
              : isDragging
              ? copy.media.dropzoneActiveTitle
              : copy.media.dropzoneTitle}
          </p>
          <p className="text-[11px] text-[#5C5C5C] mt-1">{copy.media.dropzoneSubhint}</p>
          <div className="mt-3">
            <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[8px] bg-[#F26B21] text-white text-xs font-bold">
              <Upload className="w-3.5 h-3.5" />
              <span>{uploading ? copy.media.uploadingBtn : copy.media.uploadBtn}</span>
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

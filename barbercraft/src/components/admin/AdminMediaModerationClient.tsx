"use client";

import * as React from "react";
import { Trash2 } from "lucide-react";
import { removeMediaAction } from "@/app/(admin)/admin/actions";
import { copy } from "@/lib/copy";

export interface AdminMediaItem {
  id: string;
  kind: string;
  label: string | null;
  visibility: string;
  createdAt: string;
  owner: {
    id: string;
    name: string;
    email: string;
    role: string;
  };
}

export function AdminMediaModerationClient({
  initialItems,
}: {
  initialItems: AdminMediaItem[];
}) {
  const [items, setItems] = React.useState(initialItems);
  const [reasons, setReasons] = React.useState<Record<string, string>>({});
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  async function handleRemove(id: string) {
    const reason = (reasons[id] ?? "").trim();
    if (reason.length < 3) {
      setError("Alasan penghapusan minimal 3 karakter.");
      return;
    }

    setError(null);
    setBusyId(id);
    const res = await removeMediaAction({ mediaId: id, reason });
    setBusyId(null);

    if (!res.ok) {
      setError(res.error || "Gagal menghapus media.");
      return;
    }
    setItems((prev) => prev.filter((item) => item.id !== id));
  }

  return (
    <div className="space-y-4">
      {error && (
        <div className="p-3 rounded-[8px] border border-[#C0392B] bg-white text-xs font-medium text-[#C0392B]">
          {error}
        </div>
      )}

      {items.length === 0 ? (
        <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-6 text-sm text-[#5C5C5C]">
          {copy.media.adminModerationEmpty}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((item) => (
            <div
              key={item.id}
              className="bg-white border border-[#E6DFD3] rounded-[12px] overflow-hidden flex flex-col"
            >
              <div className="aspect-video bg-[#FFF9F0] border-b border-[#E6DFD3] overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/media/${item.id}`}
                  alt={item.label || item.kind}
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="p-4 space-y-2 flex-1 flex flex-col">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#1B1B1B]">{item.kind}</span>
                  <span className="text-[#5C5C5C]">{item.visibility}</span>
                </div>
                <p className="text-xs text-[#1B1B1B] font-medium">
                  {item.owner.name} ({item.owner.role})
                </p>
                {item.label && (
                  <p className="text-xs text-[#5C5C5C]">Label: {item.label}</p>
                )}

                <div className="pt-2 mt-auto space-y-2">
                  <input
                    type="text"
                    value={reasons[item.id] ?? ""}
                    onChange={(e) =>
                      setReasons((prev) => ({ ...prev, [item.id]: e.target.value }))
                    }
                    placeholder={copy.media.adminRemoveReasonPlaceholder}
                    className="w-full rounded-[8px] border border-[#E6DFD3] bg-[#FFF9F0] px-3 py-1.5 text-xs text-[#1B1B1B]"
                  />
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => handleRemove(item.id)}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[8px] bg-[#C0392B] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{copy.media.adminRemoveBtn}</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}


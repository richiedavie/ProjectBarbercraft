"use client";

import React, { useState } from "react";
import { reverseNoShowAction, updateReportStatusAction } from "../actions";
import { formatRelativeTimeId } from "@/lib/notifications";
import { formatDateTimeWib } from "@/lib/format";
import { copy } from "@/lib/copy";

interface ReportItem {
  id: string;
  type: string;
  message: string;
  status: string;
  createdAt: Date;
  resolutionNote: string | null;
  reporter: {
    name: string;
    email: string;
    role: string;
  };
  booking?: {
    id: string;
    checkedInAt?: Date | string | null;
    checkInMethod?: "GEO" | "PIN" | "ADMIN_OVERRIDE" | null;
    shift: {
      title: string;
      shop: { shopName: string };
    };
    capster?: { id: string } | null;
  } | null;
  transaction?: {
    id: string;
    amount: number;
    booking?: {
      id?: string;
      checkedInAt?: Date | string | null;
      checkInMethod?: "GEO" | "PIN" | "ADMIN_OVERRIDE" | null;
      shift: { title: string; shop?: { shopName: string } };
    } | null;
  } | null;
}

function getCheckInMethodLabel(method?: "GEO" | "PIN" | "ADMIN_OVERRIDE" | null) {
  if (method === "GEO") return copy.checkIn.methodGeo;
  if (method === "PIN") return copy.checkIn.methodPin;
  return copy.checkIn.methodAdminOverride;
}

export function AdminReportsList({ reports }: { reports: ReportItem[] }) {
  const [selectedReport, setSelectedReport] = useState<ReportItem | null>(null);
  const [modalAction, setModalAction] = useState<"RESOLVE_DISPUTE" | "RESOLVE" | "REJECT" | null>(null);
  const [note, setNote] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleOpenModal = (report: ReportItem, action: "RESOLVE_DISPUTE" | "RESOLVE" | "REJECT") => {
    setSelectedReport(report);
    setModalAction(action);
    setNote("");
    setErrorMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReport || !modalAction) return;

    if (note.trim().length < 5 || note.trim().length > 500) {
      setErrorMsg("Catatan harus terdiri dari 5 hingga 500 karakter.");
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      if (modalAction === "RESOLVE_DISPUTE") {
        const res = await reverseNoShowAction({
          reportId: selectedReport.id,
          resolutionNote: note,
        });
        if (!res.ok) {
          setErrorMsg(res.error || "Gagal membalikkan ketidakhadiran.");
          setIsSubmitting(false);
          return;
        }
      } else {
        const res = await updateReportStatusAction({
          reportId: selectedReport.id,
          action: modalAction === "RESOLVE" ? "RESOLVED" : "REJECTED",
          resolutionNote: note,
        });
        if (!res.ok) {
          setErrorMsg(res.error || "Gagal memperbarui status laporan.");
          setIsSubmitting(false);
          return;
        }
      }

      setModalAction(null);
      setSelectedReport(null);
      window.location.reload();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Terjadi kesalahan.";
      setErrorMsg(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {reports.length === 0 ? (
        <div className="p-8 text-center bg-white border border-neutral-200 rounded-lg text-neutral-500 text-sm">
          Tidak ada laporan yang sesuai filter.
        </div>
      ) : (
        <div className="bg-white border border-neutral-200 rounded-lg overflow-hidden">
          <table className="min-w-full divide-y divide-neutral-200 text-sm">
            <thead className="bg-neutral-50">
              <tr>
                <th className="px-4 py-3 text-left font-medium text-neutral-500">Tipe & Status</th>
                <th className="px-4 py-3 text-left font-medium text-neutral-500">Pelapor</th>
                <th className="px-4 py-3 text-left font-medium text-neutral-500">Pesan</th>
                <th className="px-4 py-3 text-left font-medium text-neutral-500">Waktu</th>
                <th className="px-4 py-3 text-right font-medium text-neutral-500">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200">
              {reports.map((r) => (
                <tr key={r.id} className="hover:bg-neutral-50/50">
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span
                      className={`inline-block px-2 py-0.5 rounded text-xs font-semibold mr-2 ${
                        r.status === "OPEN"
                          ? "bg-amber-100 text-amber-800"
                          : r.status === "RESOLVED"
                          ? "bg-green-100 text-green-800"
                          : "bg-neutral-100 text-neutral-700"
                      }`}
                    >
                      {r.status}
                    </span>
                    <span className="text-xs font-medium text-neutral-700">
                      {r.type}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-neutral-900">{r.reporter.name}</div>
                    <div className="text-xs text-neutral-500">{r.reporter.role}</div>
                  </td>
                  <td className="px-4 py-3 max-w-sm text-neutral-700 space-y-1">
                    <div className="truncate">{r.message}</div>
                    {r.booking && (
                      <div className="text-xs text-neutral-500">
                        Shift: {r.booking.shift.title} ({r.booking.shift.shop.shopName})
                      </div>
                    )}
                    {!r.booking && r.transaction?.booking && (
                      <div className="text-xs text-neutral-500">
                        Shift: {r.transaction.booking.shift.title}
                        {r.transaction.booking.shift.shop?.shopName
                          ? ` (${r.transaction.booking.shift.shop.shopName})`
                          : ""}
                      </div>
                    )}
                    {(r.type === "NO_SHOW_DISPUTE" || r.type === "PAYMENT_NOT_RECEIVED") &&
                      (r.booking || r.transaction?.booking) && (() => {
                        const b = r.booking ?? r.transaction?.booking;
                        return b?.checkedInAt ? (
                          <div>
                            <span className="inline-block px-2 py-0.5 rounded border border-[#0F5C3A] text-[#0F5C3A] bg-[#FFF9F0] text-[11px] font-bold">
                              {copy.checkIn.adminCheckedInLabel(
                                formatDateTimeWib(b.checkedInAt),
                                getCheckInMethodLabel(b.checkInMethod)
                              )}
                            </span>
                          </div>
                        ) : (
                          <div>
                            <span className="inline-block px-2 py-0.5 rounded border border-[#E6DFD3] text-[#5C5C5C] bg-[#FFF9F0] text-[11px] font-semibold">
                              {copy.checkIn.adminNotCheckedIn}
                            </span>
                          </div>
                        );
                      })()}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-xs text-neutral-500">
                    {formatRelativeTimeId(r.createdAt)}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-right space-x-2">
                    {r.status === "OPEN" && (
                      <>
                        {r.type === "NO_SHOW_DISPUTE" ? (
                          <button
                            onClick={() => handleOpenModal(r, "RESOLVE_DISPUTE")}
                            className="px-2.5 py-1 text-xs font-medium bg-emerald-600 text-white rounded hover:bg-emerald-700"
                          >
                            Setujui Sanggahan
                          </button>
                        ) : (
                          <button
                            onClick={() => handleOpenModal(r, "RESOLVE")}
                            className="px-2.5 py-1 text-xs font-medium bg-neutral-900 text-white rounded hover:bg-neutral-800"
                          >
                            Selesaikan
                          </button>
                        )}
                        <button
                          onClick={() => handleOpenModal(r, "REJECT")}
                          className="px-2.5 py-1 text-xs font-medium border border-neutral-300 text-neutral-700 rounded hover:bg-neutral-50"
                        >
                          Tolak
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal Dialog Resolusi */}
      {modalAction && selectedReport && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
          <div className="bg-white border border-neutral-200 rounded-lg max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-neutral-900">
              {modalAction === "RESOLVE_DISPUTE"
                ? "Setujui Sanggahan & Balikkan NO_SHOW"
                : modalAction === "RESOLVE"
                ? "Selesaikan Laporan"
                : "Tolak Laporan"}
            </h3>

            {modalAction === "RESOLVE_DISPUTE" && (
              <p className="text-xs text-neutral-600 bg-amber-50 p-3 rounded border border-amber-200">
                Persetujuan akan membalikkan status booking menjadi Selesai (COMPLETED), mencatat hak pendapatan capster, dan memberi notifikasi ke kedua pihak.
              </p>
            )}

            {(selectedReport.type === "NO_SHOW_DISPUTE" ||
              selectedReport.type === "PAYMENT_NOT_RECEIVED") &&
              (selectedReport.booking || selectedReport.transaction?.booking) && (() => {
                const b = selectedReport.booking ?? selectedReport.transaction?.booking;
                return (
                  <div className="p-3 rounded border border-[#E6DFD3] bg-[#FFF9F0] text-xs space-y-1">
                    <div className="font-bold text-[#1B1B1B]">
                      {copy.checkIn.adminEvidenceTitle}
                    </div>
                    <div className={b?.checkedInAt ? "font-semibold text-[#0F5C3A]" : "text-[#5C5C5C]"}>
                      {b?.checkedInAt
                        ? copy.checkIn.adminCheckedInLabel(
                            formatDateTimeWib(b.checkedInAt),
                            getCheckInMethodLabel(b.checkInMethod)
                          )
                        : copy.checkIn.adminNotCheckedIn}
                    </div>
                  </div>
                );
              })()}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  Catatan Resolusi (5 - 500 karakter):
                </label>
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  rows={3}
                  className="w-full text-sm border border-neutral-300 rounded p-2 focus:outline-none focus:border-neutral-900"
                  placeholder="Tuliskan alasan atau keterangan tindakan admin..."
                  required
                />
              </div>

              {errorMsg && (
                <div className="text-xs text-red-600 bg-red-50 p-2 rounded">
                  {errorMsg}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalAction(null)}
                  disabled={isSubmitting}
                  className="px-4 py-2 text-xs font-medium border border-neutral-300 text-neutral-700 rounded hover:bg-neutral-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 text-xs font-medium bg-[#1B1B1B] text-white rounded hover:bg-neutral-800 disabled:opacity-50"
                >
                  {isSubmitting ? "Memproses..." : "Konfirmasi"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

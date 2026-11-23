"use client";

import React, { useState } from "react";
import { hideReviewAction, unhideReviewAction } from "../actions";

interface ReviewItem {
  id: string;
  rating: number;
  comment: string | null;
  hiddenAt: Date | null;
  hiddenReason: string | null;
  createdAt: Date;
  reviewer: { name: string; role: string };
  reviewee: { name: string; role: string };
  booking: {
    shift: { title: string; shop: { shopName: string } };
  };
}

export function AdminReviewsList({ reviews }: { reviews: ReviewItem[] }) {
  const [selectedReview, setSelectedReview] = useState<ReviewItem | null>(null);
  const [isHideModal, setIsHideModal] = useState(false);
  const [reason, setReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleHideSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReview) return;

    if (reason.trim().length < 5 || reason.trim().length > 200) {
      setErrorMsg("Alasan penyembunyian harus antara 5 hingga 200 karakter.");
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    const res = await hideReviewAction({
      reviewId: selectedReview.id,
      reason,
    });

    if (!res.ok) {
      setErrorMsg(res.error || "Gagal menyembunyikan ulasan.");
      setIsSubmitting(false);
      return;
    }

    setIsHideModal(false);
    setSelectedReview(null);
    window.location.reload();
  };

  const handleUnhide = async (reviewId: string) => {
    if (!confirm("Tampilkan kembali ulasan ini ke publik?")) return;
    const res = await unhideReviewAction({ reviewId });
    if (!res.ok) {
      alert(res.error || "Gagal menampilkan kembali ulasan.");
      return;
    }
    window.location.reload();
  };

  return (
    <div className="space-y-4">
      {reviews.length === 0 ? (
        <div className="p-8 text-center bg-white border border-neutral-200 rounded-lg text-neutral-500 text-sm">
          Tidak ada ulasan ditemukan.
        </div>
      ) : (
        <div className="bg-white border border-neutral-200 rounded-lg overflow-hidden">
          <table className="min-w-full divide-y divide-neutral-200 text-sm">
            <thead className="bg-neutral-50">
              <tr>
                <th className="px-4 py-3 text-left font-medium text-neutral-500">Rating & Komentar</th>
                <th className="px-4 py-3 text-left font-medium text-neutral-500">Reviewer & Reviewee</th>
                <th className="px-4 py-3 text-left font-medium text-neutral-500">Shift</th>
                <th className="px-4 py-3 text-left font-medium text-neutral-500">Status</th>
                <th className="px-4 py-3 text-right font-medium text-neutral-500">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200">
              {reviews.map((r) => (
                <tr key={r.id} className="hover:bg-neutral-50/50">
                  <td className="px-4 py-3 max-w-sm">
                    <div className="flex items-center gap-1 font-semibold text-amber-600">
                      <span>★</span> {r.rating}
                    </div>
                    <p className="text-neutral-700 text-xs mt-1 italic">
                      &ldquo;{r.comment || "Tanpa komentar"}&rdquo;
                    </p>
                    {r.hiddenReason && (
                      <div className="text-[11px] text-red-600 bg-red-50 p-1.5 rounded mt-1">
                        Alasan disembunyikan: {r.hiddenReason}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <div><span className="text-neutral-400">Oleh:</span> {r.reviewer.name} ({r.reviewer.role})</div>
                    <div><span className="text-neutral-400">Untuk:</span> {r.reviewee.name} ({r.reviewee.role})</div>
                  </td>
                  <td className="px-4 py-3 text-xs text-neutral-600">
                    <div>{r.booking.shift.title}</div>
                    <div className="text-neutral-400">{r.booking.shift.shop.shopName}</div>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {r.hiddenAt ? (
                      <span className="inline-block px-2 py-0.5 rounded text-xs font-semibold bg-red-100 text-red-800">
                        Disembunyikan
                      </span>
                    ) : (
                      <span className="inline-block px-2 py-0.5 rounded text-xs font-semibold bg-emerald-100 text-emerald-800">
                        Publik
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-right space-x-2">
                    {r.hiddenAt ? (
                      <button
                        onClick={() => handleUnhide(r.id)}
                        className="px-2.5 py-1 text-xs font-medium border border-neutral-300 rounded hover:bg-neutral-50"
                      >
                        Batal Sembunyikan
                      </button>
                    ) : (
                      <button
                        onClick={() => {
                          setSelectedReview(r);
                          setIsHideModal(true);
                          setReason("");
                          setErrorMsg(null);
                        }}
                        className="px-2.5 py-1 text-xs font-medium bg-red-600 text-white rounded hover:bg-red-700"
                      >
                        Sembunyikan
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal Dialog Sembunyikan Ulasan */}
      {isHideModal && selectedReview && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
          <div className="bg-white border border-neutral-200 rounded-lg max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-neutral-900">
              Sembunyikan Ulasan
            </h3>
            <p className="text-xs text-neutral-600">
              Ulasan tidak akan dihapus dari basis data, namun tidak lagi ditampilkan di aplikasi publik dan tidak diperhitungkan dalam agregasi rating.
            </p>

            <form onSubmit={handleHideSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  Alasan Penyembunyian (5 - 200 karakter):
                </label>
                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  rows={3}
                  className="w-full text-sm border border-neutral-300 rounded p-2 focus:outline-none focus:border-neutral-900"
                  placeholder="Misal: Mengandung ujaran kebencian atau kata-kata kasar..."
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
                  onClick={() => setIsHideModal(false)}
                  disabled={isSubmitting}
                  className="px-4 py-2 text-xs font-medium border border-neutral-300 text-neutral-700 rounded hover:bg-neutral-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 text-xs font-medium bg-red-600 text-white rounded hover:bg-red-700 disabled:opacity-50"
                >
                  {isSubmitting ? "Memproses..." : "Sembunyikan Ulasan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

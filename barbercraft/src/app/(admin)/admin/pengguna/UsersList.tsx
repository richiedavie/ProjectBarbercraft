"use client";

import React, { useState } from "react";
import { suspendUserAction, unsuspendUserAction } from "../actions";

interface UserItem {
  id: string;
  name: string;
  email: string;
  role: string;
  suspendedAt: Date | null;
  suspendedReason: string | null;
  createdAt: Date;
  barberProfile?: { shopName: string; city: string } | null;
  capsterProfile?: { id: string } | null;
  paymentReportsCount: number;
}

export function AdminUsersList({ users }: { users: UserItem[] }) {
  const [selectedUser, setSelectedUser] = useState<UserItem | null>(null);
  const [isSuspendModal, setIsSuspendModal] = useState(false);
  const [reason, setReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSuspendSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;

    if (reason.trim().length < 5 || reason.trim().length > 200) {
      setErrorMsg("Alasan penangguhan harus antara 5 hingga 200 karakter.");
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    const res = await suspendUserAction({
      targetUserId: selectedUser.id,
      reason,
    });

    if (!res.ok) {
      setErrorMsg(res.error || "Gagal menangguhkan akun.");
      setIsSubmitting(false);
      return;
    }

    setIsSuspendModal(false);
    setSelectedUser(null);
    window.location.reload();
  };

  const handleUnsuspend = async (userId: string) => {
    if (!confirm("Aktifkan kembali akun pengguna ini?")) return;
    const res = await unsuspendUserAction({ targetUserId: userId });
    if (!res.ok) {
      alert(res.error || "Gagal mengaktifkan kembali akun.");
      return;
    }
    window.location.reload();
  };

  return (
    <div className="space-y-4">
      {users.length === 0 ? (
        <div className="p-8 text-center bg-white border border-neutral-200 rounded-lg text-neutral-500 text-sm">
          Tidak ada pengguna ditemukan.
        </div>
      ) : (
        <div className="bg-white border border-neutral-200 rounded-lg overflow-hidden">
          <table className="min-w-full divide-y divide-neutral-200 text-sm">
            <thead className="bg-neutral-50">
              <tr>
                <th className="px-4 py-3 text-left font-medium text-neutral-500">Pengguna</th>
                <th className="px-4 py-3 text-left font-medium text-neutral-500">Peran</th>
                <th className="px-4 py-3 text-left font-medium text-neutral-500">Status</th>
                <th className="px-4 py-3 text-left font-medium text-neutral-500">Laporan Gaji Belum Dibayar</th>
                <th className="px-4 py-3 text-right font-medium text-neutral-500">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-neutral-50/50">
                  <td className="px-4 py-3">
                    <div className="font-medium text-neutral-900">{u.name}</div>
                    <div className="text-xs text-neutral-500">{u.email}</div>
                    {u.barberProfile && (
                      <div className="text-[11px] text-neutral-400">
                        {u.barberProfile.shopName} - {u.barberProfile.city}
                      </div>
                    )}
                    {u.capsterProfile && (
                      <div className="text-[11px] text-neutral-400">
                        Capster Profil Aktif
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-xs font-semibold text-neutral-700">
                    {u.role}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {u.suspendedAt ? (
                      <div>
                        <span className="inline-block px-2 py-0.5 rounded text-xs font-semibold bg-red-100 text-red-800">
                          Ditangguhkan
                        </span>
                        {u.suspendedReason && (
                          <div className="text-[11px] text-red-600 mt-0.5 max-w-xs truncate">
                            {u.suspendedReason}
                          </div>
                        )}
                      </div>
                    ) : (
                      <span className="inline-block px-2 py-0.5 rounded text-xs font-semibold bg-emerald-100 text-emerald-800">
                        Aktif
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-xs">
                    {u.role === "OWNER" ? (
                      u.paymentReportsCount > 0 ? (
                        <span className="font-bold text-red-600">
                          {u.paymentReportsCount} laporan
                        </span>
                      ) : (
                        <span className="text-neutral-400">0</span>
                      )
                    ) : (
                      <span className="text-neutral-300">-</span>
                    )}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-right space-x-2">
                    {u.role !== "ADMIN" && (
                      <>
                        {u.suspendedAt ? (
                          <button
                            onClick={() => handleUnsuspend(u.id)}
                            className="px-2.5 py-1 text-xs font-medium border border-neutral-300 rounded hover:bg-neutral-50"
                          >
                            Batal Tangguhkan
                          </button>
                        ) : (
                          <button
                            onClick={() => {
                              setSelectedUser(u);
                              setIsSuspendModal(true);
                              setReason("");
                              setErrorMsg(null);
                            }}
                            className="px-2.5 py-1 text-xs font-medium bg-red-600 text-white rounded hover:bg-red-700"
                          >
                            Tangguhkan
                          </button>
                        )}
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal Dialog Penangguhan User */}
      {isSuspendModal && selectedUser && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
          <div className="bg-white border border-neutral-200 rounded-lg max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-neutral-900">
              Tangguhkan Akun: {selectedUser.name}
            </h3>
            <p className="text-xs text-neutral-600 bg-red-50 p-3 rounded border border-red-200">
              Penangguhan akan membatalkan semua booking/shift masa depan pengguna ini dan mencegah login ke sistem.
            </p>

            <form onSubmit={handleSuspendSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1">
                  Alasan Penangguhan (5 - 200 karakter):
                </label>
                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  rows={3}
                  className="w-full text-sm border border-neutral-300 rounded p-2 focus:outline-none focus:border-neutral-900"
                  placeholder="Misal: Indikasi wanprestasi pembayaran gaji capster berulang kali..."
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
                  onClick={() => setIsSuspendModal(false)}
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
                  {isSubmitting ? "Memproses..." : "Tangguhkan Akun"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

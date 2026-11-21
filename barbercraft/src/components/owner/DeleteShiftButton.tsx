"use client";

import * as React from "react";
import { Trash2, Ban } from "lucide-react";
import { deleteShiftAction, cancelShiftAction } from "@/app/(owner)/owner/shift/actions";
import { CancelReasonModal } from "@/components/shared/CancelReasonModal";

interface DeleteShiftButtonProps {
  shiftId: string;
  hasBookings?: boolean;
}

export function DeleteShiftButton({ shiftId, hasBookings = false }: DeleteShiftButtonProps) {
  const [isDeleting, setIsDeleting] = React.useState(false);
  const [isCancelModalOpen, setIsCancelModalOpen] = React.useState(false);

  const handleDelete = async () => {
    const confirmDelete = window.confirm("Apakah Anda yakin ingin menghapus shift ini?");
    if (!confirmDelete) return;

    setIsDeleting(true);
    await deleteShiftAction(shiftId);
    setIsDeleting(false);
  };

  const handleCancelShift = async (reason: string) => {
    setIsDeleting(true);
    const res = await cancelShiftAction({
      shiftId,
      reason,
    });
    setIsDeleting(false);
    if (res.ok) {
      setIsCancelModalOpen(false);
    } else {
      alert(res.error || "Gagal membatalkan shift.");
    }
  };

  if (hasBookings) {
    return (
      <>
        <button
          type="button"
          onClick={() => setIsCancelModalOpen(true)}
          disabled={isDeleting}
          className="p-1.5 rounded-[8px] text-[#5C5C5C] hover:text-[#C0392B] hover:bg-red-50 transition-colors cursor-pointer disabled:opacity-40"
          title="Batalkan Shift"
          aria-label="Batalkan Shift"
        >
          <Ban className="w-4 h-4" strokeWidth={1.5} />
        </button>

        <CancelReasonModal
          isOpen={isCancelModalOpen}
          title="Batalkan Shift"
          onClose={() => setIsCancelModalOpen(false)}
          onConfirm={handleCancelShift}
          isPending={isDeleting}
        />
      </>
    );
  }

  return (
    <button
      type="button"
      onClick={handleDelete}
      disabled={isDeleting}
      className="p-1.5 rounded-[8px] text-[#5C5C5C] hover:text-[#C0392B] hover:bg-red-50 transition-colors cursor-pointer disabled:opacity-40"
      title="Hapus Shift"
      aria-label="Hapus Shift"
    >
      <Trash2 className="w-4 h-4" strokeWidth={1.5} />
    </button>
  );
}



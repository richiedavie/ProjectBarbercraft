"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { copy } from "@/lib/copy";
import { deleteCapsterAccountAction } from "@/app/actions/auth";

interface DeleteCapsterAccountCardProps {
  userEmail: string;
}

export function DeleteCapsterAccountCard({
  userEmail,
}: DeleteCapsterAccountCardProps) {
  const router = useRouter();
  const [confirmEmail, setConfirmEmail] = React.useState("");
  const [isPending, setIsPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const isEmailMatched =
    confirmEmail.trim().length > 0 &&
    confirmEmail.trim().toLowerCase() === userEmail.trim().toLowerCase();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!isEmailMatched || isPending) return;

    setError(null);
    setIsPending(true);
    try {
      const res = await deleteCapsterAccountAction({ confirmEmail });
      if (!res.ok) {
        setError(res.error || "Gagal menghapus akun.");
        setIsPending(false);
        return;
      }
      router.push("/login");
      router.refresh();
    } catch {
      setError("Terjadi kesalahan saat menghapus akun.");
      setIsPending(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white border border-[#C0392B] rounded-[12px] p-5 sm:p-6 space-y-4"
    >
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-[8px] border border-[#C0392B] bg-[#FFF9F0] text-[#C0392B] flex items-center justify-center shrink-0">
          <Trash2 className="w-5 h-5" strokeWidth={1.5} />
        </div>
        <div>
          <h3 className="text-sm font-bold text-[#C0392B]">
            {copy.deleteAccount.sectionTitle}
          </h3>
          <p className="text-xs text-[#5C5C5C] mt-1 max-w-xl">
            {copy.deleteAccount.sectionHint}
          </p>
        </div>
      </div>

      <div className="pt-2 border-t border-[#E6DFD3] flex flex-col sm:flex-row sm:items-end gap-3 justify-between">
        <div className="flex-1 max-w-md">
          <label
            htmlFor="confirm-delete-email"
            className="block text-xs font-bold text-[#1B1B1B]"
          >
            {copy.deleteAccount.emailLabel}
          </label>
          <p className="text-[11px] text-[#5C5C5C] mt-0.5">
            {copy.deleteAccount.emailHint} (
            <span className="font-mono text-[#1B1B1B]">{userEmail}</span>)
          </p>
          <input
            id="confirm-delete-email"
            type="email"
            value={confirmEmail}
            onChange={(e) => {
              setConfirmEmail(e.target.value);
              if (error) setError(null);
            }}
            placeholder={userEmail || copy.deleteAccount.emailPlaceholder}
            autoComplete="off"
            disabled={isPending}
            className="mt-2 w-full h-10 px-3 rounded-[10px] border border-[#E6DFD3] bg-[#FFF9F0] text-sm text-[#1B1B1B] placeholder:text-[#8C8375] focus:outline-none focus:border-[#C0392B]"
          />
        </div>

        <button
          type="submit"
          disabled={!isEmailMatched || isPending}
          className="inline-flex items-center justify-center gap-2 px-4 h-10 rounded-[10px] border border-[#C0392B] bg-[#C0392B] text-white text-xs font-bold shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <Trash2 className="w-4 h-4" strokeWidth={1.5} />
          <span>
            {isPending
              ? copy.deleteAccount.deletingBtn
              : copy.deleteAccount.deleteBtn}
          </span>
        </button>
      </div>

      {error && (
        <p className="text-xs text-[#C0392B] font-semibold">{error}</p>
      )}
    </form>
  );
}

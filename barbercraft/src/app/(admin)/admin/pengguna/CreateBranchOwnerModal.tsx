"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, X, Store } from "lucide-react";
import { createBranchOwnerAction } from "../actions";
import { copy } from "@/lib/copy";

export function CreateBranchOwnerModal() {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [managerName, setManagerName] = useState("");
  const [shopName, setShopName] = useState("Raapid Barbershop ");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");
  const [chairCount, setChairCount] = useState(2);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const resetForm = () => {
    setManagerName("");
    setShopName("Raapid Barbershop ");
    setEmail("");
    setPassword("");
    setWhatsapp("");
    setCity("");
    setAddress("");
    setChairCount(2);
    setErrorMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsSubmitting(true);

    const res = await createBranchOwnerAction({
      managerName,
      shopName,
      email,
      password,
      whatsapp,
      city,
      address,
      chairCount: Number(chairCount) || 2,
    });

    setIsSubmitting(false);

    if (!res.ok) {
      setErrorMsg(res.error || "Gagal membuat akun pengelola cabang.");
      return;
    }

    setSuccessMsg(`${copy.adminBranchOwner.successMsg} (${res.data.shopName})`);
    resetForm();
    setIsOpen(false);
    router.refresh();
  };

  return (
    <>
      <div className="flex flex-col items-end gap-2">
        <button
          type="button"
          onClick={() => {
            setErrorMsg(null);
            setIsOpen(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[10px] bg-[#F26B21] hover:bg-[#D85812] text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{copy.adminBranchOwner.addBtn}</span>
        </button>
        {successMsg && (
          <p className="text-xs font-semibold text-[#0F5C3A]">{successMsg}</p>
        )}
      </div>

      {isOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white border border-[#E6DFD3] rounded-[12px] max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-[#E6DFD3] pb-3">
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-[8px] bg-[#FFF9F0] border border-[#E6DFD3] flex items-center justify-center text-[#F26B21] shrink-0">
                  <Store className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#1B1B1B]">
                    {copy.adminBranchOwner.modalTitle}
                  </h3>
                  <p className="text-xs text-[#5C5C5C] mt-0.5">
                    {copy.adminBranchOwner.modalSubtitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 rounded-[6px] border border-[#E6DFD3] text-[#5C5C5C] hover:text-[#1B1B1B] cursor-pointer"
                aria-label={copy.adminBranchOwner.cancelBtn}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-[8px] border border-[#C0392B] bg-[#FFF9F0] text-xs font-medium text-[#C0392B]">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-[#1B1B1B] mb-1">
                    {copy.adminBranchOwner.managerNameLabel}
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={managerName}
                    onChange={(e) => setManagerName(e.target.value)}
                    placeholder={copy.adminBranchOwner.managerNamePlaceholder}
                    className="w-full h-10 px-3 rounded-[8px] border border-[#E6DFD3] bg-[#FFF9F0] text-sm text-[#1B1B1B] focus:outline-none focus:border-[#F26B21]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#1B1B1B] mb-1">
                    {copy.adminBranchOwner.shopNameLabel}
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={shopName}
                    onChange={(e) => setShopName(e.target.value)}
                    placeholder={copy.adminBranchOwner.shopNamePlaceholder}
                    className="w-full h-10 px-3 rounded-[8px] border border-[#E6DFD3] bg-[#FFF9F0] text-sm text-[#1B1B1B] focus:outline-none focus:border-[#F26B21]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-[#1B1B1B] mb-1">
                    {copy.adminBranchOwner.emailLabel}
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={copy.adminBranchOwner.emailPlaceholder}
                    className="w-full h-10 px-3 rounded-[8px] border border-[#E6DFD3] bg-[#FFF9F0] text-sm text-[#1B1B1B] focus:outline-none focus:border-[#F26B21]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#1B1B1B] mb-1">
                    {copy.adminBranchOwner.passwordLabel}
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    maxLength={128}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={copy.adminBranchOwner.passwordPlaceholder}
                    className="w-full h-10 px-3 rounded-[8px] border border-[#E6DFD3] bg-[#FFF9F0] text-sm text-[#1B1B1B] focus:outline-none focus:border-[#F26B21]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-[#1B1B1B] mb-1">
                    {copy.adminBranchOwner.whatsappLabel}
                  </label>
                  <input
                    type="tel"
                    required
                    value={whatsapp}
                    onChange={(e) => setWhatsapp(e.target.value)}
                    placeholder={copy.adminBranchOwner.whatsappPlaceholder}
                    className="w-full h-10 px-3 rounded-[8px] border border-[#E6DFD3] bg-[#FFF9F0] text-sm text-[#1B1B1B] focus:outline-none focus:border-[#F26B21]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#1B1B1B] mb-1">
                    {copy.adminBranchOwner.cityLabel}
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder={copy.adminBranchOwner.cityPlaceholder}
                    className="w-full h-10 px-3 rounded-[8px] border border-[#E6DFD3] bg-[#FFF9F0] text-sm text-[#1B1B1B] focus:outline-none focus:border-[#F26B21]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1B1B1B] mb-1">
                  {copy.adminBranchOwner.addressLabel}
                </label>
                <input
                  type="text"
                  required
                  minLength={5}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder={copy.adminBranchOwner.addressPlaceholder}
                  className="w-full h-10 px-3 rounded-[8px] border border-[#E6DFD3] bg-[#FFF9F0] text-sm text-[#1B1B1B] focus:outline-none focus:border-[#F26B21]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#1B1B1B] mb-1">
                  {copy.adminBranchOwner.chairCountLabel}
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  max={50}
                  value={chairCount}
                  onChange={(e) => setChairCount(Number(e.target.value) || 1)}
                  className="w-28 h-10 px-3 rounded-[8px] border border-[#E6DFD3] bg-[#FFF9F0] text-sm text-[#1B1B1B] focus:outline-none focus:border-[#F26B21]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[#E6DFD3]">
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-[8px] border border-[#E6DFD3] bg-white text-xs font-bold text-[#1B1B1B] hover:border-[#1B1B1B] cursor-pointer"
                >
                  {copy.adminBranchOwner.cancelBtn}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-[8px] bg-[#F26B21] hover:bg-[#D85812] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  {isSubmitting
                    ? copy.adminBranchOwner.submittingBtn
                    : copy.adminBranchOwner.submitBtn}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

"use client";

import * as React from "react";
import { Printer } from "lucide-react";

export function PrintInvoiceButton({ label }: { label: string }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="no-print inline-flex items-center gap-2 px-4 py-2 rounded-[8px] bg-[#1B1B1B] text-white text-xs font-bold hover:opacity-90 cursor-pointer"
    >
      <Printer className="w-3.5 h-3.5" />
      <span>{label}</span>
    </button>
  );
}

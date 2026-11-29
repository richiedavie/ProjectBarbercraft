import * as React from "react";
import { Download } from "lucide-react";
import { copy } from "@/lib/copy";
import { PrintInvoiceButton } from "@/components/shared/PrintInvoiceButton";

const MONTHS = [
  { value: 1, label: "Januari" },
  { value: 2, label: "Februari" },
  { value: 3, label: "Maret" },
  { value: 4, label: "April" },
  { value: 5, label: "Mei" },
  { value: 6, label: "Juni" },
  { value: 7, label: "Juli" },
  { value: 8, label: "Agustus" },
  { value: 9, label: "September" },
  { value: 10, label: "Oktober" },
  { value: 11, label: "November" },
  { value: 12, label: "Desember" },
];

export function MonthlyFinanceControls({
  actionPath,
  csvExportPath,
  year,
  month,
}: {
  actionPath: string;
  csvExportPath: string;
  year: number;
  month: number;
}) {
  const years = [year - 1, year, year + 1];

  return (
    <div className="no-print bg-white border border-[#E6DFD3] rounded-[12px] p-4 flex flex-wrap items-end justify-between gap-3">
      <form method="GET" action={actionPath} className="flex flex-wrap items-end gap-3">
        <div>
          <label
            htmlFor="month"
            className="block text-xs font-bold text-[#1B1B1B] uppercase mb-1"
          >
            {copy.monthlyFinance.monthLabel}
          </label>
          <select
            id="month"
            name="month"
            defaultValue={String(month)}
            className="h-10 px-3 rounded-[8px] border border-[#E6DFD3] bg-[#FFF9F0] text-sm text-[#1B1B1B]"
          >
            {MONTHS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="year"
            className="block text-xs font-bold text-[#1B1B1B] uppercase mb-1"
          >
            {copy.monthlyFinance.yearLabel}
          </label>
          <select
            id="year"
            name="year"
            defaultValue={String(year)}
            className="h-10 px-3 rounded-[8px] border border-[#E6DFD3] bg-[#FFF9F0] text-sm text-[#1B1B1B]"
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>

        <button
          type="submit"
          className="h-10 px-4 rounded-[8px] bg-[#1B1B1B] text-white text-xs font-bold cursor-pointer"
        >
          {copy.monthlyFinance.applyBtn}
        </button>
      </form>

      <div className="flex items-center gap-2 flex-wrap">
        <PrintInvoiceButton label={copy.monthlyFinance.printBtn} />
        <a
          href={`${csvExportPath}?year=${year}&month=${month}`}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-[8px] bg-[#F26B21] text-white text-xs font-bold hover:opacity-90"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{copy.monthlyFinance.downloadCsvBtn}</span>
        </a>
      </div>
    </div>
  );
}

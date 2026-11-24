import * as React from "react";

export interface BarChartDatum {
  label: string;
  primaryValue: number;
  secondaryValue?: number;
}

interface SimpleBarChartProps {
  data: BarChartDatum[];
  primaryLabel: string;
  secondaryLabel?: string;
  emptyText: string;
  formatValue?: (val: number) => string;
}

export function SimpleBarChart({
  data,
  primaryLabel,
  secondaryLabel,
  emptyText,
  formatValue = (v) => String(v),
}: SimpleBarChartProps) {
  const maxVal = Math.max(
    1,
    ...data.map((d) => Math.max(d.primaryValue, d.secondaryValue ?? 0))
  );
  const hasAnyData = data.some(
    (d) => d.primaryValue > 0 || (d.secondaryValue ?? 0) > 0
  );

  if (!hasAnyData) {
    return (
      <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-6 text-sm text-[#5C5C5C]">
        {emptyText}
      </div>
    );
  }

  return (
    <div className="bg-white border border-[#E6DFD3] rounded-[12px] p-5 space-y-4">
      <div className="flex flex-wrap items-center gap-4 text-xs">
        <span className="inline-flex items-center gap-1.5 font-medium text-[#1B1B1B]">
          <span className="w-3 h-3 rounded-[3px] bg-[#F26B21] inline-block" />
          {primaryLabel}
        </span>
        {secondaryLabel && (
          <span className="inline-flex items-center gap-1.5 font-medium text-[#5C5C5C]">
            <span className="w-3 h-3 rounded-[3px] bg-[#E6DFD3] inline-block" />
            {secondaryLabel}
          </span>
        )}
      </div>

      <div className="grid grid-cols-6 gap-2 sm:gap-4 items-end h-44 pt-4 border-b border-[#E6DFD3]">
        {data.map((item) => {
          const primaryPct = Math.round((item.primaryValue / maxVal) * 100);
          const secondaryPct =
            item.secondaryValue !== undefined
              ? Math.round((item.secondaryValue / maxVal) * 100)
              : 0;

          return (
            <div
              key={item.label}
              className="flex flex-col items-center justify-end h-full gap-1"
            >
              <div className="w-full flex items-end justify-center gap-1 h-32">
                <div
                  title={`${primaryLabel}: ${formatValue(item.primaryValue)}`}
                  style={{ height: `${Math.max(primaryPct, item.primaryValue > 0 ? 4 : 0)}%` }}
                  className="w-4 sm:w-6 bg-[#F26B21] rounded-t-[4px] transition-all"
                />
                {secondaryLabel !== undefined && (
                  <div
                    title={`${secondaryLabel}: ${formatValue(item.secondaryValue ?? 0)}`}
                    style={{
                      height: `${Math.max(
                        secondaryPct,
                        (item.secondaryValue ?? 0) > 0 ? 4 : 0
                      )}%`,
                    }}
                    className="w-4 sm:w-6 bg-[#E6DFD3] rounded-t-[4px] transition-all"
                  />
                )}
              </div>
              <span className="text-[11px] text-[#5C5C5C] font-medium pb-1 truncate max-w-full">
                {item.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}


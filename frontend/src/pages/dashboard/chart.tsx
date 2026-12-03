import type { ReactNode } from "react";

/** Chart colors from the brand (spec 3.6). Recharts takes them as SVG attributes. */
export const CHART = {
  sea: "#06D6A0",
  ink: "#073B4C",
  muted: "#4E6E78",
  grid: "#E3EAEC",
  panel: "#FFFFFF",
  page: "#F0F4F5",
};

/** 12px axis labels in ink-muted; money and counts in JetBrains Mono. */
export const axisTick = { fill: CHART.muted, fontSize: 12 };
export const numberTick = { fill: CHART.muted, fontSize: 11, className: "num" };

/** Tooltips are white panels with the full amounts. */
export function ChartTooltipBox({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-control bg-panel px-3 py-2 shadow-pop">
      <p className="text-small text-ink-muted">{title}</p>
      <p className="num text-[13px] font-semibold">{children}</p>
    </div>
  );
}

import type { ReactNode } from "react";

/**
 * Chart colors, as tokens (spec 3.6). Recharts puts them in SVG attributes, where the browser
 * reads the variables, so the charts follow dark mode with the rest of the page.
 */
export const CHART = {
  sea: "var(--color-sea)",
  ink: "var(--color-ink)",
  muted: "var(--color-ink-muted)",
  grid: "var(--color-grid)",
  panel: "var(--color-panel)",
  page: "var(--color-page)",
};

/** 12px axis labels in ink-muted; money and counts in JetBrains Mono. */
export const axisTick = { fill: CHART.muted, fontSize: 12 };
export const numberTick = { fill: CHART.muted, fontSize: 11, className: "num" };

/** Tooltips are raised panels with the full amounts. */
export function ChartTooltipBox({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-control bg-raised px-3 py-2 shadow-pop">
      <p className="text-small text-ink-muted">{title}</p>
      <p className="num text-[13px] font-semibold">{children}</p>
    </div>
  );
}

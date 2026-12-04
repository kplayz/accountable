import { format } from "date-fns";
import { money } from "@/lib/money";

/** A month from the API, "2026-12", as a local date on its first day. */
function firstDay(month: string): Date {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m - 1, 1);
}

/** Dec */
export function monthShort(month: string): string {
  return format(firstDay(month), "MMM");
}

/** December */
export function monthName(month: string): string {
  return format(firstDay(month), "MMMM");
}

/** Dec 2026, for tooltips, since the 12 months can span two years. */
export function monthWithYear(month: string): string {
  return format(firstDay(month), "MMM yyyy");
}

/** The best month's index, the latest one when months tie, or null when nothing was won. */
export function bestIndex(values: number[]): number | null {
  let best: number | null = null;
  values.forEach((v, i) => {
    if (v > 0 && (best === null || v >= values[best])) best = i;
  });
  return best;
}

/** Won ÷ (won + lost) as a whole percentage, or null with no closed deals (3.7). */
export function winRate(won: number, lost: number): number | null {
  return won + lost === 0 ? null : Math.round((won / (won + lost)) * 100);
}

/** Each funnel stage's share of the value at the stage before, as a whole percentage. */
export function sharesOfPrevious(values: number[]): (number | null)[] {
  return values.map((v, i) =>
    i === 0 || values[i - 1] === 0 ? null : Math.round((v / values[i - 1]) * 100),
  );
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Under "Won this month": "1 deal so far. November: $185,000" */
export function wonThisMonthLine(count: number, lastMonth: string, lastMonthValue: number): string {
  const sofar = count === 0 ? "No deals yet" : `${plural(count, "deal", "deals")} so far`;
  return `${sofar}. ${monthName(lastMonth)}: ${money(lastMonthValue)}`;
}

/** Under "Win rate": "30 won and 15 lost in 12 months" */
export function winRateLine(won: number, lost: number): string {
  return won + lost === 0 ? "No closed deals yet" : `${won} won and ${lost} lost in 12 months`;
}

/** The month before "2026-01" is "2025-12". */
export function previousMonth(month: string): string {
  const d = firstDay(month);
  return format(new Date(d.getFullYear(), d.getMonth() - 1, 1), "yyyy-MM");
}

import { addDays, differenceInCalendarDays, format, isSameYear, subDays } from "date-fns";
import { isOpen, type Stage } from "@/lib/stages";

// Whatever needs today takes it as an argument, from /api/me (useToday). The browser's own date can
// be a day off from the team's (R24).

/**
 * Calendar dates (close dates, follow-up dates) are plain YYYY-MM-DD strings with no time zone.
 * Read them only through parseDay(). `new Date("2026-12-03")` is midnight UTC, which is still
 * Dec 2 in the Americas.
 */
export function parseDay(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function toISODay(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

export function shiftDay(iso: string, days: number): string {
  return toISODay(addDays(parseDay(iso), days));
}

/** Dec 3, 2026 */
export function formatDay(iso: string): string {
  return format(parseDay(iso), "MMM d, yyyy");
}

/** Dec 3 */
export function formatShortDay(iso: string): string {
  return format(parseDay(iso), "MMM d");
}

/** Thursday, December 3 */
export function formatLongDay(iso: string): string {
  return format(parseDay(iso), "EEEE, MMMM d");
}

/** Dec 3, 2026: the date of a UTC timestamp, in local time. */
export function formatDayOf(utc: string): string {
  return format(new Date(utc), "MMM d, yyyy");
}

/** 2:15 PM, in local time, from a UTC timestamp. */
export function formatTime(utc: string): string {
  return format(new Date(utc), "h:mm a");
}

/** Today, 11:40 AM; Yesterday, 4:05 PM; Dec 1, 3:10 PM; or Nov 30, 2025, 5:45 PM. */
export function formatWhen(utc: string, today: string): string {
  const when = new Date(utc);
  const days = differenceInCalendarDays(parseDay(today), when);
  const time = format(when, "h:mm a");
  if (days === 0) return `Today, ${time}`;
  if (days === 1) return `Yesterday, ${time}`;
  if (isSameYear(when, parseDay(today))) return `${format(when, "MMM d")}, ${time}`;
  return `${format(when, "MMM d, yyyy")}, ${time}`;
}

/** The value for a datetime-local input, in local time. */
export function toDateTimeLocal(date: Date): string {
  return format(date, "yyyy-MM-dd'T'HH:mm");
}

/** R7: a deal is late when it's open and its close date is before today. */
export function isLate(deal: { stage: Stage; close_date: string }, today: string): boolean {
  return isOpen(deal.stage) && deal.close_date < today;
}

/** R8: Won and Lost show close dates no more than 30 days before today, future ones included. */
export function inBoardWindow(closeDate: string, today: string): boolean {
  return closeDate >= toISODay(subDays(parseDay(today), 30));
}

export type FollowUpState = "overdue" | "coming_up" | null;

/** R22: overdue before today; coming up from today to 7 days after. Done follow-ups are neither. */
export function followUpState(
  entry: { follow_up_date: string | null; follow_up_done: boolean },
  today: string,
): FollowUpState {
  if (!entry.follow_up_date || entry.follow_up_done) return null;
  if (entry.follow_up_date < today) return "overdue";
  if (entry.follow_up_date <= shiftDay(today, 7)) return "coming_up";
  return null;
}

export function daysBetween(fromISO: string, toISO: string): number {
  return differenceInCalendarDays(parseDay(toISO), parseDay(fromISO));
}

/** Today, Tomorrow or Dec 7. */
export function dueLabel(iso: string, today: string): string {
  const days = daysBetween(today, iso);
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  return formatShortDay(iso);
}

/** 1 day overdue, 7 days overdue. */
export function overdueLabel(iso: string, today: string): string {
  const days = daysBetween(iso, today);
  return days === 1 ? "1 day overdue" : `${days} days overdue`;
}

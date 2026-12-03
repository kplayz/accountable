import { formatDay } from "@/lib/dates";
import { money, moneyShort } from "@/lib/money";
import { cn } from "@/lib/utils";

/** Money in JetBrains Mono, always with its currency. */
export function Money({ value, className }: { value: number; className?: string }) {
  return <span className={cn("num", className)}>{money(value)}</span>;
}

/**
 * A short amount such as $1.2M, for the dashboard's figures. The full amount shows on hover and
 * is what screen readers read.
 */
export function ShortMoney({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn("num", className)} title={money(value)}>
      <span aria-hidden="true">{moneyShort(value)}</span>
      <span className="sr-only">{money(value)}</span>
    </span>
  );
}

/** A calendar date such as Dec 3, 2026. */
export function DateText({ value, className }: { value: string; className?: string }) {
  return (
    <time dateTime={value} className={className}>
      {formatDay(value)}
    </time>
  );
}

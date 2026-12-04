const whole = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

/** Money always shows its currency: $125,000. */
export function money(amount: number): string {
  return whole.format(Math.round(amount));
}

function trim(n: number, digits: number): string {
  return n.toFixed(digits).replace(/\.?0+$/, "");
}

/** Short forms for chart axes and the dashboard's figures: $950, $50k, $1.2M. */
export function moneyShort(amount: number): string {
  const n = Math.round(amount);
  if (Math.abs(n) < 1000) return `$${n}`;
  if (Math.abs(n) < 999_500) {
    const k = n / 1000;
    return `$${Math.abs(k) < 10 ? trim(k, 1) : Math.round(k)}k`;
  }
  return `$${trim(n / 1_000_000, 2)}M`;
}

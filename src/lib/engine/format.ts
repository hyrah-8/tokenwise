/** One money/percent formatter, shared by the engine's sentences and the results page. */
export function formatMoney(n: number): string {
  return n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: Math.abs(n) >= 100 ? 0 : 2,
  });
}

/** 0-100 value. One decimal below 10% so small savings do not round to "0%". */
export function formatPct(n: number): string {
  const v = Math.abs(n) >= 10 ? Math.round(n) : Math.round(n * 10) / 10;
  return `${v}%`;
}

/** How the admin writes numbers. A missing value is "Not measured", never 0. */
export const NOT_MEASURED = "Not measured";

const has = (n: number | null | undefined): n is number => typeof n === "number" && Number.isFinite(n);

export const count = (n: number | null | undefined) => (has(n) ? n.toLocaleString("en-US") : NOT_MEASURED);
export const percent = (n: number | null | undefined) => (has(n) ? `${n.toLocaleString("en-US")}%` : NOT_MEASURED);
export const mad = (n: number | null | undefined) =>
  has(n) ? `${n.toLocaleString("en-US", { maximumFractionDigits: Number.isInteger(n) ? 0 : 2 })} MAD` : NOT_MEASURED;
export const usd = (n: number | null | undefined) => {
  if (!has(n)) return NOT_MEASURED;
  if (n > 0 && n < 0.01) return "under $0.01";
  return `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

export function duration(ms: number | null | undefined): string {
  if (!has(ms)) return NOT_MEASURED;
  if (ms < 1000) return `${Math.round(ms)} ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`;
  return `${Math.floor(ms / 60_000)} min ${Math.round((ms % 60_000) / 1000)} s`;
}

export function every(seconds: number | null): string {
  if (!seconds) return "When needed";
  if (seconds < 90) return seconds === 60 ? "Every minute" : `Every ${seconds} seconds`;
  if (seconds < 5400) return `Every ${Math.round(seconds / 60)} minutes`;
  if (seconds < 86_400) return `Every ${Math.round(seconds / 3600)} hours`;
  return seconds === 86_400 ? "Every day" : `Every ${Math.round(seconds / 86_400)} days`;
}

export function when(value: string | null | undefined): string {
  if (!value) return "Never";
  return new Date(value).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function ago(value: string | null | undefined, now = Date.now()): string {
  if (!value) return "Never";
  const seconds = Math.max(0, Math.round((now - new Date(value).getTime()) / 1000));
  if (seconds < 60) return "Just now";
  const [n, unit] =
    seconds < 3600 ? [Math.floor(seconds / 60), "minute"]
    : seconds < 86_400 ? [Math.floor(seconds / 3600), "hour"]
    : [Math.floor(seconds / 86_400), "day"];
  return `${n} ${unit}${n === 1 ? "" : "s"} ago`;
}

/** "2026-12-24" → "24 Dec". Read as a plain date, so it never shifts a day with the time zone. */
export function dayLabel(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function monthLabel(iso: string): string {
  const [y, m] = iso.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-GB", { month: "short", year: "2-digit" });
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

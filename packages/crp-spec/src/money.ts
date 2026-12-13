import type { Currency } from "./constants.js";

const SYMBOLS: Record<Currency, string> = { USD: "$", GBP: "\u00a3", EUR: "\u20ac", AUD: "A$", CAD: "C$", NZD: "NZ$" };

/** Formats integer minor units (cents/pence) deterministically, e.g. 125000 USD -> "$1,250.00". */
export function formatMoney(minor: number, currency: Currency, opts: { signed?: boolean } = {}): string {
  const neg = minor < 0;
  const abs = Math.abs(minor);
  const whole = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const cents = (abs % 100).toString().padStart(2, "0");
  const sign = neg ? "-" : opts.signed && minor > 0 ? "+" : "";
  return sign + (SYMBOLS[currency] ?? currency + " ") + whole + "." + cents;
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Parses a calendar date (YYYY-MM-DD) to a UTC day number; null when invalid. */
export function dayNumber(date: string): number | null {
  const m = DATE_RE.exec(date);
  if (!m) return null;
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const d = new Date(t);
  if (d.getUTCFullYear() !== Number(m[1]) || d.getUTCMonth() !== Number(m[2]) - 1 || d.getUTCDate() !== Number(m[3])) return null;
  return Math.round(t / 86_400_000);
}

export function addDays(date: string, days: number): string {
  const n = dayNumber(date);
  if (n === null) throw new RangeError("Invalid date " + date);
  return new Date((n + days) * 86_400_000).toISOString().slice(0, 10);
}

export function formatDays(days: number): string {
  if (days === 0) return "No change";
  return (days > 0 ? "+" : "-") + Math.abs(days) + (Math.abs(days) === 1 ? " day" : " days");
}

const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
/** Strict RFC 3339 UTC timestamp ("Z" suffix). */
export function isUtcTimestamp(s: unknown): s is string {
  return typeof s === "string" && ISO_RE.test(s) && !Number.isNaN(Date.parse(s));
}

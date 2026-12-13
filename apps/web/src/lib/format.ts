import { formatDays, formatMoney, type Currency } from "@crp-protocol/spec";

export const money = (minor: number, currency: string, signed = false) => formatMoney(minor, currency as Currency, { signed });
export const days = formatDays;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** Deterministic (timezone-independent) date formatting: "26 Jan 2027". */
export function date(iso: string | null | undefined): string {
  if (!iso) return "\u2014";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? Number(m[3]) + " " + MONTHS[Number(m[2]) - 1] + " " + m[1] : iso;
}
/** "26 Jan 2027, 14:05 UTC" */
export function dateTime(iso: string | null | undefined): string {
  if (!iso) return "\u2014";
  const m = /T(\d{2}):(\d{2})/.exec(iso);
  return date(iso) + (m ? ", " + m[1] + ":" + m[2] + " UTC" : "");
}
export function relative(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return "\u2014";
  const s = Math.round((now - Date.parse(iso)) / 1000);
  const abs = Math.abs(s);
  const fmt = (n: number, u: string) => n + " " + u + (n === 1 ? "" : "s");
  const v = abs < 60 ? "just now" : abs < 3600 ? fmt(Math.floor(abs / 60), "minute") : abs < 86400 ? fmt(Math.floor(abs / 3600), "hour") : fmt(Math.floor(abs / 86400), "day");
  return v === "just now" ? v : s >= 0 ? v + " ago" : "in " + v;
}
export const short = (hex: string | null | undefined, n = 12) => (hex ? hex.slice(0, n) + "\u2026" : "\u2014");
export const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");

import { Prisma } from "@prisma/client";

export const CURRENCY = "MVR";

type Num = number | string | Prisma.Decimal | null | undefined;

export function toNum(v: Num): number {
  if (v === null || v === undefined) return 0;
  return typeof v === "number" ? v : Number(v.toString());
}

export function money(v: Num) {
  return `${CURRENCY} ${toNum(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function qty(v: Num, unit?: string) {
  const n = toNum(v);
  const s = Number.isInteger(n) ? n.toString() : n.toLocaleString("en-US", { maximumFractionDigits: 3 });
  return unit ? `${s} ${unit}` : s;
}

export function date(d: Date | string | null | undefined) {
  if (!d) return "—";
  const x = new Date(d);
  // DATE columns arrive as UTC midnight; show them as that calendar date in every time zone.
  const dateOnly = x.getUTCHours() === 0 && x.getUTCMinutes() === 0 && x.getUTCSeconds() === 0 && x.getUTCMilliseconds() === 0;
  return x.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", ...(dateOnly ? { timeZone: "UTC" } : {}) });
}

export function dateTime(d: Date | string | null | undefined) {
  if (!d) return "—";
  return new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/** yyyy-mm-dd for <input type="date"> */
export function isoDate(d: Date = new Date()) {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
}

/** READY_FOR_COLLECTION → "Ready for collection" (sentence case for status labels). */
export function label(enumValue: string) {
  const s = enumValue.toLowerCase().split("_").join(" ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * MySQL DATE columns (production, delivery and expiry dates) are stored by Prisma as UTC midnight.
 * These helpers convert between a local calendar date ("2026-11-29") and that representation,
 * so date-only values never shift by a day because of the server's time zone.
 */
export function dbDate(iso: string) {
  return new Date(iso + "T00:00:00.000Z");
}
export function todayDb() {
  return dbDate(isoDate());
}
export function dbIso(d: Date) {
  return d.toISOString().slice(0, 10);
}

/** Whole days from today until a DATE value (negative = in the past). */
export function daysUntil(d: Date | null | undefined) {
  if (!d) return null;
  return Math.round((dbDate(dbIso(new Date(d))).getTime() - todayDb().getTime()) / 86400000);
}

// Module owner: Shayaan Rasheed (25046929). Practice project, written with AI assistance.
export { cn } from "cn";

/** A business-rule failure with a message that is safe to show to the user. */
export class RuleError extends Error {}

/** What every server action returns to the form that called it. */
export type ActionResult = {
  ok: boolean;
  message: string;
  errors?: Record<string, string>;
  redirect?: string;
};

export const CURRENCY = "MVR";

export function money(value: unknown) {
  return `${CURRENCY} ${Number(value).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Quantities are stored to 3 decimals; show them without trailing zeros. */
export function qty(value: unknown) {
  return String(Math.round(Number(value) * 1000) / 1000);
}

export const round3 = (n: number) => Math.round(n * 1000) / 1000;

// Dates. Date-only columns (delivery, expiry, production date) are stored as UTC midnight.
export function isoDate(d: Date) {
  return d.toISOString().slice(0, 10);
}

export function parseDate(text: string) {
  const d = new Date(`${text}T00:00:00.000Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || isNaN(d.getTime())) throw new RuleError("Enter a valid date.");
  return d;
}

/** Today's calendar date on the server, as a date-only value. */
export function today() {
  const n = new Date();
  return new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()));
}

export function addDays(d: Date, days: number) {
  return new Date(d.getTime() + days * 86400000);
}

export function fmtDate(d: Date | null | undefined) {
  if (!d) return "-";
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
}

export function fmtDateTime(d: Date | null | undefined) {
  if (!d) return "-";
  return d.toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/** Start and end of a local calendar day, for filtering timestamp columns. */
export function dayRange(from: string, to: string) {
  return { gte: new Date(`${from}T00:00:00`), lte: new Date(`${to}T23:59:59.999`) };
}

/** Local calendar date (YYYY-MM-DD) of a timestamp. */
export function localDay(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export const ROLE_LABELS = {
  ADMIN: "Administrator",
  MANAGER: "Bakery Manager",
  PRODUCTION: "Production Staff",
  SALES: "Sales Staff",
  INVENTORY: "Inventory Staff",
  CUSTOMER: "Customer",
} as const;

export const STATUS_LABELS: Record<string, string> = {
  PLANNED: "Planned",
  IN_PROGRESS: "In Progress",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  RECEIVED: "Received",
  CONFIRMED: "Confirmed",
  IN_PREPARATION: "In Preparation",
  READY_FOR_COLLECTION: "Ready for Collection",
  COLLECTED: "Collected",
  CASH: "Cash",
  CARD: "Card",
  BANK_TRANSFER: "Bank Transfer",
  DELIVERY: "Delivery",
  PRODUCTION_USE: "Production use",
  PRODUCTION_OUTPUT: "Production output",
  SALE: "Counter sale",
  ORDER: "Customer order",
  ORDER_RETURN: "Order cancelled",
  WASTE: "Waste",
  ADJUSTMENT: "Adjustment",
};

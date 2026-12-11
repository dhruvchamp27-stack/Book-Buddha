import { formatRupees } from "../../../lib/format.js";

const IST = "Asia/Kolkata";

function parts(date: Date, opts: Intl.DateTimeFormatOptions): Record<string, string> {
  const out: Record<string, string> = {};
  for (const p of new Intl.DateTimeFormat("en-GB", { timeZone: IST, hourCycle: "h23", ...opts }).formatToParts(date)) out[p.type] = p.value;
  return out;
}

/** The IST calendar day of an instant, "YYYY-MM-DD". */
export function istDay(iso: string): string {
  const p = parts(new Date(iso), { year: "numeric", month: "2-digit", day: "2-digit" });
  return `${p["year"]}-${p["month"]}-${p["day"]}`;
}

export function istTime(iso: string): string {
  const p = parts(new Date(iso), { hour: "2-digit", minute: "2-digit" });
  return `${p["hour"]}:${p["minute"]}`;
}

/** "Today", "Yesterday", else "Fri 31 Oct 2025". */
export function dayHeading(day: string, now: Date = new Date()): string {
  const today = istDay(now.toISOString());
  if (day === today) return "Today";
  const yesterday = istDay(new Date(now.getTime() - 24 * 3600 * 1000).toISOString());
  if (day === yesterday) return "Yesterday";
  const d = new Date(`${day}T12:00:00Z`);
  const p = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short", year: "numeric" }).formatToParts(d);
  const g = (t: string): string => p.find((x) => x.type === t)?.value ?? "";
  return `${g("weekday")} ${g("day")} ${g("month")} ${g("year")}`;
}

export function fieldLabel(key: string): string {
  const base = key.replace(/_?paise$/i, "").replace(/Paise$/, "");
  const words = (base === "" ? key : base).replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/_/g, " ").trim().toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

export function showValue(key: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "number" && /paise$/i.test(key)) return formatRupees(value);
  if (typeof value === "string") {
    const m = DATE_ONLY.exec(value);
    if (m) return `${m[3]}/${m[2]}/${m[1]}`;
    if (/^\d{4}-\d{2}-\d{2}T/.test(value) && !Number.isNaN(Date.parse(value))) {
      const d = istDay(value);
      return `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(0, 4)} ${istTime(value)}`;
    }
    return value;
  }
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") return String(value);
  return JSON.stringify(value);
}

export interface Change { key: string; label: string; before: string; after: string }

/** Only the fields that differ. */
export function changesOf(before: Record<string, unknown> | null, after: Record<string, unknown> | null): Change[] {
  const keys = [...new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])];
  return keys
    .filter((k) => JSON.stringify(before?.[k] ?? null) !== JSON.stringify(after?.[k] ?? null))
    .map((k) => ({ key: k, label: fieldLabel(k), before: showValue(k, before?.[k]), after: showValue(k, after?.[k]) }));
}

/** Where a record can be opened, or undefined. */
export function recordPath(ev: { action: string; entityType: string | null; entityId: string }): string | undefined {
  const type = (ev.entityType ?? ev.action.split(/[._]/)[0] ?? "").toLowerCase();
  const act = ev.action.toLowerCase();
  const id = encodeURIComponent(ev.entityId);
  if (ev.entityId === "") return undefined;
  if (type === "invoice") return `/invoices/${id}`;
  if (type === "purchase_bill" || act.startsWith("purchase_bill")) return `/bills/${id}`;
  if (type === "expense" && !act.startsWith("expense_category")) return `/expenses/${id}`;
  if (type === "credit_note" || act.startsWith("credit_note")) return `/credit-notes/${id}`;
  if (type === "project" || type === "fair") return `/projects/${id}`;
  return undefined;
}

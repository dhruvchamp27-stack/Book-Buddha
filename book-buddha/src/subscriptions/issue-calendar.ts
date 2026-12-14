import { isValidIsoDate } from "../accounting/recurrence.js";

export type IssueFrequency = "WEEKLY" | "FORTNIGHTLY" | "MONTHLY" | "QUARTERLY";

function requireDate(value: string, label: string): void {
  if (typeof value !== "string" || !isValidIsoDate(value)) {
    throw new Error(`${label} is not a valid date (use YYYY-MM-DD).`);
  }
}

function daysInMonth(year: number, month: number): number {
  // month is 1-12. Day 0 of the next month is the last day of this one.
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function pad(n: number, width: number): string {
  return String(n).padStart(width, "0");
}

function format(year: number, month: number, day: number): string {
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;
}

/** Date `days` after an ISO date, using UTC calendar maths only (no local timezone). */
function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Issue dates from `from` to `to` inclusive. Month steps keep the start day-of-month, clamped to month end. */
export function issueDates(from: string, to: string, f: IssueFrequency): string[] {
  requireDate(from, "The start date");
  requireDate(to, "The end date");
  if (to < from) {
    throw new Error("The end date is before the start date.");
  }
  const dates: string[] = [];
  if (f === "WEEKLY" || f === "FORTNIGHTLY") {
    const step = f === "WEEKLY" ? 7 : 14;
    for (let current = from; current <= to; current = addDays(current, step)) {
      dates.push(current);
    }
    return dates;
  }
  const monthStep = f === "MONTHLY" ? 1 : 3;
  const [startYear, startMonth, startDay] = from.split("-").map(Number) as [number, number, number];
  for (let i = 0; ; i += 1) {
    const total = startYear * 12 + (startMonth - 1) + i * monthStep;
    const year = Math.floor(total / 12);
    const month = (total % 12) + 1;
    const date = format(year, month, Math.min(startDay, daysInMonth(year, month)));
    if (date > to) {
      return dates;
    }
    dates.push(date);
  }
}

/**
 * Issues (never copies) that should have been delivered by `asOf`.
 * With a frequency: issue dates on or before asOf, capped at the line's issues.
 * Without: all issues once asOf is on or after `to`, otherwise what was delivered.
 */
export function dueIssues(
  asOf: string,
  from: string,
  to: string,
  f: IssueFrequency | null,
  issues: number,
  deliveredIssues: number,
): number {
  requireDate(asOf, "The as-of date");
  requireDate(from, "The start date");
  requireDate(to, "The end date");
  if (f === null) {
    return asOf >= to ? issues : deliveredIssues;
  }
  if (asOf < from) {
    return 0;
  }
  const upTo = asOf < to ? asOf : to;
  return Math.min(issues, issueDates(from, upTo, f).length);
}

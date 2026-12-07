/**
 * Indian financial year (April to March) arithmetic on plain YYYY-MM-DD text.
 * This is calendar arithmetic only, never money, and it never goes through Date
 * (so no time-zone surprises).
 */

export interface YearRange {
  /** "2025-26" */
  label: string;
  /** "2025-04-01" */
  startsOn: string;
  /** "2026-03-31" */
  endsOn: string;
}

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** The April-March year that CONTAINS the date, or null when the text is not a date. */
export function financialYearContaining(iso: string): YearRange | null {
  const m = ISO.exec(iso);
  if (m === null) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const startYear = month >= 4 ? year : year - 1;
  return {
    label: `${startYear}-${String(startYear + 1).slice(-2)}`,
    startsOn: `${startYear}-04-01`,
    endsOn: `${startYear + 1}-03-31`,
  };
}

/** "2025-04-01" -> "1 Apr 2025". Text that is not a date is returned unchanged. */
export function formatDate(iso: string): string {
  const m = ISO.exec(iso);
  if (m === null) return iso;
  const name = MONTHS[Number(m[2]) - 1];
  return name === undefined ? iso : `${Number(m[3])} ${name} ${m[1]}`;
}

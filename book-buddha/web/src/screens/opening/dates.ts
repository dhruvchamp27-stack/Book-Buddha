/** "31/10/2025" -> "2025-10-31", or null when it is not a real calendar date. Calendar arithmetic only, no Date. */
export function parseDmy(text: string): string | null {
  const m = /^(\d{1,2})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(\d{4})$/.exec(text.trim());
  if (m === null) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = Number(m[3]);
  if (month < 1 || month > 12 || day < 1) return null;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 0;
  if (day > days) return null;
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** The first day (1 April) of the April-March year that contains the ISO date, as "DD/MM/YYYY"; "" if not a date. */
export function financialYearStartDmy(iso: string): string {
  const m = /^(\d{4})-(\d{2})-\d{2}/.exec(iso);
  if (m === null) return "";
  const month = Number(m[2]);
  const year = Number(m[1]);
  return `01/04/${month >= 4 ? year : year - 1}`;
}

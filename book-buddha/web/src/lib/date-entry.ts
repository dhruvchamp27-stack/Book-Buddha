/**
 * Typed date text <-> ISO "YYYY-MM-DD". Calendar arithmetic only, no time zones. The one use of the PC clock: a date
 * typed WITHOUT a year (3112, 31/12) takes this calendar year from the computer, not the app's settable "today"
 * (S50-4: "always catch 26 when no year is mentioned"). T and M still follow the app's "today".
 */

function pad(n: number, width = 2): string {
  return String(n).padStart(width, "0");
}

function daysInMonth(year: number, month: number): number {
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  return [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 0;
}

function build(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return null;
  return `${pad(year, 4)}-${pad(month)}-${pad(day)}`;
}

function splitIso(iso: string): { y: number; m: number; d: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m === null ? null : { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
}

/** "2025-10-22" -> "22/10/25"; anything else -> "". */
export function formatDateShort(iso: string | null | undefined): string {
  const p = iso ? splitIso(iso) : null;
  return p === null ? "" : `${pad(p.d)}/${pad(p.m)}/${pad(p.y % 100)}`;
}

function fullYear(text: string): number | null {
  if (text.length === 2) return 2000 + Number(text);
  if (text.length === 4) return Number(text);
  return null;
}

/**
 * Typed text -> ISO date, or null when it is not a real date.
 * Accepts DD/MM/YY, DD/MM/YYYY, D/M and DDMM (year = `yearWhenMissing`, by default this calendar year on the PC),
 * DDMMYY, DDMMYYYY; separators / - . ; "t" = today, "m" = first day of today's month. Two-digit years are 20YY.
 */
export function parseDateEntry(text: string, todayIso: string, yearWhenMissing: number = new Date().getFullYear()): string | null {
  const today = splitIso(todayIso);
  if (today === null) return null;
  const t = text.trim().toLowerCase();
  if (t === "t") return build(today.y, today.m, today.d);
  if (t === "m") return build(today.y, today.m, 1);

  const parts = t.split(/\s*[/.-]\s*/);
  if (parts.some((p) => !/^\d+$/.test(p))) return null;
  let d: string;
  let m: string;
  let y: string | undefined;
  if (parts.length === 1) {
    const digits = parts[0] ?? "";
    if (digits.length === 4) [d, m, y] = [digits.slice(0, 2), digits.slice(2), undefined];
    else if (digits.length === 6 || digits.length === 8) [d, m, y] = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)];
    else return null;
  } else if (parts.length === 2 || parts.length === 3) {
    [d, m, y] = [parts[0] ?? "", parts[1] ?? "", parts[2]];
  } else return null;
  if (d.length > 2 || m.length > 2) return null;
  const year = y === undefined ? yearWhenMissing : fullYear(y);
  if (year === null) return null;
  return build(year, Number(m), Number(d));
}

const grouping = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

/** Integer paise -> "1,02,280.00". Integer arithmetic only; non-integers and unsafe integers give "—". */
export function formatRupees(paise: number | null | undefined): string {
  if (paise === null || paise === undefined || !Number.isSafeInteger(paise)) return "—";
  const negative = paise < 0;
  const abs = Math.abs(paise);
  const rest = abs % 100;
  const rupees = (abs - rest) / 100;
  return `${negative ? "-" : ""}${grouping.format(rupees)}.${String(rest).padStart(2, "0")}`;
}

// Digits with optional comma groups (Indian or Western), then at most two decimals. No sign, no letters.
const RUPEE_TEXT = /^(?:\d+|\d{1,3}(?:,\d{2,3})+)(?:\.\d{1,2})?$/;

/**
 * Text typed by a person ("1,234.50") -> integer paise (123450), or null when it is not a valid amount.
 * Works on the digits as text, never multiplies a decimal by 100, so 0.07 is exactly 7 and 10.5 is exactly 1050.
 * Blank, negative, more than two decimals, letters and "1.2.3" all give null; the caller decides if blank is allowed.
 */
export function parseRupees(text: string): number | null {
  const trimmed = text.trim();
  if (!RUPEE_TEXT.test(trimmed)) return null;
  const [whole = "", fraction = ""] = trimmed.replace(/,/g, "").split(".");
  const paise = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(paise) ? paise : null;
}

/** ISO date ("2025-10-31" or a full ISO timestamp) -> "31/10/2025". */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return "—";
  return `${m[3]}/${m[2]}/${m[1]}`;
}

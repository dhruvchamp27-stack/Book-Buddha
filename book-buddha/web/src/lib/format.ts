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

/** ISO date ("2025-10-31" or a full ISO timestamp) -> "31/10/2025". */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return "—";
  return `${m[3]}/${m[2]}/${m[1]}`;
}

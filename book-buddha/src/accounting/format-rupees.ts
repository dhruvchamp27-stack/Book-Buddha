/**
 * Whole paise as Indian-grouped rupees, for the plain-English messages a person reads:
 * 15000000 -> "Rs 1,50,000", 150050 -> "Rs 1,500.50", 35400 -> "Rs 354", -500 -> "-Rs 5".
 * Paise are shown only when non-zero. The one rupee formatter for refusals and warnings, so no
 * message ever quotes a raw paise figure (DEF-2).
 */
export function formatRupees(paise: number): string {
  const sign = paise < 0 ? "-" : "";
  const abs = Math.abs(paise);
  const whole = Math.floor(abs / 100);
  const frac = abs % 100;
  const digits = String(whole);
  const last3 = digits.slice(-3);
  const rest = digits.slice(0, -3);
  const grouped = rest === "" ? last3 : `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${last3}`;
  return `${sign}Rs ${grouped}${frac === 0 ? "" : `.${String(frac).padStart(2, "0")}`}`;
}

const ONES = [
  "Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
  "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

const LAKH = 100_000;
const CRORE = 10_000_000;

/** 1 to 99 as words. */
function underHundred(n: number): string {
  if (n < 20) {
    return ONES[n]!;
  }
  const tens = TENS[Math.floor(n / 10)]!;
  return n % 10 === 0 ? tens : `${tens} ${ONES[n % 10]!}`;
}

/** 1 to 999 as words, no "and" (105 is "One Hundred Five"). */
function underThousand(n: number): string {
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  const parts: string[] = [];
  if (hundreds > 0) {
    parts.push(`${ONES[hundreds]!} Hundred`);
  }
  if (rest > 0) {
    parts.push(underHundred(rest));
  }
  return parts.join(" ");
}

/** 1 to 99,99,999 (just under one crore) as words: Lakh, Thousand, Hundred. */
function underCrore(n: number): string {
  const lakhs = Math.floor(n / LAKH);
  const thousands = Math.floor((n % LAKH) / 1000);
  const rest = n % 1000;
  const parts: string[] = [];
  if (lakhs > 0) {
    parts.push(`${underHundred(lakhs)} Lakh`);
  }
  if (thousands > 0) {
    parts.push(`${underHundred(thousands)} Thousand`);
  }
  if (rest > 0) {
    parts.push(underThousand(rest));
  }
  return parts.join(" ");
}

/** Any whole number from 0 up. The crore count is itself spelled in the same system. */
function wholeNumberWords(n: number): string {
  if (n === 0) {
    return "Zero";
  }
  const crores = Math.floor(n / CRORE);
  const rest = n % CRORE;
  const parts: string[] = [];
  if (crores > 0) {
    parts.push(`${crores >= CRORE ? wholeNumberWords(crores) : underCrore(crores)} Crore`);
  }
  if (rest > 0) {
    parts.push(underCrore(rest));
  }
  return parts.join(" ");
}

/**
 * Total in words for printed documents, e.g. 123500 paise is
 * "Rupees One Thousand Two Hundred Thirty Five Only". Indian numbering (Crore, Lakh, Thousand).
 * Takes whole paise; refuses anything that is not a whole, non-negative, safe number.
 */
export function amountInWords(paise: number): string {
  if (!Number.isFinite(paise)) {
    throw new RangeError("The amount must be a real number.");
  }
  if (!Number.isInteger(paise)) {
    throw new RangeError("The amount must be in whole paise.");
  }
  if (paise < 0) {
    throw new RangeError("The amount cannot be negative.");
  }
  if (paise > Number.MAX_SAFE_INTEGER) {
    throw new RangeError("The amount is too large to write in words.");
  }
  const rupees = Math.floor(paise / 100);
  const paiseLeft = paise % 100;
  const rupeeWords = wholeNumberWords(rupees);
  return paiseLeft === 0
    ? `Rupees ${rupeeWords} Only`
    : `Rupees ${rupeeWords} and Paise ${underHundred(paiseLeft)} Only`;
}

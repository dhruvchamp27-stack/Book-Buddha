/**
 * GSTIN (Indian GST number) checks for the bill reader (R15).
 *
 * A GSTIN is 15 characters: 2 digits (state), 5 letters + 4 digits + 1 letter (the PAN), 1 entity
 * character (1-9 or a letter), the letter Z, and a check character worked out from the first 14.
 * OCR confuses look-alike characters, so a read that fails the check may be repaired - but ONLY at
 * positions where the pattern demands a letter or a digit, and ONLY when the repaired number then
 * passes the check character. Anything else is returned untouched and marked unrepairable.
 */

const ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** The fixed shape of a GSTIN. */
export const GSTIN_PATTERN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

/** The check character that belongs after the first 14 characters (mod-36 algorithm). */
export function gstinCheckCharacter(first14: string): string | null {
  if (first14.length !== 14) return null;
  let sum = 0;
  for (let index = 0; index < 14; index += 1) {
    const value = ALPHABET.indexOf(first14[index] as string);
    if (value < 0) return null;
    const product = value * (index % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return ALPHABET[(36 - (sum % 36)) % 36] as string;
}

/** True when the text has the GSTIN shape AND its check character is right. */
export function isValidGstin(value: string): boolean {
  const text = value.trim().toUpperCase();
  return GSTIN_PATTERN.test(text) && gstinCheckCharacter(text.slice(0, 14)) === text[14];
}

/** What the pattern demands at each of the 15 positions: a digit, a letter, or either. */
const POSITION_KIND: ReadonlyArray<"digit" | "letter" | "any"> = [
  "digit", "digit",
  "letter", "letter", "letter", "letter", "letter",
  "digit", "digit", "digit", "digit",
  "letter",
  "any",
  "letter", // always the letter Z
  "any",
];

/** Look-alike pairs OCR mixes up: digit -> letter that is often misread for it, and back. */
const DIGIT_TO_LETTER: Readonly<Record<string, string>> = { "0": "O", "1": "I", "5": "S", "8": "B", "2": "Z" };
const LETTER_TO_DIGIT: Readonly<Record<string, string>> = { O: "0", I: "1", S: "5", B: "8", Z: "2" };

export interface GstinReading {
  /** The best reading: the repaired number when a repair worked, otherwise the cleaned text as read. */
  readonly value: string;
  /** True when the number passes the pattern AND the check character. */
  readonly valid: boolean;
  /** True when characters were changed to get there. */
  readonly repaired: boolean;
  /** Plain-English reason when `valid` is false. */
  readonly note?: string;
}

/**
 * Check a GSTIN as read from a bill, repairing common look-alike misreads when that makes it valid.
 * Never invents anything: with no repair that passes the check, the text is returned as read.
 */
export function readGstin(raw: string): GstinReading {
  const text = raw.replace(/[^0-9A-Za-z]/g, "").toUpperCase();
  if (text.length !== 15) {
    return { value: text, valid: false, repaired: false, note: "A GSTIN has 15 characters; this one has " + text.length + "." };
  }
  if (isValidGstin(text)) return { value: text, valid: true, repaired: false };

  // Positions where a look-alike swap could be needed: the pattern demands a digit but a letter
  // that looks like one stands there (or the reverse). Positions that allow either are left alone.
  const candidates: Array<{ position: number; replacement: string }> = [];
  for (let position = 0; position < 15; position += 1) {
    const kind = POSITION_KIND[position] as "digit" | "letter" | "any";
    const char = text[position] as string;
    if (kind === "digit" && /[A-Z]/.test(char) && LETTER_TO_DIGIT[char] !== undefined) {
      candidates.push({ position, replacement: LETTER_TO_DIGIT[char] as string });
    } else if (kind === "letter" && /\d/.test(char) && DIGIT_TO_LETTER[char] !== undefined) {
      candidates.push({ position, replacement: DIGIT_TO_LETTER[char] as string });
    }
    // The check character (15th) may be a letter or a digit, so a look-alike swap is tried there in
    // either direction; it is accepted only if it makes the check character valid.
    if (position === 14) {
      if (/[A-Z]/.test(char) && LETTER_TO_DIGIT[char] !== undefined) candidates.push({ position, replacement: LETTER_TO_DIGIT[char] as string });
      else if (/\d/.test(char) && DIGIT_TO_LETTER[char] !== undefined) candidates.push({ position, replacement: DIGIT_TO_LETTER[char] as string });
    }
  }
  const limited = candidates.slice(0, 8);
  const found: string[] = [];
  let bestChanges = Infinity;
  for (let mask = 1; mask < 1 << limited.length; mask += 1) {
    const chars = text.split("");
    let changes = 0;
    limited.forEach((candidate, index) => {
      if ((mask & (1 << index)) !== 0) {
        chars[candidate.position] = candidate.replacement;
        changes += 1;
      }
    });
    const attempt = chars.join("");
    if (!isValidGstin(attempt)) continue;
    if (changes < bestChanges) {
      bestChanges = changes;
      found.length = 0;
    }
    if (changes === bestChanges && !found.includes(attempt)) found.push(attempt);
  }
  if (found.length === 1) return { value: found[0] as string, valid: true, repaired: true };
  if (found.length > 1) {
    return { value: text, valid: false, repaired: false, note: "This GSTIN could be read more than one way; please check it." };
  }
  return {
    value: text,
    valid: false,
    repaired: false,
    note: GSTIN_PATTERN.test(text)
      ? "The check character of this GSTIN does not match; please check it."
      : "This does not look like a GSTIN; please check it.",
  };
}

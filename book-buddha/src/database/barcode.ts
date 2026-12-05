import { RepositoryValidationError } from "./errors.js";

/**
 * S23-2. The one place a barcode is cleaned up, so a typed code, a scanned code and an imported code all
 * compare equal. Pure: no database.
 *
 * - Spaces and hyphens are removed; blank becomes null.
 * - A valid ISBN-10 is converted to its ISBN-13 (978 + the first nine digits + a new check digit), so the
 *   old and new forms of the same book are one code. An ISBN-10-looking code with a bad check digit is kept
 *   as typed. Every other kind of code (EAN-8, UPC-A, in-house) is kept as it is.
 * - Refused: more than 64 characters, or anything other than letters and digits.
 */
export const BARCODE_MAX_LENGTH = 64;

function isbn10IsValid(code: string): boolean {
  if (!/^\d{9}[\dX]$/.test(code)) return false;
  let sum = 0;
  for (let i = 0; i < 10; i += 1) {
    const ch = code.charAt(i);
    sum += (10 - i) * (ch === "X" ? 10 : Number(ch));
  }
  return sum % 11 === 0;
}

function isbn10ToIsbn13(code: string): string {
  const body = `978${code.slice(0, 9)}`;
  let sum = 0;
  for (let i = 0; i < 12; i += 1) sum += Number(body.charAt(i)) * (i % 2 === 0 ? 1 : 3);
  return `${body}${(10 - (sum % 10)) % 10}`;
}

export function normaliseBarcode(raw: string): string | null {
  const stripped = raw.trim().replace(/[\s-]+/g, "");
  if (stripped === "") return null;
  if (stripped.length > BARCODE_MAX_LENGTH) {
    throw new RepositoryValidationError(`A barcode can be at most ${BARCODE_MAX_LENGTH} characters long.`);
  }
  if (!/^[A-Za-z0-9]+$/.test(stripped)) {
    throw new RepositoryValidationError("A barcode can contain only letters and digits (spaces and hyphens are ignored).");
  }
  const code = /^\d{9}x$/.test(stripped) ? `${stripped.slice(0, 9)}X` : stripped;
  return isbn10IsValid(code) ? isbn10ToIsbn13(code) : code;
}

export interface BarcodeWarning {
  readonly code: "ISBN10_BAD_CHECK_DIGIT";
  readonly message: string;
}

/**
 * BF-8. A code that looks like an ISBN-10 (nine digits then a digit or X) whose check digit does not match is
 * still saved as typed; this says so. Pure: strips the same way `normaliseBarcode` does and never throws (a code
 * `normaliseBarcode` would refuse is its job to refuse). A plain 10-digit in-house code can match by chance.
 */
export function barcodeWarnings(raw: string): BarcodeWarning[] {
  const stripped = raw.trim().replace(/[\s-]+/g, "");
  if (!/^\d{9}[\dXx]$/.test(stripped) || isbn10IsValid(stripped.toUpperCase())) return [];
  return [{
    code: "ISBN10_BAD_CHECK_DIGIT",
    message: "This looks like an ISBN-10 but its check digit does not match. Check it against the book. You can still save it.",
  }];
}

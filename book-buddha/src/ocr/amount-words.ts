/**
 * R15: "Amount in words" ("Rupees One Lakh Twenty Nine Thousand Four Hundred Ninety Seven Only")
 * -> paise, using Indian numbering (hundred, thousand, lakh, crore). The words are an independent
 * check on the printed total. OCR typos ("Lokh", "Thousond") are tolerated by a small spelling
 * distance; anything that cannot be understood returns null, never a guess.
 */

const UNITS: Readonly<Record<string, number>> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
  eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const SCALES: Readonly<Record<string, number>> = {
  hundred: 100, thousand: 1000, lakh: 100000, lakhs: 100000, lac: 100000, lacs: 100000, crore: 10000000, crores: 10000000,
};
const FILLERS = new Set(["rupees", "rupee", "rs", "inr", "and", "only", "of", "indian", "paise", "paisa", "ps", "amount", "in", "words", "word"]);

function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    let diagonal = row[0] as number;
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const above = row[j] as number;
      row[j] = Math.min(above + 1, (row[j - 1] as number) + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = above;
    }
  }
  return row[b.length] as number;
}

type Word = { readonly kind: "unit"; readonly value: number } | { readonly kind: "scale"; readonly value: number };

function resolve(token: string): Word | null {
  if (UNITS[token] !== undefined) return { kind: "unit", value: UNITS[token] as number };
  if (SCALES[token] !== undefined) return { kind: "scale", value: SCALES[token] as number };
  const allowed = token.length >= 7 ? 2 : token.length >= 4 ? 1 : 0;
  if (allowed === 0) return null;
  let best: { word: Word; distance: number } | null = null;
  let tie = false;
  const consider = (name: string, word: Word): void => {
    const d = distance(token, name);
    if (d > allowed) return;
    if (best === null || d < best.distance) { best = { word, distance: d }; tie = false; }
    else if (d === best.distance && best.word.value !== word.value) tie = true;
  };
  for (const [name, value] of Object.entries(UNITS)) consider(name, { kind: "unit", value });
  for (const [name, value] of Object.entries(SCALES)) consider(name, { kind: "scale", value });
  if (best === null || tie) return null;
  return (best as { word: Word }).word;
}

/** A run of number words -> a whole number, or null when a word is not understood. */
function wordsToNumber(tokens: readonly string[]): number | null {
  let total = 0;
  let current = 0;
  let seen = false;
  for (const token of tokens) {
    if (FILLERS.has(token)) continue;
    const word = resolve(token);
    if (word === null) return null;
    seen = true;
    if (word.kind === "unit") current += word.value;
    else if (word.value === 100) current = (current === 0 ? 1 : current) * 100;
    else { total += (current === 0 ? 1 : current) * word.value; current = 0; }
  }
  return seen ? total + current : null;
}

/** "Rupees ... Only" text -> paise, or null. A "... and Fifty Paise" tail is understood. */
export function parseAmountInWords(text: string): number | null {
  const tokens = text.toLowerCase().replace(/[^a-z\s]/g, " ").split(/\s+/).filter((token) => token !== "");
  const paiseAt = tokens.findIndex((token) => token === "paise" || token === "paisa");
  let rupeeTokens = tokens;
  let paiseTokens: string[] = [];
  if (paiseAt > 0) {
    const andAt = tokens.lastIndexOf("and", paiseAt);
    if (andAt >= 0) {
      rupeeTokens = tokens.slice(0, andAt);
      paiseTokens = tokens.slice(andAt + 1, paiseAt);
    }
  }
  const rupees = wordsToNumber(rupeeTokens);
  if (rupees === null) return null;
  const paise = paiseTokens.length > 0 ? wordsToNumber(paiseTokens) : 0;
  if (paise === null || paise >= 100) return null;
  return rupees * 100 + paise;
}

/** Find the amount-in-words line (it may wrap onto the next line) and read it. */
export function findAmountInWords(lines: readonly string[]): number | null {
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] as string;
    const labelled = /(?:amount\s*in\s*words|in\s*words|rupees)\s*[:\-.]?\s*(.*)$/i.exec(line);
    const bare = /^\W*rs\.?\s+([A-Za-z][A-Za-z\s-]*)$/i.exec(line);
    let text = labelled?.[1] ?? bare?.[1];
    if (text === undefined) continue;
    if (!/\bonly\b/i.test(text) && lines[index + 1] !== undefined && /\bonly\b/i.test(lines[index + 1] as string)) {
      text = `${text} ${lines[index + 1] as string}`;
    }
    text = text.replace(/\bonly\b.*$/i, "");
    const value = parseAmountInWords(text);
    if (value !== null && value > 0) return value;
  }
  return null;
}

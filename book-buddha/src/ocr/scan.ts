/**
 * R15: the whole read of one bill file - text, proposal and, for Gujarati titles, a second read.
 *
 * Owner ruling S24-2: OCRia reads Latin and Devanagari well but garbles short Gujarati titles. When
 * OCR was used and a line's description has Gujarati script (U+0A80-U+0AFF), or is junk on a bill
 * that otherwise has Gujarati, the file is read a second time with Tesseract (English + Gujarati)
 * and those lines' descriptions are taken from it, matching rows by amount. Everything else stays
 * from OCRia.
 *
 * The second read runs ONLY when `eng.traineddata` AND `guj.traineddata` are on disk: the engine
 * would otherwise download them. Without them it is skipped, the OCRia titles stay "please check",
 * and a warning says so.
 */
import { parseBill, type BillProposal, type ProposalLine } from "./parse-bill.js";
import {
  defaultTessdataFolder,
  readBillText,
  readTesseractText,
  tessdataInstalled,
  type ReadTextOptions,
  type TextSource,
} from "./read-text.js";

export interface ScanResult {
  readonly text: string;
  readonly source: TextSource;
  readonly proposal: BillProposal;
  readonly warnings: readonly string[];
  /** "done" = second read used; "skipped" = wanted but language data missing; "not-needed". */
  readonly secondRead: "done" | "skipped" | "not-needed";
}

export const GUJARATI_SCRIPT = /[઀-૿]/;
export const GUJARATI_NOT_CHECKED = "Gujarati titles not double-checked: language data not installed";

/** Does this OCRia read call for the Gujarati second read? */
export function needsGujaratiSecondRead(text: string, proposal: BillProposal): boolean {
  if (proposal.lines.some((line) => GUJARATI_SCRIPT.test(line.description.value))) return true;
  return GUJARATI_SCRIPT.test(text) && proposal.lines.some((line) => !line.description.sure);
}

const wanted = (line: ProposalLine): boolean => GUJARATI_SCRIPT.test(line.description.value) || !line.description.sure;

/**
 * Tesseract sometimes glues the QTY column onto the title ("ચિત્રકામ પોથી 3"). Drop a trailing plain
 * (0-9) number only when it equals the row's quantity; a Gujarati digit ("ભાગ ૨") is part of the title.
 */
function dropGluedQuantity(title: string, quantity: number | null): string {
  const tail = /\s+(\d+)\s*$/.exec(title);
  if (tail === null || quantity === null || Number(tail[1]) !== quantity) return title;
  const rest = title.slice(0, tail.index).trim();
  return rest === "" ? title : rest;
}

/** Take the wanted lines' descriptions from the second read, matching rows by printed amount. */
export function mergeSecondRead(proposal: BillProposal, second: BillProposal): BillProposal {
  const unused = [...second.lines];
  const lines = proposal.lines.map((line): ProposalLine => {
    if (!wanted(line) || line.amountPaise.value === null) return line;
    const at = unused.findIndex((candidate) => candidate.amountPaise.value === line.amountPaise.value && candidate.description.value.trim() !== "");
    if (at < 0) return line;
    const [match] = unused.splice(at, 1) as [ProposalLine];
    return {
      ...line,
      description: { value: dropGluedQuantity(match.description.value, line.quantity.value ?? match.quantity.value), sure: false, note: "Read by a second engine (Tesseract, Gujarati); please check the title." },
    };
  });
  const first = lines[0];
  return {
    ...proposal,
    lines,
    expense: {
      ...proposal.expense,
      description: first === undefined ? proposal.expense.description : { value: first.description.value, sure: first.description.sure },
    },
  };
}

const DEVANAGARI_SCRIPT = /[ऀ-ॿ]/;

/** Gujarati / Devanagari titles read by OCR are never "sure": OCR garbles short titles in these scripts. */
export function markScriptTitlesUnsure(proposal: BillProposal, gujaratiNote: string): BillProposal {
  const lines = proposal.lines.map((line): ProposalLine => {
    const text = line.description.value;
    if (GUJARATI_SCRIPT.test(text)) return { ...line, description: { value: text, sure: false, note: gujaratiNote } };
    if (DEVANAGARI_SCRIPT.test(text)) return { ...line, description: { value: text, sure: false, note: "Devanagari title read by OCR — please check" } };
    return line;
  });
  const first = lines[0];
  return {
    ...proposal,
    lines,
    expense: { ...proposal.expense, description: first === undefined ? proposal.expense.description : { value: first.description.value, sure: first.description.sure } },
  };
}

export async function scanBill(bytes: Buffer, mimeType: string, options: ReadTextOptions = {}): Promise<ScanResult> {
  const { text, source } = await readBillText(bytes, mimeType, options);
  const parsed = parseBill(text);
  let proposal = parsed.proposal;
  const warnings = [...parsed.warnings];
  let secondRead: ScanResult["secondRead"] = "not-needed";

  const wantsSecondRead = source === "ocr" && needsGujaratiSecondRead(text, proposal);
  if (source === "ocr") proposal = markScriptTitlesUnsure(proposal, "Gujarati title read by OCR — please check");
  if (wantsSecondRead) {
    const folder = options.tessdataFolder ?? defaultTessdataFolder();
    if (tessdataInstalled(folder)) {
      try {
        const second = parseBill(await readTesseractText(bytes, folder));
        proposal = mergeSecondRead(proposal, second.proposal);
        secondRead = "done";
      } catch {
        secondRead = "skipped";
        warnings.push("Gujarati titles not double-checked: the second read failed");
      }
    } else {
      secondRead = "skipped";
      warnings.push(GUJARATI_NOT_CHECKED);
      proposal = markScriptTitlesUnsure(proposal, GUJARATI_NOT_CHECKED);
    }
  }
  return { text, source, proposal, warnings, secondRead };
}

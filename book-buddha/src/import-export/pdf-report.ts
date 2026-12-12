/**
 * PDF export for the nine reports (Q16-b). It only RENDERS the table a report export already built
 * (`buildExport`), so a figure in the PDF is the figure in the CSV and on the screen.
 *
 * Plain on purpose: A4, built-in Helvetica for Latin text. That font has no rupee sign, so every amount and
 * heading says "Rs" and the rupee character is replaced wherever it appears (Q16-c). A heading row repeats at
 * the top of every page, totals rows are bold, and every page carries "Page x of y".
 *
 * Hindi and Gujarati names (S22): text in the Devanagari (U+0900-U+097F) and Gujarati (U+0A80-U+0AFF) ranges
 * is printed in the embedded Noto Sans Devanagari / Noto Sans Gujarati (assets/fonts, SIL OFL). pdfkit shapes
 * them with fontkit's Indic shaper (conjuncts, matras). A mixed string is split into runs, one font per run.
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import PDFDocument from "pdfkit";
import type { ExportTable } from "./exports.js";

/** The reports that can be a PDF, with the title printed on the page. Every other export is a list. */
export const PDF_REPORT_TITLES = {
  "trial-balance": "Trial Balance",
  "profit-and-loss": "Profit and Loss",
  "balance-sheet": "Balance Sheet",
  "customer-statement": "Customer Statement",
  "customer-balance-detail": "Customer Balance Detail",
  "collections": "Collections",
  "stock-ageing": "Stock Ageing",
  "inventory-valuation-detail": "Inventory Valuation Detail",
  "item-profitability": "Item Profitability",
  "supplier-balance-detail": "Supplier Balance Detail",
  "cash-flow": "Cash Flow Statement",
  "general-ledger": "General Ledger",
  "transaction-detail": "Transaction Detail by Account",
  "supplier-statement": "Supplier Statement",
  "receivables-ageing": "Receivables Ageing",
  "payables-ageing": "Payables Ageing",
  // 9.8b: landscape automatically (more than 7 columns); export-routes refuses more than 12 columns.
  "profit-and-loss-columns": "Profit and Loss",
  "balance-sheet-columns": "Balance Sheet",
} as const;
export type PdfReportDataset = keyof typeof PDF_REPORT_TITLES;

export const PDF_NOT_AVAILABLE_MESSAGE = "PDF is available for reports only. Download this list as .xlsx or .csv.";

export function isPdfReport(dataset: string): dataset is PdfReportDataset {
  return Object.prototype.hasOwnProperty.call(PDF_REPORT_TITLES, dataset);
}

export interface PdfReportInput {
  readonly title: string;
  readonly companyName: string;
  /** "Period: ..." or "As at ..." line. */
  readonly periodLabel: string;
  readonly table: ExportTable;
  /** The dataset name; a trial balance table without a Total row gets one (the export already has it). */
  readonly dataset?: string;
  /** Tests pass false so the page text can be read straight from the bytes. Default true. */
  readonly compress?: boolean;
  /** BF-11: footer line printed on every page ("Audit fingerprint: ..." or the broken-chain warning). */
  readonly auditFingerprint?: string;
}

const MONEY = /^-?\d+\.\d{2}$/;
const NUMBERISH = /^-?\d+(\.\d+)?$/;
const TOTAL_WORD = /^(sub)?total$/i;

type Script = "latin" | "devanagari" | "gujarati";
const DEVANAGARI = /[\u0900-\u097f]/;
const GUJARATI = /[\u0a80-\u0aff]/;
/** Space, digits, punctuation and the joiners (ZWJ/ZWNJ) take the font of the text around them. */
const NEUTRAL = /^[\u0000-\u0040\u005b-\u0060\u007b-\u00bf\u200c\u200d]$/;

/** Fonts ship in book-buddha/assets/fonts: two levels above src/import-export and above dist/import-export. */
const FONT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "assets", "fonts");
const SCRIPT_FONTS = {
  devanagari: { regular: "NotoSansDevanagari-Regular.ttf", bold: "NotoSansDevanagari-Bold.ttf" },
  gujarati: { regular: "NotoSansGujarati-Regular.ttf", bold: "NotoSansGujarati-Bold.ttf" },
} as const;

/** Latin-1, Devanagari and Gujarati: the rupee sign becomes "Rs"; any other character becomes "?". */
export function pdfSafe(text: string): string {
  return text.replace(/₹\s*/g, "Rs ").replace(new RegExp(PDF_UNPRINTABLE_CLASS, "g"), "?");
}

/** The one character rule (BF-7): anything outside Latin-1, Devanagari, Gujarati and the joiners prints as "?". */
const PDF_UNPRINTABLE_CLASS = "[^\\t\\n\\r\\x20-\\x7e\\xa0-\\xff\\u0900-\\u097f\\u0a80-\\u0aff\\u200c\\u200d]";

/** The distinct characters in `text` that `pdfSafe` would turn into "?" (the rupee sign is not one: it prints as "Rs"). Whole characters, so an emoji counts once. */
export function unprintableCharacters(text: string): string[] {
  const found = text.replace(/\u20b9/g, "").match(new RegExp(PDF_UNPRINTABLE_CLASS, "gu"));
  return found === null ? [] : [...new Set(found)];
}

function scriptOf(ch: string): Script | "neutral" {
  if (DEVANAGARI.test(ch)) return "devanagari";
  if (GUJARATI.test(ch)) return "gujarati";
  return NEUTRAL.test(ch) ? "neutral" : "latin";
}

/** Splits text into runs of one script each; neutral characters join the run before them (or the one after). */
export function splitScriptRuns(text: string): { text: string; script: Script }[] {
  const runs: { text: string; script: Script }[] = [];
  let pending = "";
  for (const ch of text) {
    const s = scriptOf(ch);
    if (s === "neutral") {
      if (runs.length > 0) runs[runs.length - 1]!.text += ch;
      else pending += ch;
      continue;
    }
    const last = runs[runs.length - 1];
    if (last !== undefined && last.script === s) last.text += ch;
    else runs.push({ text: pending + ch, script: s });
    pending = "";
  }
  if (runs.length === 0 && pending !== "") runs.push({ text: pending, script: "latin" });
  return runs;
}

function fontName(script: Script, bold: boolean): string {
  if (script === "latin") return bold ? "Helvetica-Bold" : "Helvetica";
  return bold ? `Noto-${script}-Bold` : `Noto-${script}`;
}

/** Registers the Noto fonts on a document. A missing font file throws, so it is never a silent box or blank. */
function registerScriptFonts(doc: PDFKit.PDFDocument): void {
  for (const script of ["devanagari", "gujarati"] as const) {
    for (const weight of ["regular", "bold"] as const) {
      const file = path.join(FONT_DIR, SCRIPT_FONTS[script][weight]);
      if (!existsSync(file)) throw new Error(`PDF font missing: ${file}`);
      doc.registerFont(fontName(script, weight === "bold"), file);
    }
  }
}

/** "1234567.5" style paise text -> "Rs 12,34,567.50" (Indian grouping), by string work only. */
export function formatRs(amount: string): string {
  const negative = amount.startsWith("-");
  const [whole = "0", fraction = "00"] = amount.replace("-", "").split(".");
  const head = whole.length > 3 ? whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",") + "," + whole.slice(-3) : whole;
  return `${negative ? "-" : ""}Rs ${head}.${fraction}`;
}

/** The trial balance export now carries its own Total row (S21-2); this only adds one to a table that lacks it, never a second. */
function withTrialBalanceTotals(table: ExportTable): ExportTable {
  const last = table.rows[table.rows.length - 1];
  const hasTotal = last !== undefined && TOTAL_WORD.test((last[0] ?? "").trim());
  if (hasTotal) return table;
  const sum = (col: number): string => {
    let paise = 0;
    for (const row of table.rows) {
      const cell = row[col] ?? "";
      if (MONEY.test(cell)) paise += Math.round(Number(cell) * 100);
    }
    const negative = paise < 0;
    const abs = Math.abs(paise);
    return `${negative ? "-" : ""}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
  };
  const total = table.columns.map((name, i) => (i === 0 ? "Total" : name === "Debit" || name === "Credit" ? sum(i) : ""));
  return { ...table, rows: [...table.rows, total] };
}

export function renderReportPdf(input: PdfReportInput): Promise<Buffer> {
  const table = input.dataset === "trial-balance" ? withTrialBalanceTotals(input.table) : input.table;
  const columnCount = table.columns.length;
  const landscape = columnCount > 7;
  const doc = new PDFDocument({
    size: "A4",
    layout: landscape ? "landscape" : "portrait",
    margin: 36,
    bufferPages: true,
    compress: input.compress !== false,
    info: { Title: pdfSafe(`${input.title} - ${input.companyName}`) },
  });
  const chunks: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  const fontSize = columnCount > 10 ? 6.5 : columnCount > 7 ? 7.5 : 9;
  const left = doc.page.margins.left;
  const usable = doc.page.width - left - doc.page.margins.right;
  const bottom = doc.page.height - doc.page.margins.bottom - 14; // room for the footer line
  const gap = 4;

  // Cells as printed.
  const numeric = table.columns.map((_, c) => {
    if (!table.nonTextColumns.includes(c)) return false;
    const cells = table.rows.map((row) => row[c] ?? "").filter((cell) => cell !== "");
    return cells.length > 0 && cells.every((cell) => NUMBERISH.test(cell));
  });
  const shown = (cell: string, c: number): string => (numeric[c] === true && MONEY.test(cell) ? formatRs(cell) : pdfSafe(cell));
  const head = table.columns.map((name) => pdfSafe(name));
  const body = table.rows.map((row) => table.columns.map((_, c) => shown(row[c] ?? "", c)));

  // Column widths: proportional to the longest text (capped), then scaled to the page.
  registerScriptFonts(doc);
  /** Width of a string as printed: each run measured in its own font. */
  const widthOf = (text: string, bold: boolean): number => {
    let w = 0;
    for (const run of splitScriptRuns(text)) w += doc.font(fontName(run.script, bold)).fontSize(fontSize).widthOfString(run.text);
    return w;
  };
  const want = table.columns.map((_, c) => {
    let w = widthOf(head[c] ?? "", true) + gap * 2;
    for (const row of body) w = Math.max(w, Math.min(widthOf(row[c] ?? "", false), 170) + gap * 2);
    return w;
  });
  const wantTotal = want.reduce((a, b) => a + b, 0);
  const widths = want.map((w) => (w * usable) / wantTotal);

  const rowHeight = (cells: readonly string[], bold: boolean): number => {
    let h = 0;
    cells.forEach((cell, c) => {
      // A cell is measured whole in its tallest script's font (Indic lines are taller than Latin ones).
      const script = splitScriptRuns(cell).find((r) => r.script !== "latin")?.script ?? "latin";
      doc.font(fontName(script, bold)).fontSize(fontSize);
      h = Math.max(h, doc.heightOfString(cell, { width: (widths[c] ?? 40) - gap * 2 }));
    });
    return h + 4;
  };
  const drawRow = (cells: readonly string[], y: number, bold: boolean): void => {
    let x = left;
    cells.forEach((cell, c) => {
      const w = widths[c] ?? 40;
      const options = { width: w - gap * 2, align: numeric[c] === true ? ("right" as const) : ("left" as const) };
      const runs = splitScriptRuns(cell);
      if (runs.length <= 1) {
        doc.font(fontName(runs[0]?.script ?? "latin", bold)).fontSize(fontSize).text(cell, x + gap, y + 2, options);
      } else {
        runs.forEach((run, i) => {
          doc.font(fontName(run.script, bold)).fontSize(fontSize);
          if (i === 0) doc.text(run.text, x + gap, y + 2, { ...options, continued: true });
          else doc.text(run.text, { ...options, continued: i < runs.length - 1 });
        });
      }
      x += w;
    });
  };
  const drawHeader = (): void => {
    const y = doc.y;
    const h = rowHeight(head, true);
    doc.rect(left, y, usable, h).fill("#eeeeee");
    doc.fillColor("#000000");
    drawRow(head, y, true);
    doc.moveTo(left, y + h).lineTo(left + usable, y + h).lineWidth(0.5).stroke("#000000");
    doc.y = y + h + 2;
  };

  // Title block.
  doc.font("Helvetica-Bold").fontSize(16).text(pdfSafe(input.title), left, doc.page.margins.top);
  doc.font("Helvetica").fontSize(11).text(pdfSafe(input.companyName));
  doc.fontSize(9).text(pdfSafe(input.periodLabel));
  doc.moveDown(0.8);
  drawHeader();

  body.forEach((cells, index) => {
    const raw = table.rows[index] ?? [];
    const bold = raw.some((cell) => TOTAL_WORD.test(cell.trim()) || /^total\b/i.test(cell.trim()));
    const h = rowHeight(cells, bold);
    if (doc.y + h > bottom) {
      doc.addPage();
      doc.y = doc.page.margins.top;
      drawHeader();
    }
    const y = doc.y;
    if (bold) doc.moveTo(left, y).lineTo(left + usable, y).lineWidth(0.3).stroke("#888888");
    drawRow(cells, y, bold);
    doc.y = y + h;
  });
  if (body.length === 0) doc.font("Helvetica").fontSize(9).text("No rows for this report.", left, doc.y + 4);

  // Footer: "Page x of y" on every page. The bottom margin is lowered so writing there adds no page.
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i += 1) {
    doc.switchToPage(range.start + i);
    const savedBottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    doc.font("Helvetica").fontSize(8).fillColor("#555555").text(`Page ${i + 1} of ${range.count}`, left, doc.page.height - 30, {
      width: usable, align: "center", lineBreak: false,
    });
    if (input.auditFingerprint !== undefined) {
      doc.font("Helvetica").fontSize(7).fillColor("#555555").text(pdfSafe(input.auditFingerprint), left, doc.page.height - 19, {
        width: usable, align: "center", lineBreak: false,
      });
    }
    doc.page.margins.bottom = savedBottom;
  }
  doc.end();
  return done;
}

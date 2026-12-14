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
import { z } from "zod";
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
  "trial-balance-columns": "Trial Balance",
  // Magazine subscriptions: 18 columns, landscape automatically. Filtered to one customer it is the customer's statement.
  "subscription-reconciliation": "Subscription Reconciliation",
} as const;
export type PdfReportDataset = keyof typeof PDF_REPORT_TITLES;

export const PDF_NOT_AVAILABLE_MESSAGE = "PDF is available for reports only. Download this list as .xlsx or .csv.";

export function isPdfReport(dataset: string): dataset is PdfReportDataset {
  return Object.prototype.hasOwnProperty.call(PDF_REPORT_TITLES, dataset);
}

const align = z.enum(["left", "center", "right"]);
/**
 * 9.8b+: the report's display choices as the browser's Customize panel keeps them (see web .../customize/format.ts).
 * Every key is optional; a key that is missing leaves the PDF exactly as it is without `display`.
 */
export const pdfDisplaySchema = z.object({
  divideBy1000: z.boolean(),
  showRupeeSign: z.boolean(),
  negativeStyle: z.enum(["minus", "brackets", "trailing"]),
  decimals: z.enum(["two", "whole"]),
  emptyCells: z.enum(["dash", "blank"]),
  sectionTitles: z.record(z.string(), z.string().max(80, "A section title is at most 80 characters.")).refine((o) => Object.keys(o).length <= 20, "At most 20 section titles."),
  headerCompany: z.boolean(),
  headerTitle: z.boolean(),
  headerPeriod: z.boolean(),
  headerOrder: z.enum(["company-first", "title-first"]),
  headerAlign: align,
  footerDate: z.boolean(),
  footerTime: z.boolean(),
  footerBasis: z.boolean(),
  footerAlign: align,
}).partial().strict();
export type PdfDisplay = z.infer<typeof pdfDisplaySchema>;

/** Printed-on details for the footer line (date and time in IST, the basis the report was read on). */
export interface PdfFooterInfo {
  readonly date: string;
  readonly time: string;
  readonly basis?: string;
}

/** The sections a statement table names, as the Customize panel's section ids. */
const SECTION_IDS: Readonly<Record<string, string>> = {
  "income": "income", "cost of sales": "cost-of-sales", "other expenses": "other-expenses",
  "assets": "assets", "liabilities": "liabilities", "equity": "equity",
};
const SECTION_DATASETS = new Set(["profit-and-loss", "balance-sheet", "profit-and-loss-columns", "balance-sheet-columns"]);

/** Renames the statement's section labels (and their "Total ..." lines) to what the person typed. Text only. */
function withSectionTitles(table: ExportTable, titles: Readonly<Record<string, string>>): ExportTable {
  if (table.columns[0] !== "Section" || table.columns[1] !== "Account") return table;
  const typed = (title: string): string | undefined => {
    const id = SECTION_IDS[title.toLowerCase()];
    const v = id === undefined ? undefined : titles[id]?.trim();
    return v === undefined || v === "" ? undefined : v;
  };
  const rows = table.rows.map((row) => {
    const section = row[0] ?? "";
    const own = typed(section);
    if (own !== undefined) return [own, ...row.slice(1)];
    const account = row[1] ?? "";
    if (section === "Total" && account.startsWith("Total ")) {
      const renamed = typed(account.slice(6).replace(/^./, (c) => c.toUpperCase()));
      if (renamed !== undefined) return [section, `Total ${renamed.toLowerCase()}`, ...row.slice(2)];
    }
    return row;
  });
  return { ...table, rows };
}

const groupIndian = (whole: string): string =>
  whole.length > 3 ? whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",") + "," + whole.slice(-3) : whole;

/** One money cell ("-1234.50") as the Customize panel would show it. Rounding changes the text only. */
export function formatDisplayMoney(cell: string, d: PdfDisplay): string {
  const negativeCell = cell.startsWith("-");
  const [whole = "0", fraction = "00"] = cell.replace("-", "").split(".");
  const abs = Number(whole) * 100 + Number(fraction);
  const unit = d.divideBy1000 === true ? 100000 : 100; // paise per displayed unit
  let digits: string;
  let nonZero: boolean;
  if (d.decimals === "whole") {
    const rounded = Math.round(abs / unit);
    nonZero = rounded !== 0;
    digits = groupIndian(String(rounded));
  } else {
    const hundredths = Math.round(abs / (unit / 100));
    nonZero = hundredths !== 0;
    const text = String(hundredths).padStart(3, "0");
    digits = `${groupIndian(text.slice(0, -2))}.${text.slice(-2)}`;
  }
  const negative = negativeCell && nonZero;
  const sign = d.showRupeeSign === false ? "" : "Rs ";
  if (!negative) return `${sign}${digits}`;
  if (d.negativeStyle === undefined) return `-${sign}${digits}`; // as the PDF has always printed it
  if (d.negativeStyle === "minus") return `${sign}-${digits}`;
  if (d.negativeStyle === "trailing") return `${sign}${digits}-`;
  return `${sign}(${digits})`;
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
  /** 9.8b+: the person's display choices; absent = the PDF as it has always been. */
  readonly display?: PdfDisplay;
  /** Used with display.footerDate / footerTime / footerBasis. */
  readonly footerInfo?: PdfFooterInfo;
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
  const display = input.display ?? {};
  let table = input.dataset === "trial-balance" ? withTrialBalanceTotals(input.table) : input.table;
  if (display.sectionTitles !== undefined && input.dataset !== undefined && SECTION_DATASETS.has(input.dataset)) {
    table = withSectionTitles(table, display.sectionTitles);
  }
  const numbersChosen = display.divideBy1000 !== undefined || display.showRupeeSign !== undefined
    || display.negativeStyle !== undefined || display.decimals !== undefined;
  const rounded = display.divideBy1000 === true || display.decimals === "whole";
  const noteLines: string[] = [];
  const infoParts: string[] = [];
  const when = [display.footerDate === true ? input.footerInfo?.date : undefined, display.footerTime === true ? input.footerInfo?.time : undefined]
    .filter((v): v is string => v !== undefined && v !== "");
  if (when.length > 0) infoParts.push(`Printed ${when.join(" ")}`);
  if (display.footerBasis === true && input.footerInfo?.basis !== undefined) infoParts.push(`Basis: ${input.footerInfo.basis}`);
  if (infoParts.length > 0) noteLines.push(infoParts.join(" | "));
  if (display.divideBy1000 === true) noteLines.push("Figures in thousands");
  if (rounded) noteLines.push("Figures rounded");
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
  const noteHeight = 9;
  const bottom = doc.page.height - doc.page.margins.bottom - 14 - noteLines.length * noteHeight; // room for the footer lines
  const gap = 4;

  // Cells as printed.
  const numeric = table.columns.map((_, c) => {
    if (!table.nonTextColumns.includes(c)) return false;
    const cells = table.rows.map((row) => row[c] ?? "").filter((cell) => cell !== "");
    return cells.length > 0 && cells.every((cell) => NUMBERISH.test(cell));
  });
  const shown = (cell: string, c: number): string => {
    if (numeric[c] !== true) return pdfSafe(cell);
    if (MONEY.test(cell)) return numbersChosen ? formatDisplayMoney(cell, display) : formatRs(cell);
    return cell === "" && display.emptyCells === "dash" ? "-" : pdfSafe(cell);
  };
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
  const titleLine = { show: display.headerTitle !== false, text: input.title, font: "Helvetica-Bold", size: 16 };
  const companyLine = { show: display.headerCompany !== false, text: input.companyName, font: "Helvetica", size: 11 };
  const periodLine = { show: display.headerPeriod !== false, text: input.periodLabel, font: "Helvetica", size: 9 };
  const headerLines = (display.headerOrder === "company-first" ? [companyLine, titleLine, periodLine] : [titleLine, companyLine, periodLine]).filter((l) => l.show);
  doc.y = doc.page.margins.top;
  headerLines.forEach((line, i) => {
    const options = { width: usable, align: display.headerAlign ?? "left" };
    const t = doc.font(line.font).fontSize(line.size);
    if (i === 0) t.text(pdfSafe(line.text), left, doc.page.margins.top, options);
    else t.text(pdfSafe(line.text), options);
  });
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
    noteLines.forEach((line, n) => {
      doc.font("Helvetica").fontSize(7).fillColor("#555555").text(pdfSafe(line), left, bottom + 2 + n * noteHeight, {
        width: usable, align: display.footerAlign ?? "center", lineBreak: false,
      });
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

/**
 * PDF export for the nine reports (Q16-b). It only RENDERS the table a report export already built
 * (`buildExport`), so a figure in the PDF is the figure in the CSV and on the screen.
 *
 * Plain on purpose: A4, built-in Helvetica only. That font has no rupee sign, so every amount and heading
 * says "Rs" and the rupee character is replaced wherever it appears (Q16-c). A heading row repeats at the
 * top of every page, totals rows are bold, and every page carries "Page x of y".
 */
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
}

const MONEY = /^-?\d+\.\d{2}$/;
const NUMBERISH = /^-?\d+(\.\d+)?$/;
const TOTAL_WORD = /^(sub)?total$/i;

/** Latin-1 only: the rupee sign becomes "Rs"; other characters outside Helvetica's range become "?". */
export function pdfSafe(text: string): string {
  return text.replace(/₹\s*/g, "Rs ").replace(/[^\t\n\r\x20-\x7e\xa0-\xff]/g, "?");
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
  doc.font("Helvetica").fontSize(fontSize);
  const want = table.columns.map((_, c) => {
    let w = doc.widthOfString(head[c] ?? "") + gap * 2;
    for (const row of body) w = Math.max(w, Math.min(doc.widthOfString(row[c] ?? ""), 170) + gap * 2);
    return w;
  });
  const wantTotal = want.reduce((a, b) => a + b, 0);
  const widths = want.map((w) => (w * usable) / wantTotal);

  const rowHeight = (cells: readonly string[], bold: boolean): number => {
    doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(fontSize);
    let h = 0;
    cells.forEach((cell, c) => {
      h = Math.max(h, doc.heightOfString(cell, { width: (widths[c] ?? 40) - gap * 2 }));
    });
    return h + 4;
  };
  const drawRow = (cells: readonly string[], y: number, bold: boolean): void => {
    doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(fontSize);
    let x = left;
    cells.forEach((cell, c) => {
      const w = widths[c] ?? 40;
      doc.text(cell, x + gap, y + 2, { width: w - gap * 2, align: numeric[c] === true ? "right" : "left" });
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
    doc.page.margins.bottom = savedBottom;
  }
  doc.end();
  return done;
}

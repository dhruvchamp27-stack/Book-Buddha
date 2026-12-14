/**
 * HTTP for exports (R10-B): `GET /exports/:dataset?format=csv|json|xlsx|pdf&companyId=&businessId=` plus, for the report
 * datasets, the filters of the matching /reports route (projectId, customerId, itemId, fromDate, toDate, asAtDate, basis).
 *
 * Read-only. Kept out of `server.ts` like the backup and attachment routes; wiring is one line in
 * `buildApi`: `registerExportRoutes(app, { repository })`. Bad input (unknown dataset, unknown
 * format, an empty id) is a `RepositoryValidationError`, which the server's error handler maps to 400.
 */
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { auditFooterLine } from "../database/audit-log.js";
import { RepositoryValidationError, type AccountingRepository } from "../database/repository.js";
import { XLSX_CONTENT_TYPE, encodeXlsx } from "../import-export/codec.js";
import { EXPORT_DATASETS, buildExport, isExportDataset, toCsv, toJsonExport } from "../import-export/exports.js";
import { PDF_NOT_AVAILABLE_MESSAGE, PDF_REPORT_TITLES, isPdfReport, pdfDisplaySchema, renderReportPdf, unprintableCharacters, type PdfDisplay } from "../import-export/pdf-report.js";

export interface ExportRoutesContext {
  readonly repository: AccountingRepository;
}

const query = z.object({
  format: z.enum(["csv", "json", "xlsx", "pdf"]).default("csv"),
  companyId: z.string().trim().min(1).optional(),
  businessId: z.string().trim().min(1).optional(),
  // Report filters: the same names the /reports routes take. Each report refuses the ones it does not take.
  projectId: z.string().trim().min(1).optional(),
  customerId: z.string().trim().min(1).optional(),
  supplierId: z.string().trim().min(1).optional(),
  account: z.string().trim().min(1).optional(),
  itemId: z.string().trim().min(1).optional(),
  fromDate: z.string().trim().min(1).optional(),
  toDate: z.string().trim().min(1).optional(),
  asAtDate: z.string().trim().min(1).optional(),
  basis: z.enum(["CASH", "ACCRUAL"]).optional(),
  // 9.8b: only the profit-and-loss-columns / balance-sheet-columns datasets take these; every other one refuses them.
  columnsBy: z.string().trim().min(1).optional(),
  compare: z.string().trim().min(1).optional(),
  percent: z.string().trim().min(1).optional(),
  accountType: z.string().trim().min(1).optional(),
  // subscription-reconciliation only: OPEN, SETTLED or ALL (any other dataset refuses it).
  status: z.enum(["OPEN", "SETTLED", "ALL"]).optional(),
  // 9.8b+: PDF only. A JSON string of the report's display choices (see pdfDisplaySchema).
  display: z.string().optional(),
});

function parseDisplay(raw: string): PdfDisplay {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new RepositoryValidationError("display: this is not valid JSON.");
  }
  const parsed = pdfDisplaySchema.safeParse(json);
  if (!parsed.success) {
    throw new RepositoryValidationError(`display: ${parsed.error.issues.map((i) => `${i.path.join(".") || "value"}: ${i.message}`).join("; ")}`);
  }
  return parsed.data;
}

const KOLKATA = { timeZone: "Asia/Kolkata" } as const;
/** "12 Dec 2026" and "15:04" in IST, for the PDF footer line. */
function printedOn(now: Date): { date: string; time: string } {
  const date = new Intl.DateTimeFormat("en-GB", { ...KOLKATA, day: "2-digit", month: "short", year: "numeric" }).format(now);
  const time = new Intl.DateTimeFormat("en-GB", { ...KOLKATA, hour: "2-digit", minute: "2-digit", hour12: false }).format(now);
  return { date, time };
}

/** A page holds about this many columns legibly (landscape A4). More: the .xlsx or .csv is the right file. */
const PDF_MAX_COLUMNS = 12;
function assertPdfFits(dataset: string, columns: readonly string[]): void {
  // Only the display-column statements can grow without limit; the older reports have fixed, already-legible widths.
  if (dataset.endsWith("-columns") && columns.length > PDF_MAX_COLUMNS) {
    throw new RepositoryValidationError(
      `This ${dataset} report has ${columns.length} columns, too many to read on one page. Use fewer columns (quarters or years instead of months, or no % columns), or download it as .xlsx or .csv.`,
    );
  }
}

/** The company a report PDF is printed for: the one asked for, else the business's, else the only one. */
function pdfCompanyName(repository: AccountingRepository, scope: Record<string, unknown>): string {
  const businesses = repository.listBusinesses();
  const companyId = scope["companyId"] as string | undefined
    ?? businesses.find((b) => b.id === scope["businessId"])?.companyId;
  const companies = repository.listCompanies();
  const company = companyId === undefined ? (companies.length === 1 ? companies[0] : undefined) : companies.find((c) => c.id === companyId);
  return company?.name ?? "";
}

const PDF_CHECK_MAX_SAMPLES = 10;

export function registerExportRoutes(app: FastifyInstance, context: ExportRoutesContext): void {
  // BF-7: asked BEFORE the PDF download. Same filters as the PDF, so it sees exactly the table that would print.
  app.get<{ Params: { dataset: string } }>("/exports/:dataset/pdf-check", async (request) => {
    const { dataset } = request.params;
    if (!isExportDataset(dataset)) {
      throw new RepositoryValidationError(`Unknown export "${dataset}". Choose one of: ${EXPORT_DATASETS.join(", ")}.`);
    }
    const parsed = query.safeParse(request.query);
    if (!parsed.success) {
      throw new RepositoryValidationError(parsed.error.issues.map((i) => `${i.path.join(".") || "query"}: ${i.message}`).join("; "));
    }
    if (!isPdfReport(dataset)) throw new RepositoryValidationError(PDF_NOT_AVAILABLE_MESSAGE);
    const { format: _format, display: _display, ...filters } = parsed.data;
    const scope = Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== undefined));
    const exported = buildExport(context.repository, dataset, scope);
    assertPdfFits(dataset, exported.columns);
    const samples: Array<{ column: string; row: number; text: string; characters: string[] }> = [];
    let count = 0;
    const seen = new Set<string>(); // a name repeated on every row of a statement is one problem, reported once, at its first row
    const check = (column: string, row: number, text: string): void => {
      const characters = unprintableCharacters(text);
      if (characters.length === 0 || seen.has(`${column}|${text}`)) return;
      seen.add(`${column}|${text}`);
      count += 1;
      if (samples.length < PDF_CHECK_MAX_SAMPLES) samples.push({ column, row, text, characters });
    };
    check("Title", 0, PDF_REPORT_TITLES[dataset]);
    check("Company name", 0, pdfCompanyName(context.repository, scope));
    exported.rows.forEach((cells, r) => cells.forEach((cell, c) => check(exported.columns[c] ?? `Column ${c + 1}`, r + 1, cell)));
    return { ok: count === 0, count, samples };
  });

  app.get<{ Params: { dataset: string } }>("/exports/:dataset", async (request, reply) => {
    const { dataset } = request.params;
    if (!isExportDataset(dataset)) {
      throw new RepositoryValidationError(`Unknown export "${dataset}". Choose one of: ${EXPORT_DATASETS.join(", ")}.`);
    }
    const parsed = query.safeParse(request.query);
    if (!parsed.success) {
      throw new RepositoryValidationError(parsed.error.issues.map((i) => `${i.path.join(".") || "query"}: ${i.message}`).join("; "));
    }
    const { format, display: displayText, ...filters } = parsed.data;
    if (displayText !== undefined && format !== "pdf") throw new RepositoryValidationError("Display options apply to PDF only.");
    const display = displayText === undefined ? undefined : parseDisplay(displayText);
    if (format === "pdf" && !isPdfReport(dataset)) throw new RepositoryValidationError(PDF_NOT_AVAILABLE_MESSAGE);
    const scope = Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== undefined));
    const exported = buildExport(context.repository, dataset, scope);
    const now = new Date();
    const day = context.repository.today(); // file-name date: IST today from the one clock
    if (format === "json") {
      return reply
        .header("Content-Disposition", `attachment; filename="${dataset}-${day}.json"`)
        .type("application/json; charset=utf-8")
        .send(toJsonExport(dataset, exported, now.toISOString()));
    }
    if (format === "xlsx") {
      return reply
        .header("Content-Disposition", `attachment; filename="${dataset}-${day}.xlsx"`)
        .type(XLSX_CONTENT_TYPE)
        .send(Buffer.from(encodeXlsx(exported, dataset)));
    }
    if (format === "pdf" && isPdfReport(dataset)) {
      assertPdfFits(dataset, exported.columns);
      const { fromDate, toDate, asAtDate } = filters;
      const periodLabel = fromDate !== undefined || toDate !== undefined
        ? `Period: ${fromDate ?? "start"} to ${toDate ?? day}`
        : `As at ${asAtDate ?? exported.rows[0]?.[exported.columns.indexOf("As at")] ?? day}`;
      const basisText = filters.basis ?? (exported.rows.find((r) => r[0] === "Basis")?.[1]);
      const basisLabel = basisText === undefined || basisText === "" ? undefined : basisText.charAt(0).toUpperCase() + basisText.slice(1).toLowerCase();
      const auditLine = auditFooterLine(context.repository.db);
      const pdf = await renderReportPdf({
        title: PDF_REPORT_TITLES[dataset], companyName: pdfCompanyName(context.repository, scope), periodLabel, table: exported, dataset,
        ...(display === undefined ? {} : { display, footerInfo: { ...printedOn(now), ...(basisLabel === undefined ? {} : { basis: basisLabel }) } }),
        // BF-11: the latest audit fingerprint (or the broken-chain warning) on every page.
        ...(auditLine === undefined ? {} : { auditFingerprint: auditLine }),
      });
      return reply
        .header("Content-Disposition", `attachment; filename="${dataset}-${day}.pdf"`)
        .type("application/pdf")
        .send(pdf);
    }
    return reply
      .header("Content-Disposition", `attachment; filename="${dataset}-${day}.csv"`)
      .type("text/csv; charset=utf-8")
      .send(toCsv(exported));
  });
}

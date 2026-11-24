import Fastify, { type FastifyInstance } from "fastify";
import * as XLSX from "xlsx";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { registerExportRoutes } from "../api/export-routes.js";
import { AccountingRepository, RepositoryValidationError } from "../database/repository.js";
import { todayAt } from "../database/test-clock.js";
import { CodecError, encodeXlsx, parseTabular } from "./codec.js";
import { buildExport, toCsv } from "./exports.js";

const writeBook = (wb: XLSX.WorkBook): Uint8Array => new Uint8Array(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer);

function bookWith(cells: Record<string, XLSX.CellObject>, ref: string): Uint8Array {
  const sheet: XLSX.WorkSheet = { ...cells, "!ref": ref };
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, sheet, "S");
  return writeBook(wb);
}

describe("FIX-5 item 1: xlsx numbers are read exactly, not as displayed", () => {
  const head = { A1: { t: "s", v: "Name" }, B1: { t: "s", v: "Amount" } } as Record<string, XLSX.CellObject>;

  it("a 1234.56 cell formatted #,##0 imports as 1234.56, not 1,235", () => {
    const bytes = bookWith({ ...head, A2: { t: "s", v: "A" }, B2: { t: "n", v: 1234.56, z: "#,##0" } }, "A1:B2");
    expect(parseTabular({ fileName: "a.xlsx", bytes }).rows[0]?.cells).toEqual(["A", "1234.56"]);
  });

  it("a 12-digit reference number comes through as plain digits, no exponent", () => {
    const bytes = bookWith({ ...head, A2: { t: "s", v: "A" }, B2: { t: "n", v: 123456789012, z: "General" } }, "A1:B2");
    expect(parseTabular({ fileName: "a.xlsx", bytes }).rows[0]?.cells).toEqual(["A", "123456789012"]);
  });

  it("keeps trailing zeros the sheet shows (1234.50 stays 1234.50)", () => {
    const bytes = bookWith({ ...head, A2: { t: "s", v: "A" }, B2: { t: "n", v: 1234.5, z: "0.00" } }, "A1:B2");
    expect(parseTabular({ fileName: "a.xlsx", bytes }).rows[0]?.cells).toEqual(["A", "1234.50"]);
  });

  it("floating-point noise from a formula is dropped: 0.1+0.2 imports as 0.3", () => {
    const bytes = bookWith({ ...head, A2: { t: "s", v: "A" }, B2: { t: "n", v: 0.1 + 0.2, z: "General" } }, "A1:B2");
    expect(parseTabular({ fileName: "a.xlsx", bytes }).rows[0]?.cells).toEqual(["A", "0.3"]);
  });

  it("floating-point noise from a formula is dropped: 1180.0000000000002 imports as 1180", () => {
    const bytes = bookWith({ ...head, A2: { t: "s", v: "A" }, B2: { t: "n", v: 1180.0000000000002, z: "General" } }, "A1:B2");
    expect(parseTabular({ fileName: "a.xlsx", bytes }).rows[0]?.cells).toEqual(["A", "1180"]);
  });

  it("refuses an integer with more than 15 digits (the digits are already lost)", () => {
    const bytes = bookWith({ ...head, A2: { t: "s", v: "A" }, B2: { t: "n", v: 1234567890123456, z: "0" } }, "A1:B2");
    expect(() => parseTabular({ fileName: "a.xlsx", bytes })).toThrow(
      "A number in this file is too long to read exactly. Format that column as Text in Excel and save again.",
    );
  });

  it("refuses a formula cell that has no saved value", () => {
    const bytes = bookWith({ ...head, A2: { t: "s", v: "A" }, B2: { t: "n", f: "1+1" } as XLSX.CellObject }, "A1:B2");
    let error: unknown;
    try { parseTabular({ fileName: "a.xlsx", bytes }); } catch (e) { error = e; }
    expect(error).toBeInstanceOf(CodecError);
    expect((error as Error).message).toBe("Recalculate and save the file in Excel before importing.");
  });
});

describe("FIX-5 item 4: xlsx reports its own format", () => {
  it("an xlsx reads as XLSX, a CSV as CSV", () => {
    const x = parseTabular({ fileName: "a.xlsx", bytes: encodeXlsx({ columns: ["A"], rows: [["1"]], nonTextColumns: [] }, "s") });
    expect(x.format).toBe("XLSX");
    expect(parseTabular({ fileName: "a.csv", bytes: new TextEncoder().encode("A\r\n1\r\n") }).format).toBe("CSV");
  });
});

describe("FIX-5 items 2 and 3: report exports", () => {
  let repository: AccountingRepository;
  let app: FastifyInstance;
  let companyA: string;
  let companyB: string;
  let businessA: string;
  let businessB: string;

  beforeEach(async () => {
    repository = new AccountingRepository(":memory:", todayAt("2026-06-30"));
    app = Fastify();
    app.setErrorHandler((error, _request, reply) => {
      if (error instanceof RepositoryValidationError) return reply.code(400).send({ error: error.message });
      return reply.code(500).send({ error: "Internal server error." });
    });
    registerExportRoutes(app, { repository });
    await app.ready();
    companyA = repository.createCompany({ name: "Alpha Books", accountingBasis: "ACCRUAL" });
    businessA = repository.createBusiness({ companyId: companyA, name: "BizA" });
    const customerId = repository.createCustomer({ companyId: companyA, name: "Greenfield", numberingCategory: "SCH" });
    const itemId = repository.createItem({ companyId: companyA, name: "Atlas", unit: "each", sellingPricePaise: 123450 });
    repository.saveDraft({
      id: "inv1", number: "INV-1", businessId: businessA, customerId, invoiceDate: "2026-06-15", status: "DRAFT", paymentAccount: "RECEIVABLES",
      lines: [{ itemId, description: "Atlas", quantity: 2, unitPricePaise: 123450 }],
    });
    repository.finalizeInvoice("inv1");
    companyB = repository.createCompany({ name: "Beta Books", accountingBasis: "ACCRUAL" });
    businessB = repository.createBusiness({ companyId: companyB, name: "BizB" });
  });
  afterEach(async () => {
    await app.close();
    repository.close();
  });

  const get = (url: string) => app.inject({ method: "GET", url });
  const pickOne = "Pick one business: this report is read for one business or for all of them.";

  it("refuses companyId without businessId on a report when there is more than one company", async () => {
    for (const format of ["csv", "pdf"]) {
      const res = await get(`/exports/trial-balance?format=${format}&companyId=${companyA}`);
      expect(res.statusCode, format).toBe(400);
      expect(res.json<{ error: string }>().error).toBe(pickOne);
    }
  });

  it("refuses a businessId that belongs to another company than the companyId given", async () => {
    const res = await get(`/exports/trial-balance?companyId=${companyB}&businessId=${businessA}`);
    expect(res.statusCode).toBe(400);
  });

  it("accepts a businessId with its own companyId, and a list dataset with companyId", async () => {
    expect((await get(`/exports/trial-balance?format=pdf&companyId=${companyA}&businessId=${businessA}`)).statusCode).toBe(200);
    expect((await get(`/exports/customers?companyId=${companyA}`)).statusCode).toBe(200);
    expect(businessB).toBeTruthy();
  });

  it("behaves as before with one company", async () => {
    const one = new AccountingRepository(":memory:", todayAt("2026-06-30"));
    const co = one.createCompany({ name: "Solo", accountingBasis: "ACCRUAL" });
    one.createBusiness({ companyId: co, name: "B" });
    expect(() => buildExport(one, "trial-balance", { companyId: co })).not.toThrow();
    one.close();
  });

  it("the trial balance has a Total row in the export itself, debit equal to credit, in CSV and xlsx too", () => {
    const table = buildExport(repository, "trial-balance", { businessId: businessA });
    const last = table.rows[table.rows.length - 1]!;
    expect(last[0]).toBe("Total");
    expect(table.rows.filter((r) => r[0] === "Total")).toHaveLength(1);
    const body = table.rows.slice(0, -1);
    const sum = (col: number): number => body.reduce((s, r) => s + Math.round(Number(r[col] || "0") * 100), 0);
    expect(sum(1)).toBeGreaterThan(0);
    expect(Math.round(Number(last[1]) * 100)).toBe(sum(1));
    expect(Math.round(Number(last[2]) * 100)).toBe(sum(2));
    expect(last[1]).toBe(last[2]);
    expect(toCsv(table)).toContain(`Total,${last[1]},${last[2]}`);
    const parsed = parseTabular({ fileName: "t.xlsx", bytes: encodeXlsx(table, "trial-balance") });
    expect(parsed.rows[parsed.rows.length - 1]?.cells[0]).toBe("Total");
  });
});

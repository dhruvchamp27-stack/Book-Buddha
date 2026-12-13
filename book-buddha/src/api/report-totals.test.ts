import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { todayAt } from "../database/test-clock.js";
import { AccountingRepository } from "../database/repository.js";
import { marginBasisPoints } from "../database/reports-profitability.js";
import { buildApi } from "./server.js";

/**
 * Slice 9.0d: totals for the report screens, so the browser never adds money up. Every /totals route
 * is checked against the sum of the rows of the SAME query; one existing response shape per touched
 * route is pinned so nothing that already depended on it moves. Figures are paise.
 */

const BACKDATED = { confirmBackdatedMonth: true } as const;
let repository: AccountingRepository;
let app: FastifyInstance;
const ids = { companyId: "", businessId: "", supplierId: "", customerId: "", projectId: "" };

beforeAll(() => {
  repository = new AccountingRepository(":memory:", todayAt("2026-01-05"));
  const r = repository;
  ids.companyId = r.createCompany({ name: "Acme Books", accountingBasis: "ACCRUAL" });
  ids.businessId = r.createBusiness({ companyId: ids.companyId, name: "Biz" });
  ids.supplierId = r.createSupplier({ companyId: ids.companyId, name: "Paper Co" });
  ids.customerId = r.createCustomer({ companyId: ids.companyId, name: "Greenfield School" });
  ids.projectId = r.createProject({ companyId: ids.companyId, customerId: ids.customerId, name: "Book Fair", startsAt: "2025-12-01", endsAt: "2025-12-31" });
  const novel = r.createItem({ companyId: ids.companyId, name: "Novel", unit: "each", trackStock: true, reorderThreshold: 100 });
  const pen = r.createItem({ companyId: ids.companyId, name: "Pen", unit: "box", trackStock: true });
  const bill = r.createPurchaseBill({
    businessId: ids.businessId, supplierId: ids.supplierId, number: "BILL-1", billDate: "2025-12-01", paymentAccount: "PAYABLES",
    lines: [
      { itemId: novel, description: "Novel", quantity: 20, unitPricePaise: 10_000 },
      { itemId: pen, description: "Pen", quantity: 7, unitPricePaise: 3_333 },
    ],
  });
  r.finalizePurchaseBill(bill.id, BACKDATED);
  const sell = (id: string, number: string, date: string, projectId?: string): void => {
    r.saveDraft({
      id, number, businessId: ids.businessId, customerId: ids.customerId, invoiceDate: date, status: "DRAFT", paymentAccount: "RECEIVABLES",
      ...(projectId === undefined ? {} : { projectId }),
      lines: [{ itemId: novel, description: "Novel", quantity: 3, unitPricePaise: 15_001 }, { itemId: pen, description: "Pen", quantity: 2, unitPricePaise: 4_999 }],
    });
    r.finalizeInvoice(id, BACKDATED);
  };
  sell("inv1", "INV-1", "2025-12-10", ids.projectId);
  sell("inv2", "INV-2", "2025-12-15");
  app = buildApi(r, { __unsafeDisableAuthForTests: true });
});
afterAll(async () => {
  await app.close();
  repository.close();
});

const get = async <T>(url: string, status = 200): Promise<T> => {
  const res = await app.inject({ method: "GET", url });
  expect(res.statusCode, `${url}: ${res.body}`).toBe(status);
  return res.json<T>();
};
const sum = <T>(rows: readonly T[], pick: (row: T) => number): number => rows.reduce((t, r) => t + pick(r), 0);

describe("trial balance totals", () => {
  it("equal the sum of the rows, with and without filters, and balance", async () => {
    for (const q of ["", `?businessId=${ids.businessId}`, "?asAtDate=2025-12-12", `?projectId=${ids.projectId}`]) {
      const rows = await get<Array<{ account: string; debitPaise: number; creditPaise: number }>>(`/reports/trial-balance${q}`);
      const totals = await get<{ totalDebitPaise: number; totalCreditPaise: number; balanced: boolean }>(`/reports/trial-balance/totals${q}`);
      expect(totals.totalDebitPaise, q).toBe(sum(rows, (r) => r.debitPaise));
      expect(totals.totalCreditPaise, q).toBe(sum(rows, (r) => r.creditPaise));
      expect(totals.balanced, q).toBe(totals.totalDebitPaise === totals.totalCreditPaise);
      expect(totals.totalDebitPaise).toBeGreaterThan(0);
    }
    expect((await get<{ balanced: boolean }>("/reports/trial-balance/totals")).balanced).toBe(true);
  });
  it("takes the same strict query as the report", async () => {
    await get("/reports/trial-balance/totals?bogus=1", 400);
    await get("/reports/trial-balance?bogus=1", 400);
  });
  it("pins the existing array shape", async () => {
    const rows = await get<Array<Record<string, unknown>>>("/reports/trial-balance");
    expect(Array.isArray(rows)).toBe(true);
    expect(Object.keys(rows[0]!).sort()).toEqual(["account", "creditPaise", "debitPaise"]);
  });
});

describe("receivables and payables", () => {
  it("totals equal the sum of outstanding and count the rows; rows gain a party name and keep their old fields", async () => {
    const rec = await get<Array<{ outstandingPaise: number; customerId: string; customerName: string; invoiceNumber: string }>>("/reports/receivables");
    const recTotals = await get<{ totalPaise: number; count: number }>("/reports/receivables/totals");
    expect(rec.length).toBe(2);
    expect(recTotals).toEqual({ totalPaise: sum(rec, (r) => r.outstandingPaise), count: rec.length });
    expect(recTotals.totalPaise).toBeGreaterThan(0);
    expect(rec.every((r) => r.customerName === "Greenfield School")).toBe(true);
    expect(Object.keys(rec[0]!).sort()).toEqual(["ageDays", "creditedPaise", "customerId", "customerName", "invoiceDate", "invoiceId", "invoiceNumber", "kind", "outstandingPaise", "paidPaise", "totalPaise"]);
    const filtered = await get<Array<{ outstandingPaise: number }>>(`/reports/receivables?projectId=${ids.projectId}`);
    const fTotals = await get<{ totalPaise: number; count: number }>(`/reports/receivables/totals?projectId=${ids.projectId}`);
    expect(filtered.length).toBe(1);
    expect(fTotals).toEqual({ totalPaise: sum(filtered, (r) => r.outstandingPaise), count: 1 });
    await get("/reports/receivables/totals?bogus=1", 400);
  });
  it("payables likewise", async () => {
    const rows = await get<Array<{ outstandingPaise: number; supplierName: string; documentNumber: string }>>("/reports/payables");
    const totals = await get<{ totalPaise: number; count: number }>("/reports/payables/totals");
    expect(totals).toEqual({ totalPaise: sum(rows, (r) => r.outstandingPaise), count: rows.length });
    expect(rows.length).toBe(1);
    expect(rows[0]!.supplierName).toBe("Paper Co");
    expect(Object.keys(rows[0]!).sort()).toEqual(["ageDays", "documentDate", "documentId", "documentNumber", "documentType", "outstandingPaise", "paidPaise", "supplierId", "supplierName", "totalPaise"]);
    await get("/reports/payables/totals?projectId=x", 400);
  });
});

describe("stock, sales and transaction totals", () => {
  it("inventory valuation", async () => {
    const rows = await get<Array<{ quantity: number; valuePaise: number; itemName: string }>>("/reports/inventory-valuation");
    const t = await get<{ totalQuantity: number; totalValuePaise: number; count: number }>("/reports/inventory-valuation/totals");
    expect(t).toEqual({ totalQuantity: sum(rows, (r) => r.quantity), totalValuePaise: sum(rows, (r) => r.valuePaise), count: rows.length });
    expect(t.totalValuePaise).toBeGreaterThan(0);
    expect(Object.keys(rows[0]!).sort()).toEqual(["itemId", "itemName", "quantity", "unit", "valuePaise"]);
  });
  it("sales by item, with a filter", async () => {
    for (const q of ["", "?fromDate=2025-12-12", `?projectId=${ids.projectId}`]) {
      const rows = await get<Array<{ quantity: number; salesPaise: number; returnedQuantity: number; returnsPaise: number; netQuantity: number; netSalesPaise: number }>>(`/reports/sales-by-item${q}`);
      const t = await get<Record<string, number>>(`/reports/sales-by-item/totals${q}`);
      expect(t, q).toEqual({
        totalQuantity: sum(rows, (r) => r.quantity), totalSalesPaise: sum(rows, (r) => r.salesPaise),
        totalReturnedQuantity: sum(rows, (r) => r.returnedQuantity), totalReturnsPaise: sum(rows, (r) => r.returnsPaise),
        totalNetQuantity: sum(rows, (r) => r.netQuantity), totalNetSalesPaise: sum(rows, (r) => r.netSalesPaise), count: rows.length,
      });
      expect(rows.length).toBeGreaterThan(0);
    }
    const rows = await get<Array<Record<string, unknown>>>("/reports/sales-by-item");
    expect(Object.keys(rows[0]!).sort()).toEqual(["itemId", "itemName", "netQuantity", "netSalesPaise", "quantity", "returnedQuantity", "returnsPaise", "salesPaise", "unit"]);
  });
  it("project sales", async () => {
    const rows = await get<Array<{ invoiceCount: number; invoicedPaise: number; creditNotesPaise: number; netSalesPaise: number; creditNoteCount: number }>>("/reports/project-sales");
    const t = await get<Record<string, number>>("/reports/project-sales/totals");
    expect(t).toEqual({
      totalInvoiceCount: sum(rows, (r) => r.invoiceCount), totalInvoicedPaise: sum(rows, (r) => r.invoicedPaise),
      totalCreditNotesPaise: sum(rows, (r) => r.creditNotesPaise), totalNetSalesPaise: sum(rows, (r) => r.netSalesPaise),
      totalCreditNoteCount: sum(rows, (r) => r.creditNoteCount), count: rows.length,
    });
    expect(rows.length).toBe(1);
    expect(Object.keys(rows[0]!).sort()).toEqual(["creditNoteCount", "creditNotesPaise", "invoiceCount", "invoicedPaise", "netSalesPaise", "projectId", "projectName", "totalPaise"]);
  });
  it("transactions (day book)", async () => {
    for (const q of ["", "?fromDate=2025-12-12", `?businessId=${ids.businessId}`]) {
      const rows = await get<Array<{ totalPaise: number }>>(`/reports/transactions${q}`);
      const t = await get<{ totalPaise: number; count: number }>(`/reports/transactions/totals${q}`);
      expect(t, q).toEqual({ totalPaise: sum(rows, (r) => r.totalPaise), count: rows.length });
      expect(rows.length).toBeGreaterThan(0);
    }
    const rows = await get<Array<Record<string, unknown>>>("/reports/transactions");
    expect(Object.keys(rows[0]!).sort()).toEqual(["businessId", "businessName", "date", "description", "documentId", "documentNumber", "documentType", "entryId", "isReversal", "openId", "openType", "projectId", "projectName", "sourceId", "sourceType", "totalPaise"]);
  });
  it("stock movements", async () => {
    for (const q of ["", "?fromDate=2025-12-12", `?customerId=${ids.customerId}`]) {
      const rows = await get<Array<{ quantityIn: number; quantityOut: number; valuePaise: number }>>(`/reports/stock-movements${q}`);
      const t = await get<Record<string, number>>(`/reports/stock-movements/totals${q}`);
      expect(t, q).toEqual({ totalQuantityIn: sum(rows, (r) => r.quantityIn), totalQuantityOut: sum(rows, (r) => r.quantityOut), netValuePaise: sum(rows, (r) => r.valuePaise), count: rows.length });
      expect(rows.length).toBeGreaterThan(0);
    }
    const rows = await get<Array<Record<string, unknown>>>("/reports/stock-movements");
    expect(Object.keys(rows[0]!).sort()).toEqual(["date", "itemId", "itemName", "movementId", "movementType", "occurredAt", "projectId", "quantityIn", "quantityOnHand", "quantityOut", "sourceId", "unit", "unitCostPaise", "valuePaise"]);
  });
  it("low stock has no totals route (mixed units, no money) and keeps its shape", async () => {
    await get("/reports/low-stock/totals", 404);
    const rows = await get<Array<Record<string, unknown>>>("/reports/low-stock");
    expect(rows.length).toBeGreaterThan(0);
    expect(Object.keys(rows[0]!).sort()).toEqual(["itemId", "itemName", "quantity", "reorderThreshold", "unit"]);
  });
});

describe("item profitability margin", () => {
  it("rounds half-up in integers and is null for zero sales", () => {
    expect(marginBasisPoints(5583, 20000)).toBe(2792); // exactly 2791.5
    expect(marginBasisPoints(5582, 20000)).toBe(2791);
    expect(marginBasisPoints(5584, 20000)).toBe(2792);
    expect(marginBasisPoints(0, 0)).toBeNull();
    expect(marginBasisPoints(500, 0)).toBeNull();
    expect(marginBasisPoints(-5583, 20000)).toBe(-2791); // half-up: ties go toward +infinity
    expect(marginBasisPoints(20000, 20000)).toBe(10000);
  });
  it("is on every row and on the totals; the old fields are untouched", async () => {
    const report = await get<{
      rows: Array<{ netSalesPaise: number; cogsPaise: number; grossMarginPaise: number; marginBasisPoints: number | null }>;
      totals: { netSalesPaise: number; cogsPaise: number; grossMarginPaise: number; marginBasisPoints: number | null };
      notes: string[];
    }>("/reports/item-profitability");
    expect(report.rows.length).toBe(2);
    for (const row of report.rows) {
      expect(row.marginBasisPoints).toBe(marginBasisPoints(row.grossMarginPaise, row.netSalesPaise));
      expect(row.grossMarginPaise).toBe(row.netSalesPaise - row.cogsPaise);
    }
    expect(report.totals.marginBasisPoints).toBe(marginBasisPoints(report.totals.grossMarginPaise, report.totals.netSalesPaise));
    expect(report.totals.marginBasisPoints).not.toBeNull();
    expect(Object.keys(report).sort()).toEqual(["notes", "rows", "totals"]);
    expect(Object.keys(report.totals).sort()).toEqual(["cogsPaise", "grossMarginPaise", "marginBasisPoints", "netSalesPaise"]);
  });
});

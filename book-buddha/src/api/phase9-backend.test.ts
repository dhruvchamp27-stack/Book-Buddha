import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { todayAt } from "../database/test-clock.js";
import { AccountingRepository } from "../database/repository.js";
import { buildApi } from "./server.js";

/**
 * Phase 9, slice 9.0b: Supplier Balance Detail, the `account` filter on transaction detail, the gross-profit
 * fields on the P&L, and the new export datasets. (The October figures 13,850 / 11,750 are pinned in
 * src/e2e/october.e2e.test.ts.) Figures are paise.
 */

const BACKDATED = { confirmBackdatedMonth: true } as const;

let repository: AccountingRepository;
let app: FastifyInstance;
const ids = { companyId: "", businessId: "", paperCo: "", inkCo: "", customerId: "" };

beforeAll(() => {
  repository = new AccountingRepository(":memory:", todayAt("2026-01-05"));
  const r = repository;
  ids.companyId = r.createCompany({ name: "Acme Books", accountingBasis: "ACCRUAL" });
  ids.businessId = r.createBusiness({ companyId: ids.companyId, name: "Biz" });
  ids.paperCo = r.createSupplier({ companyId: ids.companyId, name: "Paper Co" });
  ids.inkCo = r.createSupplier({ companyId: ids.companyId, name: "Ink Co" });
  ids.customerId = r.createCustomer({ companyId: ids.companyId, name: "Greenfield School" });
  const itemId = r.createItem({ companyId: ids.companyId, name: "Novel", unit: "each", trackStock: false });
  const now = "2025-01-01T00:00:00.000Z";
  r.db.prepare("INSERT INTO chart_accounts (code, company_id, name, type, role, parent_code, active, created_at, updated_at) VALUES ('SBI', ?, 'SBI', 'ASSET', 'BANK', NULL, 1, ?, ?)")
    .run(ids.companyId, now, now);

  // Paper Co: opening credit 20,000 (they owe us), then a paid bill of 200,000 with a 50,000 return not yet refunded.
  r.saveOpeningSupplierCredit({ id: "osc-1", businessId: ids.businessId, supplierId: ids.paperCo, asAt: "2025-11-30", amountPaise: 2_000_000, ...BACKDATED });
  const paid = r.createPurchaseBill({
    businessId: ids.businessId, supplierId: ids.paperCo, number: "BILL-1", billDate: "2025-12-01", paymentAccount: "PAYABLES",
    lines: [{ itemId, description: "Line", quantity: 20, unitPricePaise: 10_000 }],
  });
  r.finalizePurchaseBill(paid.id, BACKDATED);
  r.recordSupplierPayment({ billId: paid.id, amountPaise: 200_000, paidOn: "2025-12-02", ...BACKDATED });
  const ret = r.createPurchaseReturn({
    billId: paid.id, number: "PR-1", reason: "Faulty", returnDate: "2025-12-10",
    lines: [{ itemId, description: "Novel", quantity: 5, unitPricePaise: 10_000 }],
  });
  r.finalizePurchaseReturn(ret.id, BACKDATED);
  // Ink Co: an unpaid bill of 100,000 due 31 Dec, and one expense on credit.
  const open = r.createPurchaseBill({
    businessId: ids.businessId, supplierId: ids.inkCo, number: "BILL-2", billDate: "2025-12-05", dueDate: "2025-12-31", paymentAccount: "PAYABLES",
    lines: [{ itemId, description: "Line", quantity: 10, unitPricePaise: 10_000 }],
  });
  r.finalizePurchaseBill(open.id, BACKDATED);
  // A sale, so the sales and ageing reports have rows.
  r.saveDraft({
    id: "inv1", number: "INV-1", businessId: ids.businessId, customerId: ids.customerId, invoiceDate: "2025-12-15", status: "DRAFT", paymentAccount: "RECEIVABLES",
    lines: [{ itemId, description: "Novel", quantity: 2, unitPricePaise: 123_450 }],
  });
  r.finalizeInvoice("inv1", BACKDATED);
  app = buildApi(r, { __unsafeDisableAuthForTests: true });
});
afterAll(async () => {
  await app.close();
  repository.close();
});

interface Item { kind: string; number: string; dueDate: string | null; totalPaise: number; settledPaise: number; outstandingPaise: number }
interface Group { supplierName: string; items: Item[]; subtotalPaise: number }
interface Detail { asAtDate: string | null; groups: Group[]; totalPaise: number; openingCreditsPaise: number; debitNoteCreditsPaise: number }
const get = async <T>(url: string, status = 200): Promise<T> => {
  const res = await app.inject({ method: "GET", url });
  expect(res.statusCode, `${url}: ${res.body}`).toBe(status);
  return res.json<T>();
};

describe("Supplier Balance Detail (Q3)", () => {
  it("one group per supplier; minus lines for the opening credit and the unrefunded return; total = Payables less credits", async () => {
    const detail = await get<Detail>("/reports/supplier-balance-detail");
    const paper = detail.groups.find((g) => g.supplierName === "Paper Co");
    const ink = detail.groups.find((g) => g.supplierName === "Ink Co");
    expect(detail.groups.map((g) => g.supplierName)).toEqual(["Ink Co", "Paper Co"]);
    expect(ink?.items).toMatchObject([{ kind: "BILL", number: "BILL-2", dueDate: "2025-12-31", totalPaise: 100_000, outstandingPaise: 100_000 }]);
    expect(paper?.items.map((i) => [i.kind, i.outstandingPaise])).toEqual([["OPENING_CREDIT", -2_000_000], ["DEBIT_NOTE", -50_000]]);
    expect(paper?.items.every((i) => i.totalPaise < 0 && i.settledPaise === 0)).toBe(true);
    expect(detail.openingCreditsPaise).toBe(-2_000_000);
    expect(detail.debitNoteCreditsPaise).toBe(-50_000);
    const payables = await get<Array<{ outstandingPaise: number }>>("/reports/payables");
    const payablesTotal = payables.reduce((t, p) => t + p.outstandingPaise, 0);
    expect(payablesTotal).toBe(100_000);
    expect(detail.totalPaise).toBe(payablesTotal + detail.openingCreditsPaise + detail.debitNoteCreditsPaise);
    expect(detail.groups.reduce((t, g) => t + g.subtotalPaise, 0)).toBe(detail.totalPaise);
  });

  it("filters: supplier, as-at (a later document did not yet exist), and strict parameters", async () => {
    const ink = await get<Detail>(`/reports/supplier-balance-detail?supplierId=${ids.inkCo}`);
    expect(ink.groups.map((g) => g.supplierName)).toEqual(["Ink Co"]);
    expect(ink.totalPaise).toBe(100_000);
    const early = await get<Detail>("/reports/supplier-balance-detail?asAtDate=2025-12-01");
    expect(early.asAtDate).toBe("2025-12-01");
    expect(early.groups.map((g) => g.supplierName)).toEqual(["Paper Co"]);
    expect(early.totalPaise).toBe(-2_000_000);
    await get("/reports/supplier-balance-detail?projectId=x", 400);
    await get("/reports/supplier-balance-detail?asAtDate=2025-02-30", 400);
  });
});

describe("transaction detail account filter (Q4)", () => {
  interface Block { account: string; openingBalancePaise: number; rows: Array<{ balancePaise: number }>; closingBalancePaise: number }
  it("returns only that account's block and its closing balance is its trial-balance figure", async () => {
    const tb = await get<Array<{ account: string; debitPaise: number; creditPaise: number }>>("/reports/trial-balance?asAtDate=2026-01-05");
    for (const code of ["PAYABLES", "SUPPLIER_CREDITS", "RECEIVABLES", "SALES"]) {
      const blocks = await get<Block[]>(`/reports/transaction-detail?account=${code}&toDate=2026-01-05`);
      expect(blocks.map((b) => b.account)).toEqual([code]);
      const net = tb.filter((r) => r.account === code).reduce((t, r) => t + r.debitPaise - r.creditPaise, 0);
      expect(Math.abs(blocks[0]!.closingBalancePaise), code).toBe(Math.abs(net));
      expect(blocks[0]!.rows.at(-1)?.balancePaise).toBe(blocks[0]!.closingBalancePaise);
    }
  });

  it("an account with nothing in the period still returns its carried-in balance; unknown account is a 400; without account all blocks come back", async () => {
    const [block] = await get<Block[]>("/reports/transaction-detail?account=PAYABLES&fromDate=2026-01-01");
    expect(block?.rows).toEqual([]);
    expect(block?.closingBalancePaise).toBe(block?.openingBalancePaise);
    expect(block?.openingBalancePaise).not.toBe(0);
    const res = await app.inject({ method: "GET", url: "/reports/transaction-detail?account=NOPE" });
    expect(res.statusCode).toBe(400);
    expect(res.json<{ error: string }>().error).toContain("NOPE");
    expect((await get<Block[]>("/reports/transaction-detail")).length).toBeGreaterThan(3);
    // The day book does not take `account` (strict).
    await get("/reports/transactions?account=PAYABLES", 400);
  });
});

describe("P&L gross profit fields (Q5)", () => {
  it("adds cost of sales, gross profit and other expenses without touching the existing fields", async () => {
    const pnl = await get<{
      totalIncomePaise: number; totalExpensesPaise: number; netProfitPaise: number;
      costOfSales: unknown[]; otherExpenses: Array<{ account: string }>; totalCostOfSalesPaise: number; grossProfitPaise: number; totalOtherExpensesPaise: number;
    }>("/reports/profit-and-loss");
    expect(pnl.totalCostOfSalesPaise).toBe(0);
    expect(pnl.grossProfitPaise).toBe(pnl.totalIncomePaise);
    expect(pnl.totalOtherExpensesPaise).toBe(pnl.totalExpensesPaise);
    expect(pnl.grossProfitPaise - pnl.totalOtherExpensesPaise).toBe(pnl.netProfitPaise);
    expect(pnl.costOfSales).toEqual([]);
    expect(Array.isArray(pnl.otherExpenses)).toBe(true);
  });
});

describe("new export datasets (Q6)", () => {
  const PDF_SETS = ["cash-flow", "general-ledger", "transaction-detail", "supplier-statement", "supplier-balance-detail", "receivables-ageing", "payables-ageing"];
  const LIST_SETS = [
    "receivables", "payables", "sales-by-customer", "sales-by-item", "sales-by-project", "credit-notes-report", "sales-returns",
    "transactions", "inventory-valuation", "low-stock", "stock-movements-report",
  ];
  const query = (dataset: string): string => (dataset === "supplier-statement" ? `supplierId=${ids.paperCo}` : "");
  const url = (dataset: string, format: string): string => `/exports/${dataset}?format=${format}&${query(dataset)}`;

  for (const dataset of [...PDF_SETS, ...LIST_SETS]) {
    it(`${dataset}: csv, json and xlsx export`, async () => {
      const csv = await app.inject({ method: "GET", url: url(dataset, "csv") });
      expect(csv.statusCode, csv.body).toBe(200);
      expect(csv.headers["content-type"]).toContain("text/csv");
      expect(csv.body.length).toBeGreaterThan(5);
      const json = await app.inject({ method: "GET", url: url(dataset, "json") });
      expect(json.statusCode, json.body).toBe(200);
      expect(json.json<{ columns: string[] }>().columns.length).toBeGreaterThan(2);
      const xlsx = await app.inject({ method: "GET", url: url(dataset, "xlsx") });
      expect(xlsx.statusCode).toBe(200);
      expect(xlsx.rawPayload.subarray(0, 2).toString("latin1")).toBe("PK");
    });
  }

  for (const dataset of PDF_SETS) {
    it(`${dataset}: PDF downloads and the pdf-check works`, async () => {
      const pdf = await app.inject({ method: "GET", url: url(dataset, "pdf") });
      expect(pdf.statusCode, pdf.body).toBe(200);
      expect(pdf.headers["content-type"]).toContain("application/pdf");
      expect(pdf.rawPayload.subarray(0, 4).toString("latin1")).toBe("%PDF");
      const check = await app.inject({ method: "GET", url: `/exports/${dataset}/pdf-check?${query(dataset)}` });
      expect(check.statusCode, check.body).toBe(200);
      expect(check.json<{ ok: boolean }>().ok).toBe(true);
    });
  }

  for (const dataset of LIST_SETS) {
    it(`${dataset}: PDF and pdf-check are refused with 400`, async () => {
      expect((await app.inject({ method: "GET", url: url(dataset, "pdf") })).statusCode).toBe(400);
      expect((await app.inject({ method: "GET", url: `/exports/${dataset}/pdf-check` })).statusCode).toBe(400);
    });
  }

  it("figures in the files are the report figures", async () => {
    const csv = (await app.inject({ method: "GET", url: "/exports/supplier-balance-detail?format=csv" })).body;
    expect(csv).toContain("Debit note");
    expect(csv).toContain("-500.00");
    expect(csv).toContain("-20000.00");
    expect(csv).toContain("Report total");
    expect(csv).toContain("-19500.00");
    const payables = (await app.inject({ method: "GET", url: "/exports/payables?format=csv" })).body;
    expect(payables).toContain("Ink Co");
    expect(payables).toContain("1000.00");
  });

  it("each dataset refuses filters its report does not take, and the ones that need an id say so", async () => {
    const refused = async (u: string): Promise<void> => { expect((await app.inject({ method: "GET", url: u })).statusCode, u).toBe(400); };
    await refused("/exports/low-stock?customerId=x");
    await refused("/exports/inventory-valuation?asAtDate=2026-01-01");
    await refused("/exports/payables?projectId=x");
    await refused("/exports/payables-ageing?customerId=x");
    await refused("/exports/supplier-statement");
    await refused("/exports/supplier-statement?supplierId=x&businessId=y");
    await refused("/exports/sales-by-customer?itemId=x");
    await refused("/exports/stock-movements-report?businessId=x");
    await refused("/exports/transactions?account=PAYABLES");
    await refused("/exports/cash-flow?customerId=x");
    const ok = await app.inject({ method: "GET", url: "/exports/transaction-detail?format=csv&account=PAYABLES" });
    expect(ok.statusCode).toBe(200);
    expect(ok.body).toContain("Closing balance");
  });
});

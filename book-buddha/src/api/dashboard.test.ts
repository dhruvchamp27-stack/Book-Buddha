import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createBankAccount } from "../banking/bank-accounts.js";
import { insertStatementLine } from "../banking/statement-lines.js";
import { AccountingRepository } from "../database/repository.js";
import { todayAt } from "../database/test-clock.js";
import { buildApi } from "./server.js";

/**
 * Slice 11.0: GET /dashboard. Every Home figure must equal its own report route on the same database, the route
 * writes nothing, and one failing section leaves the others standing. Money is whole paise. "Today" is 15 Oct 2026.
 */

const TODAY = "2026-10-15";
const BACKDATED = { confirmBackdatedMonth: true } as const;
let repo: AccountingRepository;
let app: FastifyInstance;
const ids = { companyId: "", bizA: "", bizB: "", customer: "", supplier: "", hdfc: "", od: "" };

const lines = (paise: number) => [{ description: "Work", quantity: 1, unitPricePaise: paise }];

beforeAll(async () => {
  repo = new AccountingRepository(":memory:", todayAt(TODAY));
  app = buildApi(repo, { __unsafeDisableAuthForTests: true });
  await app.ready();
  const r = repo;
  ids.companyId = r.createCompany({ name: "Acme Books", accountingBasis: "ACCRUAL" });
  ids.bizA = r.createBusiness({ companyId: ids.companyId, name: "Biz A" });
  ids.bizB = r.createBusiness({ companyId: ids.companyId, name: "Biz B" });
  ids.customer = r.createCustomer({ companyId: ids.companyId, name: "Greenfield School" });
  ids.supplier = r.createSupplier({ companyId: ids.companyId, name: "Paper Co" });
  const novel = r.createItem({ companyId: ids.companyId, name: "Novel", unit: "each", trackStock: true, reorderThreshold: 100 });

  const sell = (id: string, businessId: string, date: string, due: string | undefined, paise: number, finalize = true): void => {
    r.saveDraft({
      id, number: id.toUpperCase(), businessId, customerId: ids.customer, invoiceDate: date, status: "DRAFT", paymentAccount: "RECEIVABLES",
      ...(due === undefined ? {} : { dueDate: due }), lines: lines(paise),
    });
    if (finalize) r.finalizeInvoice(id, BACKDATED);
  };
  sell("inv-overdue", ids.bizA, "2026-10-02", "2026-10-08", 100_000); // 7 days late
  sell("inv-notdue", ids.bizA, "2026-10-10", "2026-10-30", 50_000);
  sell("inv-b", ids.bizB, "2026-10-05", "2026-10-06", 30_000); // 9 days late
  sell("inv-draft", ids.bizA, "2026-10-14", undefined, 12_345, false);
  sell("inv-sep", ids.bizA, "2026-09-20", undefined, 400_000); // last month; no due date
  sell("inv-may", ids.bizA, "2026-05-05", undefined, 700_000); // this financial year, not last month

  const bill = (number: string, due: string, itemQty?: number) => {
    const b = r.createPurchaseBill({
      businessId: ids.bizA, supplierId: ids.supplier, number, billDate: number === "BILL-OVERDUE" ? "2026-10-01" : "2026-10-12", dueDate: due, paymentAccount: "PAYABLES",
      lines: itemQty === undefined
        ? [{ description: "Paper", quantity: 1, unitPricePaise: number === "BILL-OVERDUE" ? 20_000 : 40_000 }]
        : [{ itemId: novel, description: "Novel", quantity: itemQty, unitPricePaise: 500 }],
    });
    r.finalizePurchaseBill(b.id, BACKDATED);
  };
  bill("BILL-OVERDUE", "2026-10-05"); // 20,000 overdue
  bill("BILL-SOON", "2026-10-20"); // 40,000 due in 5 days
  bill("BILL-LATER", "2026-11-30", 20); // 10,000 due later; leaves 20 Novels, below the reorder level of 100

  for (const [number, next, businessId] of [["a", "2026-10-18", ids.bizA], ["b", "2026-10-19", ids.bizB], ["far", "2026-10-25", ids.bizA]] as const) {
    r.createRecurringInvoiceTemplate({
      id: `rec-${number}`, businessId, customerId: ids.customer, paymentAccount: "RECEIVABLES", frequency: "MONTHLY",
      startDate: "2026-10-01", nextRunDate: next, lines: lines(10_000),
    });
  }

  // Bank accounts: HDFC counts as cash, an overdraft does not.
  const now = new Date().toISOString();
  ids.hdfc = "HDFC";
  r.db.prepare("INSERT INTO chart_accounts (code, company_id, name, type, role, parent_code, active, created_at, updated_at) VALUES ('HDFC', ?, 'HDFC', 'ASSET', 'BANK', NULL, 1, ?, ?)").run(ids.companyId, now, now);
  ids.od = createBankAccount(r.db, { companyId: ids.companyId, name: "Bank overdraft", kind: "OVERDRAFT" });
  const receipt = async (businessId: string, moneyAccount: string, paise: number) => {
    const res = await app.inject({
      method: "POST", url: "/vouchers",
      payload: { kind: "RECEIPT", businessId, date: "2026-10-12", moneyAccount, partyName: "Someone", lines: [{ account: "OTHER_INCOME", amountPaise: paise, description: "Other" }] },
    });
    expect(res.statusCode, res.body).toBe(201);
  };
  await receipt(ids.bizA, "HDFC", 1_000_000);
  await receipt(ids.bizB, "CASH", 200_000);
  await receipt(ids.bizA, ids.od, 55_000);

  for (const [account, description] of [["HDFC", "NEFT one"], ["HDFC", "NEFT two"], ["CASH", "Deposit"]] as const) {
    insertStatementLine(r.db, { companyId: ids.companyId, accountCode: account, txnDate: "2026-10-13", description, amountPaise: 1_000 });
  }
});
afterAll(async () => {
  await app.close();
  repo.close();
});

const get = async <T = any>(url: string, status = 200): Promise<T> => {
  const res = await app.inject({ method: "GET", url });
  expect(res.statusCode, `${url}: ${res.body}`).toBe(status);
  return res.json<T>();
};
const dash = (query = "") => get<any>(`/dashboard${query}`);

describe("GET /dashboard: shape", () => {
  it("answers today, isFresh and five ok sections", async () => {
    const d = await dash();
    expect(d.today).toBe(TODAY);
    expect(d.isFresh).toBe(false);
    for (const key of ["receivables", "payables", "cash", "profit", "attention"]) expect(d[key].ok, key).toBe(true);
    expect(Object.keys(d).sort()).toEqual(["attention", "cash", "isFresh", "payables", "profit", "receivables", "today"]);
    expect(Object.keys(d.receivables).sort()).toEqual(["ok", "oldestDaysLate", "overdueCount", "overduePaise", "owedPaise"]);
    expect(Object.keys(d.payables).sort()).toEqual(["dueSoonCount", "dueSoonPaise", "ok", "overdueCount", "overduePaise", "owePaise"]);
    expect(Object.keys(d.cash).sort()).toEqual(["accounts", "ok", "totalPaise"]);
    expect(Object.keys(d.profit).sort()).toEqual(["expensesPaise", "fromDate", "incomePaise", "netPaise", "ok", "period", "toDate"]);
    expect(Object.keys(d.attention).sort()).toEqual(["bankToReview", "billsDue", "draftInvoices", "lowStock", "ok", "overdueInvoices", "recurringDueSoon"]);
  });
});

describe("GET /dashboard: every figure equals its report", () => {
  for (const [label, q, rq] of [["all businesses", "", ""], ["business A", `?businessId=${"BIZ_A"}`, `?businessId=${"BIZ_A"}`], ["business B", "?businessId=BIZ_B", "?businessId=BIZ_B"]] as const) {
    it(`${label}: owed, owe, cash, profit and drafts tie to the report routes`, async () => {
      const sub = (s: string): string => s.replace("BIZ_A", ids.bizA).replace("BIZ_B", ids.bizB);
      const d = await dash(sub(q));
      const rec = await get<{ totalPaise: number }>(`/reports/receivables/totals${sub(rq)}`);
      const pay = await get<{ totalPaise: number }>(`/reports/payables/totals${sub(rq)}`);
      expect(d.receivables.owedPaise).toBe(rec.totalPaise);
      expect(d.payables.owePaise).toBe(pay.totalPaise);

      // Receivables ageing: the only tie is the total outstanding (it ages by document date, with no overdue band).
      const ageing = await get<{ totalOutstandingPaise: number }>(`/reports/receivables-ageing${sub(rq)}`);
      expect(d.receivables.owedPaise).toBe(ageing.totalOutstandingPaise);
      const payAgeing = await get<{ totalOutstandingPaise: number }>(`/reports/payables-ageing${sub(rq)}`);
      expect(d.payables.owePaise).toBe(payAgeing.totalOutstandingPaise);

      const join = rq === "" ? "?" : `${sub(rq)}&`;
      const flow = await get<{ closingCashPaise: number }>(`/reports/cash-flow${join}to=${TODAY}`);
      expect(d.cash.totalPaise).toBe(flow.closingCashPaise);
      expect(d.cash.accounts.reduce((t: number, a: { balancePaise: number }) => t + a.balancePaise, 0)).toBe(d.cash.totalPaise);

      const pl = await get<{ totalIncomePaise: number; totalExpensesPaise: number; netProfitPaise: number }>(
        `/reports/profit-and-loss${join}fromDate=2026-10-01&toDate=${TODAY}&basis=ACCRUAL`);
      expect(d.profit).toMatchObject({
        period: "this-month", fromDate: "2026-10-01", toDate: TODAY,
        incomePaise: pl.totalIncomePaise, expensesPaise: pl.totalExpensesPaise, netPaise: pl.netProfitPaise,
      });

      const summary = await get<{ drafts: { count: number }; overdue: { count: number; amountPaise: number; oldestDaysLate: number | null } }>(`/invoices/summary${sub(rq)}`);
      expect(d.attention.draftInvoices.count).toBe(summary.drafts.count);
      // Overdue invoices: the same open invoices, due date before today, as the invoices summary.
      expect(d.receivables.overdueCount).toBe(summary.overdue.count);
      expect(d.receivables.overduePaise).toBe(summary.overdue.amountPaise);
      expect(d.receivables.oldestDaysLate).toBe(summary.overdue.oldestDaysLate);
    });
  }

  it("profit periods: last month and this financial year equal the P&L for the same dates", async () => {
    const last = await dash("?profitPeriod=last-month");
    const lastPl = await get<any>("/reports/profit-and-loss?fromDate=2026-09-01&toDate=2026-09-30&basis=ACCRUAL");
    expect(last.profit).toMatchObject({ period: "last-month", fromDate: "2026-09-01", toDate: "2026-09-30", netPaise: lastPl.netProfitPaise, incomePaise: lastPl.totalIncomePaise });
    expect(last.profit.incomePaise).toBe(400_000);

    const fy = await dash("?profitPeriod=this-fy");
    const fyPl = await get<any>(`/reports/profit-and-loss?fromDate=${fy.profit.fromDate}&toDate=${TODAY}&basis=ACCRUAL`);
    expect(fy.profit).toMatchObject({ period: "this-fy", toDate: TODAY, netPaise: fyPl.netProfitPaise, incomePaise: fyPl.totalIncomePaise });
    expect(fy.profit.fromDate <= "2026-05-05").toBe(true);
    expect(fy.profit.incomePaise).toBeGreaterThan(last.profit.incomePaise);
  });

  it("profit for one business equals the P&L stated as ACCRUAL for the same dates", async () => {
    const d = await dash(`?businessId=${ids.bizA}&profitPeriod=this-month`);
    const accrual = await get<any>(`/reports/profit-and-loss?businessId=${ids.bizA}&fromDate=2026-10-01&toDate=${TODAY}&basis=ACCRUAL`);
    expect(d.profit.netPaise).toBe(accrual.netProfitPaise);
    expect(accrual.basis).toBe("ACCRUAL");
  });
});

describe("GET /dashboard: a state with something to attend to", () => {
  it("receivables: overdue by due date, across both businesses and for business A alone", async () => {
    const all = await dash();
    expect(all.receivables).toMatchObject({ ok: true, overduePaise: 130_000, overdueCount: 2, oldestDaysLate: 9 });
    const a = await dash(`?businessId=${ids.bizA}`);
    expect(a.receivables).toMatchObject({ overduePaise: 100_000, overdueCount: 1, oldestDaysLate: 7 });
    // 100,000 + 50,000 + 400,000 + 700,000: the draft is not owed.
    expect(a.receivables.owedPaise).toBe(1_250_000);
  });

  it("payables: an overdue bill, a bill due within 7 days, and one due later that counts only as owed", async () => {
    const a = await dash(`?businessId=${ids.bizA}`);
    expect(a.payables).toEqual({ ok: true, owePaise: 70_000, overduePaise: 20_000, overdueCount: 1, dueSoonPaise: 40_000, dueSoonCount: 1 });
    expect((await dash(`?businessId=${ids.bizB}`)).payables).toEqual({ ok: true, owePaise: 0, overduePaise: 0, overdueCount: 0, dueSoonPaise: 0, dueSoonCount: 0 });
  });

  it("cash: HDFC and Cash by business, the overdraft left out, every account listed with its name", async () => {
    const all = await dash();
    expect(all.cash.totalPaise).toBe(1_200_000);
    const byCode = Object.fromEntries(all.cash.accounts.map((x: any) => [x.code, x.balancePaise]));
    expect(byCode).toMatchObject({ HDFC: 1_000_000, CASH: 200_000 });
    expect(byCode[ids.od]).toBeUndefined();
    expect(all.cash.accounts.every((x: any) => typeof x.name === "string" && x.name !== "")).toBe(true);
    const a = await dash(`?businessId=${ids.bizA}`);
    expect(a.cash.totalPaise).toBe(1_000_000);
    expect(Object.fromEntries(a.cash.accounts.map((x: any) => [x.code, x.balancePaise]))).toMatchObject({ HDFC: 1_000_000, CASH: 0 });
  });

  it("attention: each count", async () => {
    const all = await dash();
    expect(all.attention.overdueInvoices).toEqual({ count: 2, oldestDaysLate: 9 });
    expect(all.attention.billsDue).toEqual({ overdueCount: 1, dueSoonCount: 1 });
    expect(all.attention.bankToReview.map((x: any) => [x.accountCode, x.count])).toEqual([["CASH", 1], ["HDFC", 2]]);
    expect(all.attention.bankToReview.every((x: any) => x.name !== "")).toBe(true);
    expect(all.attention.draftInvoices).toEqual({ count: 1 });
    expect(all.attention.recurringDueSoon).toEqual({ count: 2 }); // the 25 Oct template is 10 days away
    expect(all.attention.lowStock).toEqual({ count: 1 });
  });

  it("attention: a bank account with nothing to review is not listed", async () => {
    const lineId = (repo.db.prepare("SELECT id FROM bank_statement_lines WHERE account_code = 'CASH'").get() as { id: string }).id;
    repo.db.prepare("UPDATE bank_statement_lines SET status = 'EXCLUDED' WHERE id = ?").run(lineId);
    try {
      expect((await dash()).attention.bankToReview.map((x: any) => x.accountCode)).toEqual(["HDFC"]);
    } finally {
      repo.db.prepare("UPDATE bank_statement_lines SET status = 'FOR_REVIEW' WHERE id = ?").run(lineId);
    }
  });

  it("businessId filter: drafts, overdue, bills and recurring follow it; low stock and bank lines are not filterable", async () => {
    const a = await dash(`?businessId=${ids.bizA}`);
    expect(a.attention).toMatchObject({
      overdueInvoices: { count: 1, oldestDaysLate: 7 }, billsDue: { overdueCount: 1, dueSoonCount: 1 },
      draftInvoices: { count: 1 }, recurringDueSoon: { count: 1 }, lowStock: { count: 1 },
    });
    expect(a.attention.bankToReview).toHaveLength(2);
    const b = await dash(`?businessId=${ids.bizB}`);
    expect(b.attention).toMatchObject({
      overdueInvoices: { count: 1, oldestDaysLate: 9 }, billsDue: { overdueCount: 0, dueSoonCount: 0 },
      draftInvoices: { count: 0 }, recurringDueSoon: { count: 1 },
    });
  });
});

describe("GET /dashboard: a fresh company", () => {
  it("is fresh, with zeros and empty lists", async () => {
    const fresh = new AccountingRepository(":memory:", todayAt(TODAY));
    const freshApp = buildApi(fresh, { __unsafeDisableAuthForTests: true });
    await freshApp.ready();
    try {
      fresh.createCompany({ name: "New Co", accountingBasis: "ACCRUAL" });
      const d = (await freshApp.inject({ method: "GET", url: "/dashboard" })).json<any>();
      expect(d.today).toBe(TODAY);
      expect(d.isFresh).toBe(true);
      expect(d.receivables).toEqual({ ok: true, owedPaise: 0, overduePaise: 0, overdueCount: 0, oldestDaysLate: null });
      expect(d.payables).toEqual({ ok: true, owePaise: 0, overduePaise: 0, overdueCount: 0, dueSoonPaise: 0, dueSoonCount: 0 });
      expect(d.cash.ok).toBe(true);
      expect(d.cash.totalPaise).toBe(0);
      expect(d.profit).toMatchObject({ ok: true, incomePaise: 0, expensesPaise: 0, netPaise: 0 });
      expect(d.attention).toEqual({
        ok: true, overdueInvoices: { count: 0, oldestDaysLate: null }, billsDue: { overdueCount: 0, dueSoonCount: 0 }, bankToReview: [],
        draftInvoices: { count: 0 }, recurringDueSoon: { count: 0 }, lowStock: { count: 0 },
      });
    } finally {
      await freshApp.close();
      fresh.close();
    }
  });
});

describe("GET /dashboard: reads only", () => {
  it("writes no audit event, no journal entry, and the chain verifies the same before and after", async () => {
    const count = (table: string): number => (repo.db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;
    const before = { audit: count("audit_events"), journal: count("journal_entries"), lines: count("bank_statement_lines"), verify: await get("/audit/verify") };
    for (const q of ["", `?businessId=${ids.bizA}`, "?profitPeriod=this-fy", "?profitPeriod=last-month"]) await dash(q);
    expect({ audit: count("audit_events"), journal: count("journal_entries"), lines: count("bank_statement_lines"), verify: await get("/audit/verify") }).toEqual(before);
    expect(before.verify).toMatchObject({ ok: true });
  });
});

describe("GET /dashboard: one failing section", () => {
  it("a failing profit report gives ok:false for the profit card only", async () => {
    const spy = vi.spyOn(repo, "getProfitAndLoss").mockImplementation(() => { throw new Error("Profit could not be worked out."); });
    try {
      const d = await dash();
      expect(d.profit).toEqual({ ok: false, error: "Profit could not be worked out." });
      for (const key of ["receivables", "payables", "cash", "attention"]) expect(d[key].ok, key).toBe(true);
    } finally {
      spy.mockRestore();
    }
  });

  it("a failing low-stock read fails only the attention list, and a failing receivables read fails its card and the attention list", async () => {
    const low = vi.spyOn(repo, "getLowStockItems").mockImplementation(() => { throw new Error("Stock read failed."); });
    try {
      const d = await dash();
      expect(d.attention).toEqual({ ok: false, error: "Stock read failed." });
      for (const key of ["receivables", "payables", "cash", "profit"]) expect(d[key].ok, key).toBe(true);
    } finally {
      low.mockRestore();
    }
    const rec = vi.spyOn(repo, "getReceivables").mockImplementation(() => { throw new Error("Receivables failed."); });
    try {
      const d = await dash();
      expect(d.receivables).toEqual({ ok: false, error: "Receivables failed." });
      expect(d.attention.ok).toBe(false); // never zeros for a count that could not be worked out
      for (const key of ["payables", "cash", "profit"]) expect(d[key].ok, key).toBe(true);
    } finally {
      rec.mockRestore();
    }
  });
});

describe("GET /dashboard: bad queries", () => {
  it("answers 400 to an unknown key, a bad profitPeriod, an empty businessId and an unknown business", async () => {
    await get("/dashboard?bogus=1", 400);
    await get("/dashboard?profitPeriod=next-year", 400);
    await get("/dashboard?businessId=", 400);
    await get("/dashboard?businessId=nope", 400);
    await get("/dashboard?companyId=x", 400);
  });
});

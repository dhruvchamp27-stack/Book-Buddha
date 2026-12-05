import { describe, expect, it } from "vitest";
import { AccountingRepository } from "../database/repository.js";
import { todayAt } from "../database/test-clock.js";
import { buildApi } from "./server.js";

/** B1 + B2 over HTTP. Today is 2025-10-31; figures in whole paise. */

function world() {
  const repository = new AccountingRepository(":memory:", todayAt("2025-10-31"));
  const companyId = repository.createCompany({ name: "Co", accountingBasis: "ACCRUAL" });
  const businessId = repository.createBusiness({ companyId, name: "Books" });
  const customerId = repository.createCustomer({ companyId, name: "Host School" });
  const otherCustomerId = repository.createCustomer({ companyId, name: "Other School" });
  const item = repository.createItem({ companyId, name: "Design", unit: "job", trackStock: false });
  let counter = 0;
  const make = (o: { customer?: string; paise: number; date: string; due?: string; cash?: boolean; finalize?: boolean }): string => {
    counter += 1;
    const id = `inv-${counter}`;
    repository.saveDraft({
      id, number: `INV-00${counter}/25-26`, businessId, customerId: o.customer ?? customerId,
      paymentAccount: o.cash === true ? "CASH" : "RECEIVABLES", status: "DRAFT",
      taxType: "NONE", taxRateBasisPoints: 0, invoiceDate: o.date,
      ...(o.due === undefined ? {} : { dueDate: o.due }),
      lines: [{ itemId: item, description: "Line", quantity: 1, unitPricePaise: o.paise }],
    });
    if (o.finalize !== false) repository.finalizeInvoice(id, { confirmBackdatedMonth: true });
    return id;
  };
  const app = buildApi(repository, { __unsafeDisableAuthForTests: true });
  return { repository, customerId, otherCustomerId, make, app };
}

interface Summary {
  today: string;
  overdue: { amountPaise: number; count: number; oldestDaysLate: number | null };
  notDueYet: { amountPaise: number; count: number };
  drafts: { amountPaise: number; count: number };
  paidLast30Days: { amountPaise: number; count: number };
}

function fixture() {
  const w = world();
  const overdue = w.make({ paise: 100_000, date: "2025-10-01", due: "2025-10-20" });
  w.repository.recordPayment(overdue, 40_000, "2025-10-15");
  w.make({ paise: 100_000, date: "2025-10-02", due: "2025-11-30" });
  w.make({ paise: 25_000, date: "2025-10-03", finalize: false });
  w.make({ paise: 15_000, date: "2025-10-05", cash: true });
  const old = w.make({ paise: 10_000, date: "2025-09-01" });
  w.repository.recordPayment(old, 10_000, "2025-09-20", {}, { confirmBackdatedMonth: true });
  return w;
}

describe("GET /invoices rows (B1)", () => {
  it("include totalPaise, balanceDuePaise and listStatus", async () => {
    const w = fixture();
    const res = await w.app.inject({ method: "GET", url: "/invoices" });
    expect(res.statusCode).toBe(200);
    const rows = res.json() as Array<{ id: string; totalPaise: number; balanceDuePaise: number; listStatus: string; daysOverdue: number | null }>;
    const first = rows.find((r) => r.id === "inv-1");
    expect(first).toMatchObject({ totalPaise: 100_000, balanceDuePaise: 60_000, listStatus: "PARTLY_PAID", daysOverdue: 11 });
    expect(rows.find((r) => r.id === "inv-3")?.listStatus).toBe("DRAFT");
    expect(rows.find((r) => r.id === "inv-4")).toMatchObject({ listStatus: "PAID", balanceDuePaise: 0 });
  });
});

describe("GET /invoices/summary (B2)", () => {
  it("gives the four tiles", async () => {
    const w = fixture();
    const res = await w.app.inject({ method: "GET", url: "/invoices/summary" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      today: "2025-10-31",
      overdue: { amountPaise: 60_000, count: 1, oldestDaysLate: 11 },
      notDueYet: { amountPaise: 100_000, count: 1 },
      drafts: { amountPaise: 25_000, count: 1 },
      // receipt 40000 (15 Oct) + cash sale 15000 (5 Oct); the 10000 receipt on 20 Sep is outside the window
      paidLast30Days: { amountPaise: 55_000, count: 2 },
    } satisfies Summary);
  });

  it("a customerId filter narrows every tile", async () => {
    const w = fixture();
    const other = w.make({ customer: w.otherCustomerId, paise: 7_000, date: "2025-10-04", due: "2025-10-10" });
    w.make({ customer: w.otherCustomerId, paise: 3_000, date: "2025-10-06", finalize: false });
    w.repository.recordPayment(other, 2_000, "2025-10-20");
    const res = await w.app.inject({ method: "GET", url: `/invoices/summary?customerId=${w.otherCustomerId}` });
    expect(res.json()).toEqual({
      today: "2025-10-31",
      overdue: { amountPaise: 5_000, count: 1, oldestDaysLate: 21 },
      notDueYet: { amountPaise: 0, count: 0 },
      drafts: { amountPaise: 3_000, count: 1 },
      paidLast30Days: { amountPaise: 2_000, count: 1 },
    });
  });

  it("a date range narrows overdue/not-due/drafts but not the paid-in-30-days tile", async () => {
    const w = fixture();
    const res = await w.app.inject({ method: "GET", url: "/invoices/summary?fromDate=2025-10-02&toDate=2025-10-02" });
    const body = res.json() as Summary;
    expect(body.overdue.count).toBe(0);
    expect(body.notDueYet).toEqual({ amountPaise: 100_000, count: 1 });
    expect(body.drafts.count).toBe(0);
    expect(body.paidLast30Days).toEqual({ amountPaise: 55_000, count: 2 });
  });

  it("settlement discount settles the invoice but is not money received", async () => {
    const w = world();
    const id = w.make({ paise: 100_000, date: "2025-10-10", due: "2025-10-20" });
    w.repository.recordPayment(id, 95_000, "2025-10-12", {}, { remainder: "DISCOUNT" });
    const body = (await w.app.inject({ method: "GET", url: "/invoices/summary" })).json() as Summary;
    expect(body.overdue.count).toBe(0);
    expect(body.paidLast30Days).toEqual({ amountPaise: 95_000, count: 1 });
  });

  it("quotations and cancelled invoices are not counted; a cancelled payment is not received", async () => {
    const w = world();
    const q = w.make({ paise: 9_000, date: "2025-10-10", finalize: false });
    w.repository.db.prepare("UPDATE invoices SET status = 'QUOTATION' WHERE id = ?").run(q);
    const c = w.make({ paise: 8_000, date: "2025-10-10", due: "2025-10-12" });
    w.repository.cancelInvoice(c);
    const p = w.make({ paise: 6_000, date: "2025-10-10", due: "2025-11-30" });
    const payment = w.repository.recordPayment(p, 6_000, "2025-10-12");
    w.repository.cancelPayment(payment.id);
    const body = (await w.app.inject({ method: "GET", url: "/invoices/summary" })).json() as Summary;
    expect(body.drafts).toEqual({ amountPaise: 0, count: 0 });
    expect(body.overdue.count).toBe(0);
    expect(body.notDueYet).toEqual({ amountPaise: 6_000, count: 1 });
    expect(body.paidLast30Days).toEqual({ amountPaise: 0, count: 0 });
  });

  it("an unknown query key or a bad date -> 400", async () => {
    const w = fixture();
    expect((await w.app.inject({ method: "GET", url: "/invoices/summary?bogus=1" })).statusCode).toBe(400);
    expect((await w.app.inject({ method: "GET", url: "/invoices/summary?fromDate=31-10-2025" })).statusCode).toBe(400);
  });

  it("/invoices/summary is not treated as an invoice id", async () => {
    const w = fixture();
    const res = await w.app.inject({ method: "GET", url: "/invoices/summary" });
    expect(res.statusCode).toBe(200);
    expect((res.json() as Summary).today).toBe("2025-10-31");
  });
});

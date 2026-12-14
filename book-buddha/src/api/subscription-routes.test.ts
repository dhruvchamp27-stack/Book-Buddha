import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApi } from "./server.js";
import { AccountingRepository } from "../database/repository.js";
import { createVoucher } from "../banking/vouchers.js";

/**
 * Task 8: the magazine-subscription routes. The Sunrise story runs entirely through HTTP:
 * Magazine A, monthly, 1 copy, Apr 2026 - Mar 2027, Rs 100 rising to Rs 120 from 1 Oct.
 */
let today = "2026-04-01";
let repo: AccountingRepository;
let app: ReturnType<typeof buildApi>;
let ids: { companyId: string; businessId: string; customerId: string; otherCustomerId: string; itemId: string };

const call = async (method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", url: string, payload?: object) => {
  const r = await app.inject({ method, url, ...(payload === undefined ? {} : { payload }) });
  const type = String(r.headers["content-type"] ?? "");
  return { status: r.statusCode, body: type.includes("json") ? (r.json() as any) : undefined, raw: r };
};

beforeEach(async () => {
  today = "2026-04-01";
  repo = new AccountingRepository(":memory:", { today: () => today });
  app = buildApi(repo, { __unsafeDisableAuthForTests: true });
  await app.ready();
  const companyId = (await call("POST", "/companies", { name: "Sunrise Co" })).body.id;
  const businessId = (await call("POST", "/businesses", { companyId, name: "Sunrise Books" })).body.id;
  const customerId = (await call("POST", "/customers", { companyId, name: "Sunrise School" })).body.id;
  const otherCustomerId = (await call("POST", "/customers", { companyId, name: "Other School" })).body.id;
  const item = await call("POST", "/items", { companyId, name: "Magazine A", unit: "copy", sellingPricePaise: 10000, issueFrequency: "MONTHLY" });
  expect(item.status).toBe(201);
  ids = { companyId, businessId, customerId, otherCustomerId, itemId: item.body.id };
  expect((await call("POST", `/items/${ids.itemId}/prices`, { pricePaise: 10000, effectiveFrom: "2026-04-01" })).status).toBe(201);
  expect((await call("POST", `/items/${ids.itemId}/prices`, { pricePaise: 12000, effectiveFrom: "2026-10-01" })).status).toBe(201);
});
afterEach(async () => {
  await app.close();
  repo.close();
});

const subscriptionBody = (over: Record<string, unknown> = {}) => ({
  businessId: ids.businessId, customerId: ids.customerId, paymentAccount: "RECEIVABLES", invoiceDate: "2026-04-01",
  subscriptionFrom: "2026-04-01", subscriptionTo: "2027-03-31",
  lines: [{ itemId: ids.itemId, description: "Magazine A", copiesPerIssue: 1 }],
  ...over,
});

async function issueSubscription(over: Record<string, unknown> = {}): Promise<{ id: string; lineId: number }> {
  const created = await call("POST", "/invoices", subscriptionBody(over));
  expect(created.status).toBe(201);
  const fin = await call("POST", `/invoices/${created.body.id}/finalize`, {});
  expect(fin.status).toBe(200);
  const saved = (await call("GET", `/invoices/${created.body.id}`)).body;
  return { id: created.body.id, lineId: saved.lines[0].id };
}

async function deliver(invoiceId: string, date: string, customerId = ids.customerId): Promise<string> {
  today = date;
  const c = await call("POST", "/challans", { businessId: ids.businessId, customerId, invoiceId, challanDate: date });
  expect(c.status).toBe(201);
  expect((await call("POST", `/challans/${c.body.id}/finalize`, {})).status).toBe(200);
  return c.body.id;
}

async function deliverYear(invoiceId: string): Promise<string[]> {
  const out: string[] = [];
  for (const m of [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3]) {
    out.push(await deliver(invoiceId, `${m >= 4 ? 2026 : 2027}-${String(m).padStart(2, "0")}-01`));
  }
  return out;
}

const report = async (query: string) => (await call("GET", `/reports/subscription-reconciliation?${query}`));

describe("item prices and line defaults", () => {
  it("lists, adds and removes dated prices; the item carries its frequency and current price", async () => {
    const list = await call("GET", `/items/${ids.itemId}/prices`);
    expect(list.status).toBe(200);
    expect(list.body.map((p: any) => [p.effectiveFrom, p.pricePaise])).toEqual([["2026-10-01", 12000], ["2026-04-01", 10000]]);
    const added = await call("POST", `/items/${ids.itemId}/prices`, { pricePaise: 13000, effectiveFrom: "2027-01-01" });
    expect(added.status).toBe(201);
    expect(added.body).toMatchObject({ frozenChallans: 0 });
    expect((await call("DELETE", `/items/${ids.itemId}/prices/${added.body.id}`)).status).toBe(200);
    expect((await call("GET", `/items/${ids.itemId}/prices`)).body).toHaveLength(2);
    const items = (await call("GET", `/items?companyId=${ids.companyId}`)).body as any[];
    expect(items.find((i) => i.id === ids.itemId)).toMatchObject({ issueFrequency: "MONTHLY", currentPricePaise: 10000 });
  });

  it("item routes accept and change the issue frequency; a bad one is a 400 in the standard error format", async () => {
    expect((await call("PATCH", `/items/${ids.itemId}`, { issueFrequency: "WEEKLY" })).status).toBe(200);
    const items = (await call("GET", `/items?companyId=${ids.companyId}`)).body as any[];
    expect(items.find((i) => i.id === ids.itemId).issueFrequency).toBe("WEEKLY");
    const bad = await call("PATCH", `/items/${ids.itemId}`, { issueFrequency: "DAILY" });
    expect(bad.status).toBe(400);
    expect(bad.body).toMatchObject({ code: "VALIDATION" });
    expect(typeof bad.body.error).toBe("string");
  });

  it("bad price input is a 400 (DEF-1)", async () => {
    const r = await call("POST", `/items/${ids.itemId}/prices`, { pricePaise: -5, effectiveFrom: "2026-04-01" });
    expect(r.status).toBe(400);
    expect(r.body).toMatchObject({ code: "VALIDATION" });
    const dup = await call("POST", `/items/${ids.itemId}/prices`, { pricePaise: 5, effectiveFrom: "2026-04-01" });
    expect(dup.status).toBe(400);
  });

  it("GET /subscription-line-defaults gives issues 12 and the rate on the start date", async () => {
    const r = await call("GET", `/subscription-line-defaults?itemId=${ids.itemId}&from=2026-04-01&to=2027-03-31`);
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ frequency: "MONTHLY", issues: 12, ratePaise: 10000 });
    const bad = await call("GET", `/subscription-line-defaults?itemId=${ids.itemId}&from=2027-03-31&to=2026-04-01`);
    expect(bad.status).toBe(400);
    expect(bad.body.code).toBe("VALIDATION");
    expect((await call("GET", `/subscription-line-defaults?itemId=${ids.itemId}`)).status).toBe(400);
  });
});

describe("the Sunrise flow through HTTP", () => {
  it("12 deliveries then the report says Rs 120 to collect; a +12000 settlement invoice settles it", async () => {
    const inv = await issueSubscription();
    const saved = (await call("GET", `/invoices/${inv.id}`)).body;
    expect(saved.subscriptionFrom).toBe("2026-04-01");
    expect(saved.lines[0]).toMatchObject({ copiesPerIssue: 1, issues: 12, quantity: 12, unitPricePaise: 10000 });

    const challans = await deliverYear(inv.id);
    const first = (await call("GET", `/challans/${challans[0]}`)).body;
    expect(first).toMatchObject({ status: "FINALIZED", number: "CH-001/26-27", challanDate: "2026-04-01" });
    expect(first.lines[0]).toMatchObject({ copies: 1, ratePaise: 10000 });

    const sub = await call("GET", `/invoices/${inv.id}/subscription`);
    expect(sub.body).toHaveLength(1);
    expect(sub.body[0]).toMatchObject({ invoiceLineId: inv.lineId, itemId: ids.itemId, itemName: "Magazine A", ordered: 12, delivered: 12, pending: 0 });
    expect(sub.body[0].challans).toHaveLength(12);
    expect(sub.body[0].challans[0]).toEqual({ id: challans[0], number: "CH-001/26-27", challanDate: "2026-04-01", copies: 1, status: "FINALIZED" });

    const rep = await report("asOf=2027-03-31");
    expect(rep.status).toBe(200);
    expect(rep.body).toHaveLength(1);
    expect(rep.body[0]).toMatchObject({
      invoiceLineId: inv.lineId, customerName: "Sunrise School", itemName: "Magazine A", ordered: 12, delivered: 12,
      prepaidPaise: 120000, deliveredValuePaise: 132000, priceEffectPaise: 12000, settledPaise: 0, balancePaise: -12000,
      toCollectOrPayBackPaise: -12000,
    });

    // The open lines of the customer, for the settlement picker.
    const lines = await call("GET", `/subscription-lines?customerId=${ids.customerId}`);
    expect(lines.status).toBe(200);
    expect(lines.body).toEqual([expect.objectContaining({
      invoiceLineId: inv.lineId, invoiceId: inv.id, invoiceNumber: saved.number, itemName: "Magazine A",
      toCollectOrPayBackPaise: -12000, balancePaise: -12000,
    })]);
    expect((await call("GET", `/subscription-lines?customerId=${ids.otherCustomerId}`)).body).toEqual([]);

    // Collect the 12000 on a later invoice (a settlement-only invoice).
    const settle = await call("POST", "/invoices", {
      businessId: ids.businessId, customerId: ids.customerId, paymentAccount: "RECEIVABLES", invoiceDate: "2027-03-31",
      lines: [], subscriptionSettlements: [{ invoiceLineId: inv.lineId, amountPaise: 12000 }],
    });
    expect(settle.status).toBe(201);
    today = "2027-03-31";
    const preview = await call("POST", "/invoices/preview", {
      businessId: ids.businessId, customerId: ids.customerId, paymentAccount: "RECEIVABLES", invoiceDate: "2027-03-31",
      lines: [], subscriptionSettlements: [{ invoiceLineId: inv.lineId, amountPaise: 12000 }],
    });
    expect(preview.body).toMatchObject({ totalPaise: 12000 });
    expect((await call("POST", `/invoices/${settle.body.id}/finalize`, {})).status).toBe(200);

    const after = await report("asOf=2027-03-31");
    expect(after.body[0]).toMatchObject({ settledPaise: 12000, balancePaise: 0, toCollectOrPayBackPaise: 0 });
    expect((await report("asOf=2027-03-31&status=SETTLED")).body).toHaveLength(1);
    expect((await report("asOf=2027-03-31&status=OPEN")).body).toEqual([]);
    expect((await call("GET", `/subscription-lines?customerId=${ids.customerId}`)).body).toEqual([]);
  });

  it("an invoice update keeps the subscription fields and settlements (PUT)", async () => {
    const draft = await call("POST", "/invoices", subscriptionBody());
    expect(draft.status).toBe(201);
    const put = await call("PUT", `/invoices/${draft.body.id}`, subscriptionBody({ subscriptionTo: "2026-09-30", lines: [{ itemId: ids.itemId, description: "Magazine A", copiesPerIssue: 2 }] }));
    expect(put.status).toBe(200);
    expect(put.body).toMatchObject({ subscriptionTo: "2026-09-30" });
    expect(put.body.lines[0]).toMatchObject({ copiesPerIssue: 2, issues: 6, quantity: 12 });
  });

  it("a subscription invoice preview works out issues, quantity and rate", async () => {
    const r = await call("POST", "/invoices/preview", subscriptionBody());
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ subtotalPaise: 120000, totalPaise: 120000 });
    expect(r.body.lines[0]).toMatchObject({ amountPaise: 120000 });
  });
});

describe("challan routes", () => {
  it("refuses a client number on create and update (400, DEF-1)", async () => {
    const inv = await issueSubscription();
    const body = { businessId: ids.businessId, customerId: ids.customerId, invoiceId: inv.id, challanDate: "2026-04-01" };
    const refused = await call("POST", "/challans", { ...body, number: "CH-999/26-27" });
    expect(refused.status).toBe(400);
    expect(refused.body).toMatchObject({ code: "VALIDATION", error: "The app numbers this document; leave the number out." });
    const ok = await call("POST", "/challans", body);
    expect(ok.status).toBe(201);
    expect(ok.body.number).toBe("CH-001/26-27");
    const upd = await call("PUT", `/challans/${ok.body.id}`, { challanDate: "2026-04-02", number: "X" });
    expect(upd.status).toBe(400);
    expect(upd.body.code).toBe("VALIDATION");
  });

  it("bad input is a 400 in the standard format: missing fields, a bad date, a non-subscription invoice, an unknown challan", async () => {
    const inv = await issueSubscription();
    const missing = await call("POST", "/challans", { businessId: ids.businessId });
    expect(missing.status).toBe(400);
    expect(missing.body).toMatchObject({ code: "VALIDATION" });
    expect(missing.body.issues.length).toBeGreaterThan(0);
    const badDate = await call("POST", "/challans", { businessId: ids.businessId, customerId: ids.customerId, invoiceId: inv.id, challanDate: "01/04/2026" });
    expect(badDate.status).toBe(400);
    const plain = await call("POST", "/invoices", { businessId: ids.businessId, customerId: ids.customerId, paymentAccount: "RECEIVABLES", invoiceDate: "2026-04-01", lines: [{ description: "Book", quantity: 1, unitPricePaise: 100 }] });
    await call("POST", `/invoices/${plain.body.id}/finalize`, {});
    const notSub = await call("POST", "/challans", { businessId: ids.businessId, customerId: ids.customerId, invoiceId: plain.body.id, challanDate: "2026-04-01" });
    expect(notSub.status).toBe(400);
    expect(notSub.body.code).toBe("VALIDATION");
    expect((await call("GET", "/challans/nope")).status).toBe(404);
    expect((await call("GET", "/challans?status=BOGUS")).status).toBe(400);
  });

  it("edits a draft, lists with filters, finalizes (back-dating flag accepted) and cancels only with a reason", async () => {
    const inv = await issueSubscription();
    today = "2026-05-01";
    const c = await call("POST", "/challans", { businessId: ids.businessId, customerId: ids.customerId, invoiceId: inv.id, challanDate: "2026-05-01", notes: "first" });
    expect(c.body.status).toBe("DRAFT");
    const upd = await call("PUT", `/challans/${c.body.id}`, { challanDate: "2026-05-02", notes: "moved", lines: [{ invoiceLineId: inv.lineId, copies: 2 }] });
    expect(upd.status).toBe(200);
    expect(upd.body).toMatchObject({ challanDate: "2026-05-02", notes: "moved" });
    expect(upd.body.lines[0]).toMatchObject({ copies: 2, invoiceLineId: inv.lineId });

    const fin = await call("POST", `/challans/${c.body.id}/finalize`, { confirmBackdatedMonth: true });
    expect(fin.status).toBe(200);
    expect(fin.body.status).toBe("FINALIZED");
    expect((await call("PUT", `/challans/${c.body.id}`, { notes: "late" })).status).toBe(400);

    expect((await call("GET", `/challans?invoiceId=${inv.id}`)).body.map((x: any) => x.id)).toEqual([c.body.id]);
    expect((await call("GET", `/challans?invoiceLineId=${inv.lineId}`)).body.map((x: any) => x.id)).toEqual([c.body.id]);
    expect((await call("GET", `/challans?invoiceLineId=${inv.lineId + 999}`)).body).toEqual([]);
    expect((await call("GET", `/challans?customerId=${ids.otherCustomerId}`)).body).toEqual([]);
    expect((await call("GET", "/challans?status=FINALIZED")).body).toHaveLength(1);
    expect((await call("GET", "/challans?status=DRAFT")).body).toHaveLength(0);

    const sub = (await call("GET", `/invoices/${inv.id}/subscription`)).body[0];
    expect(sub).toMatchObject({ ordered: 12, delivered: 2, pending: 10 });

    const noReason = await call("POST", `/challans/${c.body.id}/cancel`, {});
    expect(noReason.status).toBe(400);
    expect(noReason.body.code).toBe("VALIDATION");
    const cancel = await call("POST", `/challans/${c.body.id}/cancel`, { reason: "Sent to the wrong school" });
    expect(cancel.status).toBe(200);
    expect(cancel.body).toMatchObject({ status: "CANCELLED", cancelReason: "Sent to the wrong school" });
    expect((await call("GET", `/invoices/${inv.id}/subscription`)).body[0]).toMatchObject({ delivered: 0, pending: 12 });
  });
});

describe("credit-note settlement through HTTP", () => {
  it("a settlement-only credit note previews, saves, finalizes and lowers the line's balance", async () => {
    const inv = await issueSubscription();
    const body = { invoiceId: inv.id, reason: "Part refund", lines: [], subscriptionSettlements: [{ invoiceLineId: inv.lineId, amountPaise: 5000 }] };
    const preview = await call("POST", "/credit-notes/preview", body);
    expect(preview.status).toBe(200);
    expect(preview.body).toMatchObject({ subtotalPaise: 5000, totalPaise: 5000 });
    const note = await call("POST", "/credit-notes", body);
    expect(note.status).toBe(201);
    const stored = await call("GET", `/credit-notes/${note.body.id}`);
    const original = (await call("GET", `/invoices/${inv.id}`)).body;
    expect(stored.body.subscriptionSettlements).toEqual([{ invoiceLineId: inv.lineId, amountPaise: 5000, invoiceNumber: original.number, itemName: "Magazine A" }]);
    expect((await call("POST", `/credit-notes/${note.body.id}/finalize`, {})).status).toBe(200);
    const row = (await report("asOf=2026-04-01")).body[0];
    expect(row).toMatchObject({ prepaidPaise: 120000, settledPaise: -5000, balancePaise: 115000 });
    const bad = await call("POST", "/credit-notes", { ...body, subscriptionSettlements: [{ invoiceLineId: inv.lineId, amountPaise: -5000 }] });
    expect(bad.status).toBe(400);
    expect(bad.body.code).toBe("VALIDATION");
  });
});

describe("settlement labels on the invoice read", () => {
  it("GET /invoices/:id gives each settlement the settled line's invoice number and magazine name", async () => {
    const inv = await issueSubscription();
    const original = (await call("GET", `/invoices/${inv.id}`)).body;
    const settle = await call("POST", "/invoices", {
      businessId: ids.businessId, customerId: ids.customerId, paymentAccount: "RECEIVABLES", invoiceDate: "2026-04-01",
      lines: [], subscriptionSettlements: [{ invoiceLineId: inv.lineId, amountPaise: -6000 }],
    });
    expect(settle.status).toBe(201);
    const read = await call("GET", `/invoices/${settle.body.id}`);
    expect(read.body.subscriptionSettlements).toEqual([{ invoiceLineId: inv.lineId, amountPaise: -6000, invoiceNumber: original.number, itemName: "Magazine A" }]);
  });
});

describe("reports and exports", () => {
  it("the report refuses unknown or malformed filters (400, DEF-1) and defaults asOf to today", async () => {
    expect((await report("asOf=31-03-2027")).status).toBe(400);
    expect((await report("asOf=2027-03-31&status=WHATEVER")).status).toBe(400);
    expect((await report("colour=red")).status).toBe(400);
    const inv = await issueSubscription();
    await deliver(inv.id, "2026-04-01");
    const rows = (await report("")).body;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ delivered: 1 });
    expect((await report(`itemId=${ids.itemId}&customerId=${ids.customerId}&businessId=${ids.businessId}`)).body).toHaveLength(1);
    expect((await report(`customerId=${ids.otherCustomerId}`)).body).toEqual([]);
  });

  it("the subscription-reconciliation dataset is a PDF, an xlsx and a CSV with rupee figures", async () => {
    const inv = await issueSubscription();
    await deliverYear(inv.id);
    const pdf = await call("GET", "/exports/subscription-reconciliation?format=pdf&asAtDate=2027-03-31");
    expect(pdf.status).toBe(200);
    expect(String(pdf.raw.headers["content-type"])).toContain("application/pdf");
    expect(pdf.raw.rawPayload.subarray(0, 4).toString("latin1")).toBe("%PDF");
    const xlsx = await call("GET", "/exports/subscription-reconciliation?format=xlsx&asAtDate=2027-03-31");
    expect(xlsx.status).toBe(200);
    expect(String(xlsx.raw.headers["content-type"])).toContain("spreadsheetml");
    expect(xlsx.raw.rawPayload.subarray(0, 2).toString("latin1")).toBe("PK");
    const csv = await call("GET", `/exports/subscription-reconciliation?format=csv&asAtDate=2027-03-31&customerId=${ids.customerId}&status=OPEN`);
    expect(csv.status).toBe(200);
    const text = csv.raw.body;
    expect(text).toContain("Sunrise School");
    expect(text).toContain("-120.00");
    expect(text).toMatch(/Total/);
    expect((await call("GET", "/exports/subscription-reconciliation?format=csv&status=NOPE")).status).toBe(400);
    expect((await call("GET", "/exports/trial-balance?format=csv&status=OPEN")).status).toBe(400);
  });

  it("S55-9 C1: a voucher to Unearned Revenue shows as 'Not linked to a subscription' in the report and exports, but not in the settlement picker", async () => {
    const inv = await issueSubscription();
    createVoucher(repo.db, { kind: "RECEIPT", businessId: ids.businessId, date: "2026-04-01", moneyAccount: "CASH", lines: [{ account: "UNEARNED_REVENUE", amountPaise: 70000 }] });
    const rows = (await report(`asOf=2026-04-01&businessId=${ids.businessId}`)).body as any[];
    expect(rows).toHaveLength(2);
    expect(rows.find((r) => r.unlinked)).toMatchObject({ customerName: "Not linked to a subscription", balancePaise: 70000, invoiceLineId: null });
    expect(rows.reduce((s, r) => s + r.balancePaise, 0)).toBe(120000 + 70000);
    expect((await report(`asOf=2026-04-01&customerId=${ids.customerId}`)).body.some((r: any) => r.unlinked)).toBe(false);
    const lines = (await call("GET", `/subscription-lines?customerId=${ids.customerId}`)).body as any[];
    expect(lines.map((l) => l.invoiceLineId)).toEqual([inv.lineId]);
    const csv = (await call("GET", `/exports/subscription-reconciliation?format=csv&asAtDate=2026-04-01`)).raw.body;
    expect(csv).toContain("Not linked to a subscription");
    expect(csv).toContain("700.00");
    expect(csv).toContain("1,900.00".replace(",", "")); // total balance 1200.00 + 700.00
  });

  it("I4: finalising a challan on or before the opening date answers CONFIRMATION_REQUIRED (BEFORE_OPENING); the flag posts it", async () => {
    const inv = await issueSubscription();
    const c = await call("POST", "/challans", { businessId: ids.businessId, customerId: ids.customerId, invoiceId: inv.id, challanDate: "2026-04-01" });
    expect(c.status).toBe(201);
    repo.saveOpeningBalances({
      id: "ob-1", businessId: ids.businessId, asAt: "2026-04-01", confirmOpeningOverlap: true,
      lines: [{ account: "CASH", debitPaise: 1000, creditPaise: 0 }, { account: "CAPITAL", debitPaise: 0, creditPaise: 1000 }],
    });
    const refused = await call("POST", `/challans/${c.body.id}/finalize`, {});
    expect(refused.status).toBe(400);
    expect(refused.body).toMatchObject({ code: "CONFIRMATION_REQUIRED", details: { needs: ["BEFORE_OPENING"] } });
    expect((await call("POST", `/challans/${c.body.id}/finalize`, { confirmBeforeOpening: true })).status).toBe(200);
  });

  it("M3: a discount or extra charge on a subscription invoice gets the subscription message, not the subtotal one", async () => {
    const discount = await call("POST", "/invoices", subscriptionBody({ discountPaise: 500 }));
    expect(discount.status).toBe(400);
    expect(discount.body.error).toBe("A subscription invoice cannot carry a discount.");
    const extra = await call("POST", "/invoices", subscriptionBody({ extraChargePaise: 500 }));
    expect(extra.status).toBe(400);
    expect(extra.body.error).toBe("A subscription invoice cannot carry an extra charge.");
    // An ordinary invoice keeps its own rule.
    const plain = await call("POST", "/invoices", { businessId: ids.businessId, customerId: ids.customerId, paymentAccount: "RECEIVABLES", invoiceDate: "2026-04-01", discountPaise: 99999,
      lines: [{ description: "Book", quantity: 1, unitPricePaise: 1000 }] });
    expect(plain.status).toBe(400);
    expect(JSON.stringify(plain.body)).toContain("Discount cannot exceed the invoice subtotal.");
  });
});

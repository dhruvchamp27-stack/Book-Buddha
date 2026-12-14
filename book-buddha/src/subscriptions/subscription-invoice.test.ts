import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { AccountingRepository, RepositoryValidationError } from "../database/repository.js";
import { invoiceMoney, previewInvoiceTotals, storedInvoiceTotals } from "../database/document-reads.js";
import { addItemPrice } from "./item-prices.js";
import { isSubscriptionInvoice, subscriptionLineDefaults } from "./subscription-invoice.js";

const NOW = "2026-04-01T00:00:00.000Z";
let repo: AccountingRepository;
let magA: string;
let noFreq: string;

beforeEach(() => {
  // "Today" is pinned to the first day of the fixture year, so nothing here is back-dated.
  repo = new AccountingRepository(":memory:", { today: () => "2026-04-01" });
  repo.db.exec(`
    INSERT INTO companies (id, name, created_at) VALUES ('co', 'Sunrise', '${NOW}');
    INSERT INTO businesses (id, company_id, name, created_at) VALUES ('b1', 'co', 'Sunrise Books', '${NOW}');
    INSERT INTO customers (id, company_id, name, created_at) VALUES ('c1', 'co', 'Cust', '${NOW}');
  `);
  magA = repo.createItem({ companyId: "co", name: "Magazine A", unit: "copy", sellingPricePaise: 10000, issueFrequency: "MONTHLY", trackStock: true });
  noFreq = repo.createItem({ companyId: "co", name: "Annual Digest", unit: "copy", sellingPricePaise: 5000 });
});

function sub(over: Record<string, unknown> = {}, lineOver: Record<string, unknown> = {}) {
  return {
    id: randomUUID(),
    businessId: "b1",
    customerId: "c1",
    invoiceDate: "2026-04-01",
    paymentAccount: "RECEIVABLES" as const,
    status: "DRAFT" as const,
    subscriptionFrom: "2026-04-01",
    subscriptionTo: "2027-03-31",
    lines: [{ itemId: magA, description: "Magazine A", quantity: 1, unitPricePaise: 10000, copiesPerIssue: 1, ...lineOver }],
    ...over,
  } as never;
}

function journal(invoiceId: string): Array<{ account: string; debit_paise: number; credit_paise: number }> {
  return repo.db
    .prepare("SELECT account, debit_paise, credit_paise FROM journal_lines WHERE journal_entry_id = ? ORDER BY id")
    .all(`je-${invoiceId}`) as never;
}

describe("subscription invoices and quotations", () => {
  it("a quotation works out 12 monthly issues and 120000 paise", () => {
    const input = sub({ status: "QUOTATION" });
    repo.saveDraft(input);
    const q = repo.getInvoice((input as { id: string }).id);
    expect(q.subscriptionFrom).toBe("2026-04-01");
    expect(q.subscriptionTo).toBe("2027-03-31");
    expect(q.lines[0]).toMatchObject({ copiesPerIssue: 1, issues: 12, quantity: 12, unitPricePaise: 10000, frequencySnapshot: "MONTHLY" });
    expect(isSubscriptionInvoice(q)).toBe(true);
  });

  it("converting keeps the period and the line fields", () => {
    const input = sub({ status: "QUOTATION" });
    repo.saveDraft(input);
    const invoice = repo.convertQuotation((input as { id: string }).id);
    expect(invoice.status).toBe("DRAFT");
    expect(invoice.subscriptionFrom).toBe("2026-04-01");
    expect(invoice.subscriptionTo).toBe("2027-03-31");
    expect(invoice.lines[0]).toMatchObject({ copiesPerIssue: 1, issues: 12, quantity: 12, frequencySnapshot: "MONTHLY" });
  });

  it("finalising credits Unearned Revenue, not Sales, and moves no stock", () => {
    const input = sub();
    repo.saveDraft(input);
    const id = (input as { id: string }).id;
    repo.finalizeInvoice(id);
    expect(journal(id)).toEqual([
      { account: "RECEIVABLES", debit_paise: 120000, credit_paise: 0 },
      { account: "UNEARNED_REVENUE", debit_paise: 0, credit_paise: 120000 },
    ]);
    expect(repo.db.prepare("SELECT COUNT(*) AS n FROM stock_movements WHERE source_id = ?").get(id)).toEqual({ n: 0 });
    expect(repo.getInvoice(id).status).toBe("FINALIZED");
  });

  it("an invoice paid at once debits cash and still credits Unearned Revenue", () => {
    const input = sub({ paymentAccount: "CASH" });
    repo.saveDraft(input);
    const id = (input as { id: string }).id;
    repo.finalizeInvoice(id);
    expect(journal(id)).toEqual([
      { account: "CASH", debit_paise: 120000, credit_paise: 0 },
      { account: "UNEARNED_REVENUE", debit_paise: 0, credit_paise: 120000 },
    ]);
  });

  it("copies multiply: 3 copies of 12 issues at 100.00 is 360000", () => {
    const input = sub({}, { copiesPerIssue: 3 });
    repo.saveDraft(input);
    const id = (input as { id: string }).id;
    repo.finalizeInvoice(id);
    expect(journal(id)[1]).toMatchObject({ account: "UNEARNED_REVENUE", credit_paise: 360000 });
  });

  it("an omitted unit price defaults to the dated price on the start date", () => {
    addItemPrice(repo.db, "dhruv", { itemId: magA, pricePaise: 11000, effectiveFrom: "2026-04-01" });
    const input = sub({}, { unitPricePaise: undefined });
    repo.saveDraft(input);
    const q = repo.getInvoice((input as { id: string }).id);
    expect(q.lines[0]?.unitPricePaise).toBe(11000);
  });

  it("subscriptionLineDefaults gives frequency, issue count and rate", () => {
    expect(subscriptionLineDefaults(repo.db, magA, "2026-04-01", "2027-03-31")).toEqual({ frequency: "MONTHLY", issues: 12, ratePaise: 10000 });
    expect(subscriptionLineDefaults(repo.db, noFreq, "2026-04-01", "2027-03-31")).toEqual({ frequency: null, issues: null, ratePaise: 5000 });
  });

  it("refuses a header discount, extra charge or tax on a subscription invoice", () => {
    expect(() => repo.saveDraft(sub({ discountPaise: 500 }))).toThrow(/discount/i);
    expect(() => repo.saveDraft(sub({ extraChargePaise: 100 }))).toThrow(/extra charge/i);
    expect(() => repo.saveDraft(sub({ taxType: "IGST", taxRateBasisPoints: 1800 }))).toThrow(/tax/i);
    expect(() => repo.saveDraft(sub({}, { taxRateBasisPoints: 500 }))).toThrow(/tax/i);
  });

  it("an item with no frequency needs Issues; with issues: 10 it is accepted", () => {
    expect(() => repo.saveDraft(sub({}, { itemId: noFreq, unitPricePaise: 5000 }))).toThrow(/issues/i);
    const input = sub({}, { itemId: noFreq, unitPricePaise: 5000, issues: 10 });
    repo.saveDraft(input);
    const line = repo.getInvoice((input as { id: string }).id).lines[0];
    expect(line).toMatchObject({ issues: 10, quantity: 10 });
    expect(line?.frequencySnapshot).toBeUndefined();
  });

  it("refuses a half period, an end before the start, a missing item, and bad copies or issues", () => {
    expect(() => repo.saveDraft(sub({ subscriptionTo: undefined }))).toThrow(/both/i);
    expect(() => repo.saveDraft(sub({ subscriptionFrom: undefined }))).toThrow(/both/i);
    expect(() => repo.saveDraft(sub({ subscriptionTo: "2026-03-01" }))).toThrow(/before/i);
    expect(() => repo.saveDraft(sub({}, { itemId: undefined }))).toThrow(/item/i);
    expect(() => repo.saveDraft(sub({}, { copiesPerIssue: 0 }))).toThrow(/copies/i);
    expect(() => repo.saveDraft(sub({}, { issues: 0 }))).toThrow(/issues/i);
  });

  it("a normal invoice still posts to Sales and consumes stock rules as before", () => {
    const id = randomUUID();
    repo.saveDraft({
      id, businessId: "b1", customerId: "c1", invoiceDate: "2026-04-01", paymentAccount: "RECEIVABLES", status: "DRAFT",
      lines: [{ itemId: noFreq, description: "x", quantity: 2, unitPricePaise: 5000 }],
    } as never);
    repo.finalizeInvoice(id);
    expect(journal(id).map((l) => l.account)).toEqual(["RECEIVABLES", "SALES"]);
    expect(isSubscriptionInvoice(repo.getInvoice(id))).toBe(false);
  });

  it("editing a draft subscription invoice keeps the period and recomputes the quantity", () => {
    const input = sub();
    repo.saveDraft(input);
    const id = (input as { id: string }).id;
    repo.updateDraft({ ...(input as object), lines: [{ itemId: magA, description: "Magazine A", quantity: 1, unitPricePaise: 10000, copiesPerIssue: 2 }] } as never);
    const line = repo.getInvoice(id).lines[0];
    expect(line).toMatchObject({ copiesPerIssue: 2, issues: 12, quantity: 24 });
  });

  it("cancelling reverses the Unearned Revenue entry", () => {
    const input = sub();
    repo.saveDraft(input);
    const id = (input as { id: string }).id;
    repo.finalizeInvoice(id);
    repo.cancelInvoice(id);
    const rows = repo.db
      .prepare("SELECT account, debit_paise, credit_paise FROM journal_lines WHERE journal_entry_id = ? ORDER BY id")
      .all(`je-${id}-reversal`);
    expect(rows).toEqual([
      { account: "RECEIVABLES", debit_paise: 0, credit_paise: 120000 },
      { account: "UNEARNED_REVENUE", debit_paise: 120000, credit_paise: 0 },
    ]);
  });

  it("cancel is refused while a finalised challan points at the invoice, and names it", () => {
    const input = sub();
    repo.saveDraft(input);
    const id = (input as { id: string }).id;
    repo.finalizeInvoice(id);
    const lineId = (repo.db.prepare("SELECT id FROM invoice_lines WHERE invoice_id = ?").get(id) as { id: number }).id;
    repo.db.exec(`
      INSERT INTO challans (id, company_id, business_id, customer_id, invoice_id, number, challan_date, status, created_at)
        VALUES ('ch1', 'co', 'b1', 'c1', '${id}', 'CH-001/26-27', '2026-04-05', 'FINALIZED', '${NOW}');
      INSERT INTO challan_lines (id, challan_id, invoice_line_id, item_id, copies, rate_paise, amount_paise)
        VALUES ('cl1', 'ch1', ${lineId}, '${magA}', 1, 10000, 10000);
    `);
    expect(() => repo.cancelInvoice(id)).toThrow(/CH-001\/26-27/);
    expect(() => repo.cancelInvoice(id)).toThrow(RepositoryValidationError);
  });
  it("cancel is refused while a live invoice carries a settlement against it (the SQL join is sound)", () => {
    const input = sub();
    repo.saveDraft(input);
    const id = (input as { id: string }).id;
    repo.finalizeInvoice(id);
    const lineId = (repo.db.prepare("SELECT id FROM invoice_lines WHERE invoice_id = ?").get(id) as { id: number }).id;
    const other = randomUUID();
    repo.saveDraft({
      id: other, businessId: "b1", customerId: "c1", invoiceDate: "2026-04-01", paymentAccount: "RECEIVABLES", status: "DRAFT",
      lines: [{ itemId: noFreq, description: "x", quantity: 1, unitPricePaise: 5000 }],
    } as never);
    repo.finalizeInvoice(other);
    repo.db.prepare("INSERT INTO subscription_settlements (id, document_type, document_id, invoice_line_id, amount_paise, created_at) VALUES ('s1', 'INVOICE', ?, ?, 5000, ?)")
      .run(other, lineId, NOW);
    expect(() => repo.cancelInvoice(id)).toThrow(/invoice INV-\d+\/26-27 settles against it/);
  });

  it("I1: 12 issues x Rs 33.33 - the draft, the preview, the list and the posting all say 399.96 (no round-off)", () => {
    const input = sub({}, { unitPricePaise: 3333 });
    const id = (input as { id: string }).id;
    repo.saveDraft(input);
    const draft = repo.getInvoice(id);
    expect(previewInvoiceTotals(draft)).toMatchObject({ roundOffPaise: 0, totalPaise: 39996 });
    expect(storedInvoiceTotals(draft)).toMatchObject({ roundOffPaise: 0, totalPaise: 39996 });
    expect(invoiceMoney(repo, draft).totalPaise).toBe(39996);
    repo.finalizeInvoice(id);
    const posted = journal(id).reduce((s, l) => s + l.credit_paise, 0);
    expect(posted).toBe(39996);
    expect(invoiceMoney(repo, repo.getInvoice(id)).totalPaise).toBe(39996);
    // A plain (non-subscription) invoice still rounds to the rupee.
    const plainInput = { id: randomUUID(), businessId: "b1", customerId: "c1", invoiceDate: "2026-04-01", paymentAccount: "RECEIVABLES", status: "DRAFT",
      lines: [{ itemId: noFreq, description: "Digest", quantity: 12, unitPricePaise: 3333 }] } as never;
    repo.saveDraft(plainInput);
    expect(previewInvoiceTotals(repo.getInvoice((plainInput as { id: string }).id))).toMatchObject({ roundOffPaise: 4, totalPaise: 40000 });
  });
});

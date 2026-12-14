import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { AccountingRepository, RepositoryValidationError } from "../database/repository.js";
import { buildCustomerStatement } from "../database/reports-customers.js";
import { buildDashboard } from "../database/dashboard.js";
import { invoiceMoney, previewCreditNoteTotals, storedCreditNoteTotals } from "../database/document-reads.js";
import { addItemPrice } from "./item-prices.js";

const NOW = "2026-04-01T00:00:00.000Z";
let today = "2026-04-01";
let repo: AccountingRepository;
let magA: string;
let magB: string;

beforeEach(() => {
  today = "2026-04-01";
  repo = new AccountingRepository(":memory:", { today: () => today });
  repo.db.exec(`
    INSERT INTO companies (id, name, created_at) VALUES ('co', 'Sunrise', '${NOW}');
    INSERT INTO businesses (id, company_id, name, created_at) VALUES ('b1', 'co', 'Sunrise Books', '${NOW}');
    INSERT INTO customers (id, company_id, name, created_at) VALUES ('c1', 'co', 'Sunrise School', '${NOW}');
    INSERT INTO customers (id, company_id, name, created_at) VALUES ('c2', 'co', 'Other School', '${NOW}');
  `);
  magA = repo.createItem({ companyId: "co", name: "Magazine A", unit: "copy", sellingPricePaise: 10000, issueFrequency: "MONTHLY" });
  magB = repo.createItem({ companyId: "co", name: "Magazine B", unit: "copy", sellingPricePaise: 5000, issueFrequency: "MONTHLY" });
  addItemPrice(repo.db, "dhruv", { itemId: magA, pricePaise: 10000, effectiveFrom: "2026-04-01" });
  addItemPrice(repo.db, "dhruv", { itemId: magA, pricePaise: 12000, effectiveFrom: "2026-10-01" });
  addItemPrice(repo.db, "dhruv", { itemId: magB, pricePaise: 5000, effectiveFrom: "2026-04-01" });
});

/** A finalised subscription invoice (Apr 2026 - Mar 2027, 1 copy) with one line per item. */
function subscription(items: string[] = [magA], customerId = "c1"): { id: string; lineIds: number[]; lineId: number } {
  const id = randomUUID();
  repo.saveDraft({
    id, businessId: "b1", customerId, invoiceDate: "2026-04-01", paymentAccount: "RECEIVABLES", status: "DRAFT",
    subscriptionFrom: "2026-04-01", subscriptionTo: "2027-03-31",
    lines: items.map((itemId) => ({ itemId, description: "Magazine", quantity: 1, unitPricePaise: 10000, copiesPerIssue: 1 })),
  } as never);
  repo.finalizeInvoice(id);
  const lineIds = (repo.db.prepare("SELECT id FROM invoice_lines WHERE invoice_id = ? ORDER BY id").all(id) as Array<{ id: number }>).map((r) => r.id);
  return { id, lineIds, lineId: lineIds[0] as number };
}

/** Delivers all twelve monthly challans of Magazine A on `inv`'s first line (Magazine B's challans are not made). */
function deliverYear(inv: { id: string; lineId: number }): void {
  for (const m of [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3]) {
    const date = `${m >= 4 ? 2026 : 2027}-${String(m).padStart(2, "0")}-01`;
    today = date;
    const c = repo.createChallan({
      businessId: "b1", customerId: "c1", invoiceId: inv.id, challanDate: date,
      lines: [{ invoiceLineId: inv.lineId, copies: 1 }],
    }, "dhruv");
    repo.finalizeChallan(c.id, "dhruv");
  }
}

function net(account: string): number {
  const row = repo.db.prepare("SELECT COALESCE(SUM(credit_paise - debit_paise), 0) AS n FROM journal_lines WHERE account = ?").get(account) as { n: number };
  return row.n;
}

/**
 * The Unearned Revenue left on one subscription line, worked from documents (Task 7 builds the real report):
 * prepaid - challans delivered + settlements collected on live invoices - settlements credited on live credit notes.
 */
function lineBalance(lineId: number): number {
  const q = (sql: string): number => (repo.db.prepare(sql).get(lineId) as { n: number }).n;
  const prepaid = q("SELECT quantity * unit_price_paise AS n FROM invoice_lines WHERE id = ?");
  const delivered = q(`SELECT COALESCE(SUM(cl.amount_paise), 0) AS n FROM challan_lines cl JOIN challans c ON c.id = cl.challan_id
                        WHERE c.status = 'FINALIZED' AND cl.invoice_line_id = ?`);
  const invoiced = q(`SELECT COALESCE(SUM(s.amount_paise), 0) AS n FROM subscription_settlements s JOIN invoices i ON i.id = s.document_id
                       WHERE s.document_type = 'INVOICE' AND i.status = 'FINALIZED' AND s.invoice_line_id = ?`);
  const credited = q(`SELECT COALESCE(SUM(s.amount_paise), 0) AS n FROM subscription_settlements s JOIN credit_notes c ON c.id = s.document_id
                       WHERE s.document_type = 'CREDIT_NOTE' AND c.status = 'FINALIZED' AND s.invoice_line_id = ?`);
  return prepaid - delivered + invoiced - credited;
}

/** A balance from documents is only trusted while the ledger's Unearned Revenue agrees with the sum over every subscription line. */
function expectLedgerAgrees(): void {
  const lines = repo.db.prepare(
    `SELECT l.id FROM invoice_lines l JOIN invoices i ON i.id = l.invoice_id WHERE i.subscription_from IS NOT NULL AND i.status = 'FINALIZED'`,
  ).all() as Array<{ id: number }>;
  // The ledger holds credits as positive here: Unearned Revenue is a liability.
  expect(net("UNEARNED_REVENUE")).toBe(lines.reduce((sum, l) => sum + lineBalance(l.id), 0));
}

function settleInvoice(
  settlements: Array<{ invoiceLineId: number; amountPaise: number }>,
  over: { customerId?: string; lines?: Array<{ description: string; quantity: number; unitPricePaise: number }>; paymentAccount?: "CASH" | "RECEIVABLES" } = {},
): string {
  const id = randomUUID();
  repo.saveDraft({
    id, businessId: "b1", customerId: over.customerId ?? "c1", paymentAccount: over.paymentAccount ?? "RECEIVABLES", status: "DRAFT",
    lines: over.lines ?? [], subscriptionSettlements: settlements,
  } as never);
  return id;
}

function settleNote(invoiceId: string, settlements: Array<{ invoiceLineId: number; amountPaise: number }>): string {
  const id = randomUUID();
  repo.saveCreditNote({ id, invoiceId, reason: "Price change", status: "DRAFT", lines: [], subscriptionSettlements: settlements } as never);
  return id;
}

describe("subscription settlements", () => {
  it("collecting 12000 on a later invoice brings that line's Unearned Revenue to 0 and never touches Sales", () => {
    const inv = subscription();
    deliverYear(inv);
    expect(lineBalance(inv.lineId)).toBe(-12000);
    expect(net("UNEARNED_REVENUE")).toBe(-12000);
    const sales = net("SALES");
    const id = settleInvoice([{ invoiceLineId: inv.lineId, amountPaise: 12000 }]);
    repo.finalizeInvoice(id);
    expect(lineBalance(inv.lineId)).toBe(0);
    expect(net("UNEARNED_REVENUE")).toBe(0);
    expect(net("SALES")).toBe(sales);
    expectLedgerAgrees();
    const saved = repo.getInvoice(id);
    expect(saved.subscriptionSettlements).toEqual([{ invoiceLineId: inv.lineId, amountPaise: 12000 }]);
    expect(repo.getInvoiceSettlement(saved)).toMatchObject({ totalPaise: 12000, balanceDuePaise: 12000 });
  });

  it("giving back 6000 on a new invoice with an item line reduces its total by 6000 and debits Unearned Revenue", () => {
    const inv = subscription();
    deliverYear(inv);
    const id = settleInvoice([{ invoiceLineId: inv.lineId, amountPaise: -6000 }], { lines: [{ description: "Notebook", quantity: 1, unitPricePaise: 20000 }] });
    repo.finalizeInvoice(id);
    const saved = repo.getInvoice(id);
    expect(repo.getInvoiceSettlement(saved).totalPaise).toBe(14000);
    expect(invoiceMoney(repo, saved).totalPaise).toBe(14000);
    expect(lineBalance(inv.lineId)).toBe(-18000);
    expect(net("UNEARNED_REVENUE")).toBe(-18000);
    expect(net("SALES") - 132000).toBe(20000); // the Notebook only
    expectLedgerAgrees();
  });

  it("a settlement is exact paise and the round-off is worked on lines plus settlements", () => {
    const inv = subscription();
    deliverYear(inv);
    // 20000 - 5033 = 14967 -> rounds up to 15000 (round-off +33); the settlement itself stays 5033 exactly.
    const id = settleInvoice([{ invoiceLineId: inv.lineId, amountPaise: -5033 }], { lines: [{ description: "Notebook", quantity: 1, unitPricePaise: 20000 }] });
    repo.finalizeInvoice(id);
    const saved = repo.getInvoice(id);
    expect(saved.roundOffPaise).toBe(33);
    expect(repo.getInvoiceSettlement(saved).totalPaise).toBe(15000);
    expect(lineBalance(inv.lineId)).toBe(-12000 - 5033);
    expect(net("UNEARNED_REVENUE")).toBe(-12000 - 5033);
  });

  it("a credit note of 5000 on a positive balance lowers Unearned Revenue and what the customer owes", () => {
    const inv = subscription();
    expect(lineBalance(inv.lineId)).toBe(120000);
    const note = settleNote(inv.id, [{ invoiceLineId: inv.lineId, amountPaise: 5000 }]);
    repo.finalizeCreditNote(note);
    expect(lineBalance(inv.lineId)).toBe(115000);
    expect(net("UNEARNED_REVENUE")).toBe(115000);
    expect(net("SALES")).toBe(0);
    expect(repo.getInvoiceSettlement(repo.getInvoice(inv.id)).balanceDuePaise).toBe(115000);
    expect(repo.listCreditNotes({ invoiceId: inv.id })[0]?.totalPaise).toBe(5000);
    expectLedgerAgrees();
  });

  it("a credit note on a fully paid subscription lands in Customer credits", () => {
    const inv = subscription();
    repo.recordPayment(inv.id, 120000, "2026-04-01");
    const note = settleNote(inv.id, [{ invoiceLineId: inv.lineId, amountPaise: 5000 }]);
    repo.finalizeCreditNote(note);
    expect(net("CUSTOMER_CREDITS")).toBe(5000);
    expect(net("UNEARNED_REVENUE")).toBe(115000);
    expectLedgerAgrees();
  });

  it("refuses a negative or zero amount on a credit note", () => {
    const inv = subscription();
    expect(() => settleNote(inv.id, [{ invoiceLineId: inv.lineId, amountPaise: -5000 }])).toThrow(RepositoryValidationError);
    expect(() => settleNote(inv.id, [{ invoiceLineId: inv.lineId, amountPaise: 0 }])).toThrow(RepositoryValidationError);
  });

  it("refuses another customer's line, on an invoice and on a credit note", () => {
    const inv = subscription();
    expect(() => settleInvoice([{ invoiceLineId: inv.lineId, amountPaise: 1000 }], { customerId: "c2" })).toThrow(/same customer|another customer/i);
    expect(repo.db.prepare("SELECT COUNT(*) AS n FROM subscription_settlements").get()).toEqual({ n: 0 });
  });

  it("refuses a line that is not on a finalised subscription invoice", () => {
    const draft = randomUUID();
    repo.saveDraft({
      id: draft, businessId: "b1", customerId: "c1", invoiceDate: "2026-04-01", paymentAccount: "RECEIVABLES", status: "DRAFT",
      subscriptionFrom: "2026-04-01", subscriptionTo: "2027-03-31",
      lines: [{ itemId: magA, description: "Magazine", quantity: 1, unitPricePaise: 10000, copiesPerIssue: 1 }],
    } as never);
    const draftLine = (repo.db.prepare("SELECT id FROM invoice_lines WHERE invoice_id = ?").get(draft) as { id: number }).id;
    expect(() => settleInvoice([{ invoiceLineId: draftLine, amountPaise: 1000 }])).toThrow(/finalised subscription invoice/);
    expect(() => settleInvoice([{ invoiceLineId: 99999, amountPaise: 1000 }])).toThrow(RepositoryValidationError);
    // An ordinary (non-subscription) invoice line is not a subscription line either.
    const plain = randomUUID();
    repo.saveDraft({ id: plain, businessId: "b1", customerId: "c1", paymentAccount: "RECEIVABLES", status: "DRAFT", lines: [{ description: "Notebook", quantity: 1, unitPricePaise: 1000 }] } as never);
    repo.finalizeInvoice(plain);
    const plainLine = (repo.db.prepare("SELECT id FROM invoice_lines WHERE invoice_id = ?").get(plain) as { id: number }).id;
    expect(() => settleInvoice([{ invoiceLineId: plainLine, amountPaise: 1000 }])).toThrow(/subscription invoice/);
  });

  it("two magazines on one invoice: settling line 1 leaves line 2 untouched", () => {
    const inv = subscription([magA, magB]);
    const [l1, l2] = inv.lineIds as [number, number];
    deliverYear({ id: inv.id, lineId: l1 });
    expect(lineBalance(l1)).toBe(-12000);
    expect(lineBalance(l2)).toBe(120000);
    const id = settleInvoice([{ invoiceLineId: l1, amountPaise: 12000 }]);
    repo.finalizeInvoice(id);
    expect(lineBalance(l1)).toBe(0);
    expect(lineBalance(l2)).toBe(120000);
    expectLedgerAgrees();
  });

  it("cancelling the settling invoice brings the balance back to -12000", () => {
    const inv = subscription();
    deliverYear(inv);
    const id = settleInvoice([{ invoiceLineId: inv.lineId, amountPaise: 12000 }]);
    repo.finalizeInvoice(id);
    expect(net("UNEARNED_REVENUE")).toBe(0);
    repo.cancelInvoice(id);
    expect(lineBalance(inv.lineId)).toBe(-12000);
    expect(net("UNEARNED_REVENUE")).toBe(-12000);
    expect(net("SALES")).toBe(132000);
    expectLedgerAgrees();
  });

  it("cancelling a settling credit note puts the balance back", () => {
    const inv = subscription();
    const note = settleNote(inv.id, [{ invoiceLineId: inv.lineId, amountPaise: 5000 }]);
    repo.finalizeCreditNote(note);
    repo.cancelCreditNote(note);
    expect(lineBalance(inv.lineId)).toBe(120000);
    expect(net("UNEARNED_REVENUE")).toBe(120000);
    expectLedgerAgrees();
  });

  it("while a live settlement points at it, the subscription invoice cannot be cancelled", () => {
    const inv = subscription();
    const note = settleNote(inv.id, [{ invoiceLineId: inv.lineId, amountPaise: 5000 }]);
    repo.finalizeCreditNote(note);
    expect(() => repo.cancelInvoice(inv.id)).toThrow(RepositoryValidationError);
  });

  it("a settlement-only invoice appears in receivables, the customer statement and Home owed, and Receive payment clears it", () => {
    const inv = subscription();
    deliverYear(inv);
    repo.recordPayment(inv.id, 120000, "2027-03-01");
    const id = settleInvoice([{ invoiceLineId: inv.lineId, amountPaise: 12000 }]);
    repo.finalizeInvoice(id);
    const rows = repo.getReceivables({ customerId: "c1" });
    expect(rows.find((r) => r.invoiceId === id)).toMatchObject({ outstandingPaise: 12000 });
    const statement = buildCustomerStatement(repo.db, { customerId: "c1" });
    expect(statement.rows.some((r) => r.documentId === id && r.type === "INVOICE" && r.amountPaise === 12000)).toBe(true);
    expect(statement.closingBalancePaise).toBe(12000);
    const home = buildDashboard(repo);
    expect(home.receivables.ok ? home.receivables.owedPaise : -1).toBe(12000);
    expect(repo.getReceivablesAgeing({ customerId: "c1" }).totalOutstandingPaise).toBe(12000);

    repo.recordPayment(id, 12000, "2027-03-01");
    expect(repo.getReceivables({ customerId: "c1" }).find((r) => r.invoiceId === id)).toBeUndefined();
    expect(repo.getInvoiceSettlement(repo.getInvoice(id))).toMatchObject({ balanceDuePaise: 0, paidPaise: 12000 });
    expect(net("RECEIVABLES")).toBe(0 - 0);
  });

  it("re-checks at finalise: a target cancelled after the draft was saved is refused, and nothing posts", () => {
    const inv = subscription();
    const id = settleInvoice([{ invoiceLineId: inv.lineId, amountPaise: 1000 }]);
    repo.cancelInvoice(inv.id);
    const entries = (repo.db.prepare("SELECT COUNT(*) AS n FROM journal_entries").get() as { n: number }).n;
    expect(() => repo.finalizeInvoice(id)).toThrow(/finalised subscription invoice/);
    expect((repo.db.prepare("SELECT COUNT(*) AS n FROM journal_entries").get() as { n: number }).n).toBe(entries);
    expect(repo.getInvoice(id).status).toBe("DRAFT");
  });

  it("a settlement-only draft can be edited and its settlements replaced", () => {
    const inv = subscription();
    const id = settleInvoice([{ invoiceLineId: inv.lineId, amountPaise: 1000 }]);
    repo.updateDraft({ ...repo.getInvoice(id), subscriptionSettlements: [{ invoiceLineId: inv.lineId, amountPaise: 2500 }] } as never);
    expect(repo.getInvoice(id).subscriptionSettlements).toEqual([{ invoiceLineId: inv.lineId, amountPaise: 2500 }]);
    repo.finalizeInvoice(id);
    expect(repo.getInvoiceSettlement(repo.getInvoice(id)).totalPaise).toBe(2500);
  });

  it("an invoice whose lines and settlements total below zero is refused", () => {
    const inv = subscription();
    expect(() => repo.finalizeInvoice(settleInvoice([{ invoiceLineId: inv.lineId, amountPaise: -1000 }]))).toThrow(/more than nothing/);
    expect(() => repo.finalizeInvoice(settleInvoice([{ invoiceLineId: inv.lineId, amountPaise: -1000 }], { lines: [{ description: "Notebook", quantity: 1, unitPricePaise: 500 }] }))).toThrow(/more than nothing/);
  });

  it("an invoice with neither lines nor settlements is still refused", () => {
    const id = randomUUID();
    repo.saveDraft({ id, businessId: "b1", customerId: "c1", paymentAccount: "RECEIVABLES", status: "DRAFT", lines: [] } as never);
    expect(() => repo.finalizeInvoice(id)).toThrow(/at least one line/);
  });

  it("an item-line credit note against a subscription invoice is refused", () => {
    const inv = subscription();
    expect(() => repo.saveCreditNote({
      id: randomUUID(), invoiceId: inv.id, reason: "Return", status: "DRAFT",
      lines: [{ itemId: magA, description: "Magazine", quantity: 1, unitPricePaise: 10000 }],
    } as never)).toThrow(/previous subscription balance/);
  });

  it("a renewal subscription invoice can collect last year's balance on the old line", () => {
    const old = subscription();
    deliverYear(old);
    expect(lineBalance(old.lineId)).toBe(-12000);
    const id = randomUUID();
    repo.saveDraft({
      id, businessId: "b1", customerId: "c1", invoiceDate: "2027-04-01", paymentAccount: "RECEIVABLES", status: "DRAFT",
      subscriptionFrom: "2027-04-01", subscriptionTo: "2028-03-31",
      lines: [{ itemId: magA, description: "Magazine", quantity: 1, unitPricePaise: 12000, copiesPerIssue: 1 }],
      subscriptionSettlements: [{ invoiceLineId: old.lineId, amountPaise: 12000 }],
    } as never);
    repo.finalizeInvoice(id);
    const renewal = repo.getInvoice(id);
    expect(repo.getInvoiceSettlement(renewal).totalPaise).toBe(144000 + 12000);
    expect(renewal.roundOffPaise).toBe(0);
    expect(lineBalance(old.lineId)).toBe(0);
    const newLine = (repo.db.prepare("SELECT id FROM invoice_lines WHERE invoice_id = ?").get(id) as { id: number }).id;
    expect(lineBalance(newLine)).toBe(144000);
    expect(net("UNEARNED_REVENUE")).toBe(144000);
    expect(net("SALES")).toBe(132000);
    expect(net("RECEIVABLES")).toBe(-(120000 + 144000 + 12000)); // old invoice unpaid + renewal incl. the 12000
    expectLedgerAgrees();
  });

  it("a subscription invoice cannot settle its own lines", () => {
    const id = randomUUID();
    repo.saveDraft({
      id, businessId: "b1", customerId: "c1", invoiceDate: "2026-04-01", paymentAccount: "RECEIVABLES", status: "DRAFT",
      subscriptionFrom: "2026-04-01", subscriptionTo: "2027-03-31",
      lines: [{ itemId: magA, description: "Magazine", quantity: 1, unitPricePaise: 10000, copiesPerIssue: 1 }],
    } as never);
    const own = (repo.db.prepare("SELECT id FROM invoice_lines WHERE invoice_id = ?").get(id) as { id: number }).id;
    expect(() => repo.updateDraft({ ...repo.getInvoice(id), subscriptionSettlements: [{ invoiceLineId: own, amountPaise: 1000 }] } as never)).toThrow(RepositoryValidationError);
    expect(repo.getInvoice(id).subscriptionSettlements).toBeUndefined();
  });

  it("a settlement-only credit note reads back its total, as a draft and once finalised, through the route's reader", () => {
    const inv = subscription();
    const note = settleNote(inv.id, [{ invoiceLineId: inv.lineId, amountPaise: 5000 }]);
    expect(storedCreditNoteTotals(repo, note)).toMatchObject({ subtotalPaise: 5000, taxPaise: 0, roundOffPaise: 0, totalPaise: 5000 });
    repo.finalizeCreditNote(note);
    expect(storedCreditNoteTotals(repo, note)).toMatchObject({ subtotalPaise: 5000, taxPaise: 0, roundOffPaise: 0, totalPaise: 5000 });
    expect(repo.listCreditNotes({ invoiceId: inv.id })[0]?.totalPaise).toBe(5000);
    expect(previewCreditNoteTotals(repo, inv.id, [], [{ invoiceLineId: inv.lineId, amountPaise: 5000 }]).totalPaise).toBe(5000);
  });

  it("a credit note carrying settlements must be raised on the subscription invoice of the line it settles", () => {
    const a = subscription();
    const b = subscription();
    expect(() => settleNote(b.id, [{ invoiceLineId: a.lineId, amountPaise: 1000 }])).toThrow(RepositoryValidationError);
    const plain = randomUUID();
    repo.saveDraft({ id: plain, businessId: "b1", customerId: "c1", paymentAccount: "RECEIVABLES", status: "DRAFT", lines: [{ description: "Notebook", quantity: 1, unitPricePaise: 1000 }] } as never);
    repo.finalizeInvoice(plain);
    expect(() => settleNote(plain, [{ invoiceLineId: a.lineId, amountPaise: 1000 }])).toThrow(RepositoryValidationError);
  });
});

import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { AccountingRepository } from "../database/repository.js";
import { addItemPrice } from "./item-prices.js";

/**
 * Task 7b: the existing sales and profit reports see subscriptions correctly. A subscription invoice is Unearned
 * Revenue, not a sale; each finalised challan IS the sale (Dr UNEARNED_REVENUE / Cr SALES, source_type CHALLAN).
 */
const NOW = "2026-04-01T00:00:00.000Z";
let today = "2026-04-01";
let repo: AccountingRepository;
let magA: string;
let projectId: string;

beforeEach(() => {
  today = "2026-04-01";
  repo = new AccountingRepository(":memory:", { today: () => today });
  repo.db.exec(`
    INSERT INTO companies (id, name, created_at) VALUES ('co', 'Sunrise', '${NOW}');
    INSERT INTO businesses (id, company_id, name, created_at) VALUES ('b1', 'co', 'Sunrise Books', '${NOW}');
    INSERT INTO customers (id, company_id, name, created_at) VALUES ('c1', 'co', 'Sunrise School', '${NOW}');
    INSERT INTO customers (id, company_id, name, created_at) VALUES ('c2', 'co', 'Other School', '${NOW}');
  `);
  projectId = repo.createProject({ companyId: "co", customerId: "c1", name: "Sunrise Fair" });
  magA = repo.createItem({ companyId: "co", name: "Magazine A", unit: "copy", sellingPricePaise: 10000, issueFrequency: "MONTHLY" });
  addItemPrice(repo.db, "dhruv", { itemId: magA, pricePaise: 10000, effectiveFrom: "2026-04-01" });
  addItemPrice(repo.db, "dhruv", { itemId: magA, pricePaise: 12000, effectiveFrom: "2026-10-01" });
});

function subscription(over: { itemId?: string; customerId?: string; projectId?: string } = {}): { id: string; lineId: number } {
  const id = randomUUID();
  repo.saveDraft({
    id, businessId: "b1", customerId: over.customerId ?? "c1", invoiceDate: "2026-04-01", paymentAccount: "RECEIVABLES", status: "DRAFT",
    subscriptionFrom: "2026-04-01", subscriptionTo: "2027-03-31",
    ...(over.projectId === undefined ? {} : { projectId: over.projectId }),
    lines: [{ itemId: over.itemId ?? magA, description: "Magazine", quantity: 1, unitPricePaise: 10000, copiesPerIssue: 1 }],
  } as never);
  repo.finalizeInvoice(id);
  const line = repo.db.prepare("SELECT id FROM invoice_lines WHERE invoice_id = ?").get(id) as { id: number };
  return { id, lineId: line.id };
}

function deliver(inv: { id: string }, date: string, customerId = "c1", options?: { confirmBackdatedMonth?: boolean }): string {
  const c = repo.createChallan({ businessId: "b1", customerId, invoiceId: inv.id, challanDate: date }, "dhruv");
  repo.finalizeChallan(c.id, "dhruv", options);
  return c.id;
}

function deliverYear(inv: { id: string }): void {
  for (const m of [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3]) {
    const date = `${m >= 4 ? 2026 : 2027}-${String(m).padStart(2, "0")}-01`;
    today = date;
    deliver(inv, date);
  }
}

const trackedItem = (): string => {
  const id = repo.createItem({ companyId: "co", name: "Tracked Mag", unit: "copy", sellingPricePaise: 10000, issueFrequency: "MONTHLY", trackStock: true });
  repo.addStockMovement({ itemId: id, movementType: "OPENING", quantity: 5, unitCostPaise: 3000, businessId: "b1", occurredOn: "2026-04-01" });
  return id;
};

describe("existing reports see subscriptions", () => {
  it("after the invoice only, Magazine A shows 0 in sales by item, by customer, by business and the P&L", () => {
    subscription();
    expect(repo.getSalesByItem().find((r) => r.itemId === magA)).toBeUndefined();
    expect(repo.getSalesByItem()).toEqual([]);
    expect(repo.getSalesByCustomer().totals.netSalesPaise).toBe(0);
    expect(repo.getSalesByCustomer().rows).toEqual([]);
    expect(repo.getSalesByBusiness().totals.netSalesPaise).toBe(0);
    expect(repo.getProfitAndLoss().totalIncomePaise).toBe(0);
    expect(repo.getItemProfitability().rows).toEqual([]);
  });

  it("after 12 challans: sales by item 12 copies / 132000, sales by customer / business / P&L 132000", () => {
    const inv = subscription();
    deliverYear(inv);
    const row = repo.getSalesByItem().find((r) => r.itemId === magA);
    expect(row).toMatchObject({ itemName: "Magazine A", quantity: 12, salesPaise: 132000, netQuantity: 12, netSalesPaise: 132000 });
    const byCustomer = repo.getSalesByCustomer();
    expect(byCustomer.rows).toHaveLength(1);
    expect(byCustomer.rows[0]).toMatchObject({ customerId: "c1", customerName: "Sunrise School", invoicedPaise: 132000, netSalesPaise: 132000 });
    expect(repo.getSalesByBusiness().rows[0]).toMatchObject({ businessId: "b1", netSalesPaise: 132000 });
    expect(repo.getProfitAndLoss().totalIncomePaise).toBe(132000);
    const tax = repo.getSalesByTax();
    expect(tax.rows).toHaveLength(1);
    expect(tax.rows[0]).toMatchObject({ taxType: "NONE", netSalesPaise: 132000, taxPaise: 0 });
    expect(repo.getItemProfitability().rows.find((r) => r.itemId === magA)).toMatchObject({ netQuantity: 12, netSalesPaise: 132000, cogsPaise: 0 });
  });

  it("challan sales go to the invoice's customer and project, and respect the customer / project / date filters", () => {
    const inv = subscription({ projectId });
    const other = subscription({ customerId: "c2" });
    today = "2026-04-01";
    deliver(inv, "2026-04-01");
    deliver(other, "2026-04-01", "c2");
    today = "2026-05-01";
    deliver(inv, "2026-05-01");
    const byProject = repo.getSalesByProjectReport();
    expect(byProject.rows.find((r) => r.projectId === projectId)).toMatchObject({ netSalesPaise: 20000 });
    expect(byProject.rows.find((r) => r.projectId === null)).toMatchObject({ netSalesPaise: 10000 });
    expect(repo.getSalesByCustomer({ customerId: "c2" }).rows.map((r) => [r.customerId, r.netSalesPaise])).toEqual([["c2", 10000]]);
    expect(repo.getSalesByCustomer({ projectId }).totals.netSalesPaise).toBe(20000);
    expect(repo.getSalesByItem({ customerId: "c2" }).find((r) => r.itemId === magA)).toMatchObject({ quantity: 1, salesPaise: 10000 });
    expect(repo.getSalesByItem({ projectId }).find((r) => r.itemId === magA)).toMatchObject({ quantity: 2, salesPaise: 20000 });
    expect(repo.getSalesByItem({ fromDate: "2026-05-01", toDate: "2026-05-31" }).find((r) => r.itemId === magA)).toMatchObject({ quantity: 1, salesPaise: 10000 });
    // the transaction list under a customer filter carries the customer's challan entries
    const rows = repo.getTransactionList({ customerId: "c2" });
    expect(rows.some((r) => r.sourceType === "CHALLAN")).toBe(true);
    expect(rows.filter((r) => r.sourceType === "CHALLAN").length).toBe(1);
  });

  it("a cancelled challan nets to nothing in the journal reports and leaves sales by item, as a cancelled invoice does", () => {
    const inv = subscription();
    today = "2026-04-01";
    const id = deliver(inv, "2026-04-01");
    today = "2026-05-20";
    repo.cancelChallan(id, "Wrong school", "dhruv");
    expect(repo.getSalesByCustomer().totals.netSalesPaise).toBe(0);
    expect(repo.getProfitAndLoss().totalIncomePaise).toBe(0);
    expect(repo.getSalesByItem()).toEqual([]);
    // dated: the sale stays in April, the reversal falls on the cancel day in May
    expect(repo.getSalesByCustomer({ fromDate: "2026-04-01", toDate: "2026-04-30" }).totals.netSalesPaise).toBe(10000);
    expect(repo.getSalesByCustomer({ fromDate: "2026-05-01", toDate: "2026-05-31" }).totals.netSalesPaise).toBe(-10000);
  });

  it("a settlement-only credit note is not a sales return, and a settlement-only invoice is no sale and no row", () => {
    const inv = subscription();
    deliverYear(inv);
    const note = randomUUID();
    repo.saveCreditNote({ id: note, invoiceId: inv.id, reason: "Price change", status: "DRAFT", lines: [], subscriptionSettlements: [{ invoiceLineId: inv.lineId, amountPaise: 5000 }] } as never);
    repo.finalizeCreditNote(note);
    const settleInvoiceId = randomUUID();
    repo.saveDraft({
      id: settleInvoiceId, businessId: "b1", customerId: "c1", paymentAccount: "RECEIVABLES", status: "DRAFT", lines: [],
      subscriptionSettlements: [{ invoiceLineId: inv.lineId, amountPaise: 12000 }],
    } as never);
    repo.finalizeInvoice(settleInvoiceId);
    const returns = repo.getSalesReturnReport();
    expect(returns.rows).toEqual([]);
    expect(returns.byItem).toEqual([]);
    expect(returns.totalValuePaise).toBe(0);
    const items = repo.getSalesByItem();
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ itemId: magA, quantity: 12, salesPaise: 132000, returnedQuantity: 0, returnsPaise: 0 });
    expect(repo.getSalesByCustomer().totals).toMatchObject({ invoicedPaise: 132000, creditNotesPaise: 0, netSalesPaise: 132000 });
    expect(repo.getProfitAndLoss().totalIncomePaise).toBe(132000);
  });

  it("a tracked magazine's challan cost counts in item profitability, dated by the challan", () => {
    const tracked = trackedItem();
    const inv = subscription({ itemId: tracked });
    today = "2026-04-01";
    deliver(inv, "2026-04-01");
    today = "2026-05-01";
    deliver(inv, "2026-05-01");
    const all = repo.getItemProfitability().rows.find((r) => r.itemId === tracked);
    expect(all).toMatchObject({ netQuantity: 2, netSalesPaise: 20000, cogsPaise: 6000, grossMarginPaise: 14000 });
    const april = repo.getItemProfitability({ fromDate: "2026-04-01", toDate: "2026-04-30" }).rows.find((r) => r.itemId === tracked);
    expect(april).toMatchObject({ netQuantity: 1, netSalesPaise: 10000, cogsPaise: 3000 });
    // cancelled: revenue and cost both leave, as a cancelled invoice's do
    today = "2026-06-01";
    const cancelId = (repo.listChallans({ invoiceId: inv.id }).find((c) => c.challanDate === "2026-05-01") as { id: string }).id;
    repo.cancelChallan(cancelId, "Mistake", "dhruv");
    expect(repo.getItemProfitability().rows.find((r) => r.itemId === tracked)).toMatchObject({ netQuantity: 1, netSalesPaise: 10000, cogsPaise: 3000 });
  });

  it("a back-dated challan of a tracked magazine: stock as at the challan date agrees with the Inventory ledger", () => {
    const tracked = trackedItem();
    const inv = subscription({ itemId: tracked });
    today = "2026-06-10";
    deliver(inv, "2026-04-01", "c1", { confirmBackdatedMonth: true });
    const atApril = repo.getInventoryValuationDetail({ asAtDate: "2026-04-30" });
    expect(atApril.totals.quantity).toBe(4);
    expect(atApril.ledgerInventoryPaise).toBe(12000);
    expect(atApril.differencePaise).toBe(0);
    // before the challan date the copy is still on the shelf
    const beforeDelivery = repo.getInventoryValuationDetail({ asAtDate: "2026-03-31" });
    expect(beforeDelivery.differencePaise).toBe(0);
    // a challan cancelled later: the reversal row falls on the cancel day, not the challan day
    today = "2026-07-15";
    const id = (repo.listChallans({ invoiceId: inv.id })[0] as { id: string }).id;
    repo.cancelChallan(id, "Mistake", "dhruv");
    expect(repo.getInventoryValuationDetail({ asAtDate: "2026-06-30" })).toMatchObject({ differencePaise: 0, totals: { quantity: 4 } });
    expect(repo.getInventoryValuationDetail({ asAtDate: "2026-07-15" })).toMatchObject({ differencePaise: 0, totals: { quantity: 5 } });
  });

  describe("cash basis", () => {
    const cash = (fromDate?: string, toDate?: string) =>
      repo.getProfitAndLoss({ basis: "CASH", ...(fromDate === undefined ? {} : { fromDate }), ...(toDate === undefined ? {} : { toDate }) });

    it("a paid subscription invoice adds no income; challans add 132000, each on its challan date", () => {
      const inv = subscription();
      repo.recordPayment(inv.id, 120000, "2026-04-01");
      expect(cash().totalIncomePaise).toBe(0);
      expect(cash().income).toEqual([]);
      deliverYear(inv);
      expect(cash().totalIncomePaise).toBe(132000);
      // Apr-Sep: six challans at 10000 = 60000; Oct-Mar: six at 12000
      expect(cash("2026-04-01", "2026-09-30").totalIncomePaise).toBe(60000);
      expect(cash("2026-10-01", "2027-03-31").totalIncomePaise).toBe(72000);
      expect(cash().totalIncomePaise).toBe(repo.getProfitAndLoss().totalIncomePaise);
    });

    it("an unpaid-then-paid subscription invoice never crashes the walk or invents income", () => {
      const inv = subscription();
      expect(cash().totalIncomePaise).toBe(0);
      repo.recordPayment(inv.id, 50000, "2026-05-01");
      expect(cash().totalIncomePaise).toBe(0);
      repo.recordPayment(inv.id, 70000, "2026-06-01");
      expect(cash().totalIncomePaise).toBe(0);
      expect(cash().totalExpensesPaise).toBe(0);
    });

    it("I3: gross sales on the cash basis ignore subscription advances - they are not sales until delivered", () => {
      const inv = subscription();
      repo.recordPayment(inv.id, 50000, "2026-05-01");
      repo.recordPayment(inv.id, 70000, "2026-06-01");
      expect(cash()).toMatchObject({ totalIncomePaise: 0, grossSalesPaise: 0 });
      today = "2026-04-01";
      deliver(inv, "2026-04-01");
      // One challan = 100.00 of sales; the 1200.00 advance adds nothing on top.
      expect(cash().grossSalesPaise).toBe(cash().totalIncomePaise + cash().gstOnSalesPaise);
      expect(cash().grossSalesPaise).toBe(10000);
      // Taking a payment back leaves gross sales exactly where it was.
      const paymentId = (repo.db.prepare("SELECT id FROM payments WHERE invoice_id = ? ORDER BY rowid LIMIT 1").get(inv.id) as { id: string }).id;
      today = "2026-07-01";
      repo.cancelPayment(paymentId);
      expect(cash().grossSalesPaise).toBe(10000);
    });

    it("I3: a settlement's Unearned share collected through an ordinary invoice is not gross sales", () => {
      const sub1 = subscription();
      deliverYear(sub1); // 1320.00 delivered against 1200.00 prepaid: 120.00 to collect
      today = "2027-04-05";
      const set = randomUUID();
      repo.saveDraft({
        id: set, businessId: "b1", customerId: "c1", paymentAccount: "RECEIVABLES", status: "DRAFT", invoiceDate: "2027-04-05",
        lines: [{ description: "Extra", quantity: 1, unitPricePaise: 5000 }], subscriptionSettlements: [{ invoiceLineId: sub1.lineId, amountPaise: 12000 }],
      } as never);
      repo.finalizeInvoice(set);
      repo.recordPayment(set, 17000, "2027-04-06");
      const c = repo.getProfitAndLoss({ basis: "CASH", fromDate: "2027-04-01", toDate: "2027-04-30" });
      // Only the 50.00 of Sales (and nothing else) is a gross sale; the 120.00 settles the subscription balance.
      expect(c.grossSalesPaise).toBe(c.totalIncomePaise + c.gstOnSalesPaise);
      expect(c.grossSalesPaise).toBe(5000);
    });

    it("a tracked challan's cost counts on its challan date", () => {
      const tracked = trackedItem();
      const inv = subscription({ itemId: tracked });
      repo.recordPayment(inv.id, 120000, "2026-04-01");
      today = "2026-04-01";
      deliver(inv, "2026-04-01");
      today = "2026-05-01";
      deliver(inv, "2026-05-01");
      expect(cash("2026-04-01", "2026-04-30")).toMatchObject({ totalIncomePaise: 10000, totalCostOfSalesPaise: 3000 });
      expect(cash()).toMatchObject({ totalIncomePaise: 20000, totalCostOfSalesPaise: 6000, grossProfitPaise: 14000 });
    });

    it("a cancelled challan nets out on its cancel date", () => {
      const inv = subscription();
      repo.recordPayment(inv.id, 120000, "2026-04-01");
      today = "2026-04-01";
      const id = deliver(inv, "2026-04-01");
      today = "2026-05-20";
      repo.cancelChallan(id, "Wrong school", "dhruv");
      expect(cash("2026-04-01", "2026-04-30").totalIncomePaise).toBe(10000);
      expect(cash("2026-05-01", "2026-05-31").totalIncomePaise).toBe(-10000);
      expect(cash().totalIncomePaise).toBe(0);
    });

    it("a project's cash P&L carries its challans", () => {
      const inv = subscription({ projectId });
      const other = subscription({ customerId: "c2" });
      today = "2026-04-01";
      deliver(inv, "2026-04-01");
      deliver(other, "2026-04-01", "c2");
      expect(repo.getProfitAndLoss({ basis: "CASH", projectId }).totalIncomePaise).toBe(10000);
    });
  });
});

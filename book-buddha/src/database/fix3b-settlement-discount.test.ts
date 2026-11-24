import { describe, expect, it } from "vitest";
import { buildApi } from "../api/server.js";
import { AccountingRepository } from "./repository.js";
import { getCashFlow } from "./cash-flow.js";
import { todayAt } from "./test-clock.js";

/**
 * FIX-3b (owner rulings S20-1(4), S21-2, S21-3, S21-4(4)): a settlement discount on BOTH customer
 * receipts and supplier payments. Customer discounts post to a new "Discount Allowed" EXPENSE
 * account. Figures are PAISE (Rs 1,000 = 100,000), the rupee figure in a comment.
 */

function world() {
  const repository = new AccountingRepository(":memory:", todayAt("2026-05-20"));
  const companyId = repository.createCompany({ name: "Co", accountingBasis: "ACCRUAL" });
  const businessId = repository.createBusiness({ companyId, name: "Books" });
  const customerId = repository.createCustomer({ companyId, name: "Host School" });
  const supplierId = repository.createSupplier({ companyId, name: "Paper Co" });
  const item = repository.createItem({ companyId, name: "Design", unit: "job", trackStock: false });
  let counter = 0;
  const invoice = (paise: number): string => {
    counter += 1;
    const id = `inv-${counter}`;
    repository.saveDraft({
      id, number: `INV-00${counter}/25-26`, businessId, customerId, paymentAccount: "RECEIVABLES", status: "DRAFT",
      taxType: "NONE", taxRateBasisPoints: 0, invoiceDate: "2026-05-10",
      lines: [{ itemId: item, description: "Line", quantity: 1, unitPricePaise: paise }],
    });
    repository.finalizeInvoice(id);
    return id;
  };
  const bill = (paise: number): string => {
    counter += 1;
    const b = repository.createPurchaseBill({
      businessId, supplierId, number: `PB-00${counter}/25-26`, billDate: "2026-05-10", paymentAccount: "PAYABLES",
      lines: [{ itemId: item, description: "Line", quantity: 1, unitPricePaise: paise }],
    });
    repository.finalizePurchaseBill(b.id);
    return b.id;
  };
  const balance = (account: string): number =>
    (repository.db.prepare("SELECT COALESCE(SUM(debit_paise),0) - COALESCE(SUM(credit_paise),0) AS n FROM journal_lines WHERE account = ?").get(account) as { n: number }).n;
  const lines = (entryId: string) =>
    repository.db.prepare("SELECT account, debit_paise AS dr, credit_paise AS cr FROM journal_lines WHERE journal_entry_id = ? ORDER BY id").all(entryId);
  const description = (entryId: string): string =>
    (repository.db.prepare("SELECT description FROM journal_entries WHERE id = ?").get(entryId) as { description: string }).description;
  const outstanding = (invoiceId: string): number | undefined =>
    repository.getReceivables().find((r) => r.invoiceId === invoiceId)?.outstandingPaise;
  return { repository, businessId, customerId, supplierId, invoice, bill, balance, lines, description, outstanding };
}

describe("FIX-3b customer receipt with a settlement discount", () => {
  it("Rs 1,000 invoice, receipt Rs 980, remainder DISCOUNT: Dr money 980 / Dr Discount Allowed 20 / Cr Receivables 1,000", () => {
    const w = world();
    try {
      const id = w.invoice(100_000);
      const payment = w.repository.recordPayment(id, 98_000, undefined, {}, { remainder: "DISCOUNT" });
      expect(payment.settlementDiscountPaise).toBe(2_000);
      const entry = `je-payment-${payment.id}`;
      expect(w.lines(entry)).toEqual([
        { account: "CASH", dr: 98_000, cr: 0 },
        { account: "DISCOUNT_ALLOWED", dr: 2_000, cr: 0 },
        { account: "RECEIVABLES", dr: 0, cr: 100_000 },
      ]);
      expect(w.description(entry)).toBe("Payment for invoice INV-001/25-26 (settlement discount Rs 20.00)");
      expect(w.repository.listPayments(id)[0]?.settlementDiscountPaise).toBe(2_000);

      // Settled: nothing outstanding, not on receivables / open items, statement closes at nil.
      expect(w.outstanding(id)).toBeUndefined();
      expect(w.balance("RECEIVABLES")).toBe(0);
      const statement = w.repository.getCustomerStatement({ customerId: w.customerId });
      expect(statement.closingBalancePaise).toBe(0);
      expect(statement.documents.find((d) => d.documentId === id)?.outstandingPaise).toBe(0);
      expect(statement.rows.at(-1)?.balancePaise).toBe(0);

      // Cash flow: only the cash (980) is a receipt from customers, never the discount.
      const flow = getCashFlow(w.repository.db, { businessId: w.businessId });
      expect(flow.sections.operating).toEqual([
        { label: "Cash received from customers", inflowPaise: 98_000, outflowPaise: 0, netPaise: 98_000 },
      ]);
      expect(flow.tie.ok).toBe(true);

      // Trial balance: Discount Allowed carries a 20.00 debit.
      const tb = w.repository.getTrialBalance({ businessId: w.businessId }).find((r) => r.account === "DISCOUNT_ALLOWED");
      expect(tb?.debitPaise).toBe(2_000);

      // Cash basis: the discount is an expense on the receipt date and the invoice is fully recognised.
      const cash = w.repository.getProfitAndLoss({ basis: "CASH", fromDate: "2026-05-01", toDate: "2026-05-31", businessId: w.businessId });
      expect(cash.expenses.find((r) => r.account === "DISCOUNT_ALLOWED")?.balancePaise).toBe(2_000);
      expect(cash.income.find((r) => r.account === "SALES")?.creditPaise).toBe(100_000);
      expect(cash.netProfitPaise).toBe(98_000);
    } finally {
      w.repository.close();
    }
  });

  it("STILL_OWED (or omitted): the Rs 20 stays owed and nothing posts to Discount Allowed", () => {
    const w = world();
    try {
      const a = w.invoice(100_000);
      const pa = w.repository.recordPayment(a, 98_000, undefined, {}, { remainder: "STILL_OWED" });
      expect(w.outstanding(a)).toBe(2_000);
      const b = w.invoice(100_000);
      const pb = w.repository.recordPayment(b, 98_000);
      expect(w.outstanding(b)).toBe(2_000);
      for (const p of [pa, pb]) {
        expect(w.lines(`je-payment-${p.id}`).map((l) => (l as { account: string }).account)).toEqual(["CASH", "RECEIVABLES"]);
        expect(w.description(`je-payment-${p.id}`)).not.toContain("settlement discount");
        expect(p.settlementDiscountPaise).toBe(0);
      }
      expect(w.balance("DISCOUNT_ALLOWED")).toBe(0);
    } finally {
      w.repository.close();
    }
  });

  it("an explicit settlementDiscountPaise settles with the cash", () => {
    const w = world();
    try {
      const id = w.invoice(100_000);
      w.repository.recordPayment(id, 90_000, undefined, {}, { settlementDiscountPaise: 5_000 });
      expect(w.outstanding(id)).toBe(5_000);
      expect(w.balance("DISCOUNT_ALLOWED")).toBe(5_000);
    } finally {
      w.repository.close();
    }
  });

  it("cancelling the discounted receipt restores the full Rs 1,000 owed and nets Discount Allowed to nil", () => {
    const w = world();
    try {
      const id = w.invoice(100_000);
      const payment = w.repository.recordPayment(id, 98_000, undefined, {}, { remainder: "DISCOUNT" });
      w.repository.cancelPayment(payment.id, "wrong customer");
      expect(w.outstanding(id)).toBe(100_000);
      expect(w.balance("DISCOUNT_ALLOWED")).toBe(0);
      expect(w.balance("CASH")).toBe(0);
      expect(w.balance("RECEIVABLES")).toBe(100_000);
      expect(w.repository.getCustomerStatement({ customerId: w.customerId }).closingBalancePaise).toBe(100_000);
      expect(() => w.repository.getProfitAndLoss({ basis: "CASH", businessId: w.businessId })).not.toThrow();
    } finally {
      w.repository.close();
    }
  });

  it("refuses amount + discount over the outstanding, a remainder DISCOUNT with nothing left, and a clashing discount", () => {
    const w = world();
    try {
      const id = w.invoice(100_000);
      expect(() => w.repository.recordPayment(id, 99_000, undefined, {}, { settlementDiscountPaise: 2_000 })).toThrow(/cannot exceed/);
      expect(() => w.repository.recordPayment(id, 100_000, undefined, {}, { remainder: "DISCOUNT" })).toThrow(/Nothing is left/);
      expect(() => w.repository.recordPayment(id, 98_000, undefined, {}, { remainder: "DISCOUNT", settlementDiscountPaise: 1_000 })).toThrow(/does not match/);
      expect(() => w.repository.recordPayment(id, 98_000, undefined, {}, { settlementDiscountPaise: -1 })).toThrow(/non-negative/);
      expect(w.outstanding(id)).toBe(100_000);
      expect(w.balance("DISCOUNT_ALLOWED")).toBe(0);
    } finally {
      w.repository.close();
    }
  });

  it("a later payment cannot exceed what the discount left (nothing is owed)", () => {
    const w = world();
    try {
      const id = w.invoice(100_000);
      w.repository.recordPayment(id, 98_000, undefined, {}, { remainder: "DISCOUNT" });
      expect(() => w.repository.recordPayment(id, 100, undefined)).toThrow(/cannot exceed/);
    } finally {
      w.repository.close();
    }
  });
});

describe("FIX-3b supplier payment with remainder", () => {
  it("bill Rs 1,000, pay Rs 980, remainder DISCOUNT: Cr Discount Received 20, described, outstanding nil", () => {
    const w = world();
    try {
      const id = w.bill(100_000);
      const payment = w.repository.recordSupplierPayment({ billId: id, amountPaise: 98_000, remainder: "DISCOUNT" });
      expect(payment.settlementDiscountPaise).toBe(2_000);
      const entry = `je-supplier-payment-${payment.id}`;
      expect(w.lines(entry)).toEqual([
        { account: "PAYABLES", dr: 100_000, cr: 0 },
        { account: "CASH", dr: 0, cr: 98_000 },
        { account: "PURCHASE_DISCOUNT", dr: 0, cr: 2_000 },
      ]);
      expect(w.description(entry)).toBe("Supplier payment for PB-001/25-26 (settlement discount Rs 20.00)");
      expect(w.repository.getPurchaseBill(id).paidPaise).toBe(100_000);
      expect(w.repository.getPayables().find((r) => r.documentId === id)).toBeUndefined();
      expect(() => w.repository.recordSupplierPayment({ billId: id, amountPaise: 100, remainder: "DISCOUNT" })).toThrow(/Nothing is left/);
    } finally {
      w.repository.close();
    }
  });

  it("STILL_OWED leaves Rs 20 owed with no discount line", () => {
    const w = world();
    try {
      const id = w.bill(100_000);
      const payment = w.repository.recordSupplierPayment({ billId: id, amountPaise: 98_000, remainder: "STILL_OWED" });
      expect(payment.settlementDiscountPaise).toBe(0);
      expect(w.repository.getPayables().find((r) => r.documentId === id)?.outstandingPaise).toBe(2_000);
      expect(w.balance("PURCHASE_DISCOUNT")).toBe(0);
      expect(w.description(`je-supplier-payment-${payment.id}`)).toBe("Supplier payment for PB-001/25-26");
    } finally {
      w.repository.close();
    }
  });
});

describe("FIX-3b over HTTP", () => {
  it("POST /invoices/:id/payments with remainder DISCOUNT -> 201 and the entry; an unknown remainder -> 400", async () => {
    const w = world();
    const app = buildApi(w.repository, { __unsafeDisableAuthForTests: true });
    try {
      const id = w.invoice(100_000);
      const bad = await app.inject({ method: "POST", url: `/invoices/${id}/payments`, payload: { amountPaise: 98_000, remainder: "WHATEVER" } });
      expect(bad.statusCode).toBe(400);
      const ok = await app.inject({ method: "POST", url: `/invoices/${id}/payments`, payload: { amountPaise: 98_000, remainder: "DISCOUNT" } });
      expect(ok.statusCode).toBe(201);
      const body = ok.json() as { id: string; settlementDiscountPaise: number };
      expect(body.settlementDiscountPaise).toBe(2_000);
      expect(w.lines(`je-payment-${body.id}`)).toEqual([
        { account: "CASH", dr: 98_000, cr: 0 },
        { account: "DISCOUNT_ALLOWED", dr: 2_000, cr: 0 },
        { account: "RECEIVABLES", dr: 0, cr: 100_000 },
      ]);
      const list = await app.inject({ method: "GET", url: `/invoices/${id}/payments` });
      expect((list.json() as Array<{ settlementDiscountPaise: number }>)[0]?.settlementDiscountPaise).toBe(2_000);

      const billId = w.bill(100_000);
      const sBad = await app.inject({ method: "POST", url: "/supplier-payments", payload: { billId, amountPaise: 98_000, remainder: "NOPE" } });
      expect(sBad.statusCode).toBe(400);
      const sOk = await app.inject({ method: "POST", url: "/supplier-payments", payload: { billId, amountPaise: 98_000, remainder: "DISCOUNT" } });
      expect(sOk.statusCode).toBe(201);
      expect(sOk.json()).toMatchObject({ amountPaise: 98_000, settlementDiscountPaise: 2_000 });
    } finally {
      await app.close();
      w.repository.close();
    }
  });
});

import { describe, expect, it } from "vitest";
import { buildApi } from "../api/server.js";
import { AccountingRepository } from "./repository.js";
import { getCashFlow } from "./cash-flow.js";
import { todayAt } from "./test-clock.js";

/**
 * FIX-3c (owner rulings S21-2(5), S21-3): opening CREDIT balances - a customer we owe at the opening
 * date and a supplier who owes us - and refunds / receipts against them. Figures are PAISE
 * (Rs 5,000 = 500,000), the rupee figure in a comment. Today is 2026-05-20, so every date used here
 * is in an earlier month and carries confirmBackdatedMonth.
 */

const OPEN = "2026-03-31";
const CONFIRM = { confirmBackdatedMonth: true } as const;

function world() {
  const repository = new AccountingRepository(":memory:", todayAt("2026-05-20"));
  const companyId = repository.createCompany({ name: "Co", accountingBasis: "ACCRUAL" });
  const businessId = repository.createBusiness({ companyId, name: "Books" });
  const customerId = repository.createCustomer({ companyId, name: "Host School" });
  const supplierId = repository.createSupplier({ companyId, name: "Paper Co" });
  const item = repository.createItem({ companyId, name: "Design", unit: "job", trackStock: false });
  const now = new Date().toISOString();
  repository.db.prepare(
    "INSERT INTO chart_accounts (code, company_id, name, type, role, parent_code, active, created_at, updated_at) VALUES ('SBI', ?, 'SBI', 'ASSET', 'BANK', NULL, 1, ?, ?)",
  ).run(companyId, now, now);
  const lines = (entryId: string) =>
    repository.db.prepare("SELECT account, debit_paise AS dr, credit_paise AS cr FROM journal_lines WHERE journal_entry_id = ? ORDER BY id").all(entryId);
  const entryDate = (entryId: string): string =>
    (repository.db.prepare("SELECT entry_date FROM journal_entries WHERE id = ?").get(entryId) as { entry_date: string }).entry_date;
  const trial = (account: string) =>
    repository.getTrialBalance({ businessId }).find((r) => r.account === account);
  const saveCustomerCredit = (id = "occ-1", amountPaise = 500_000, asAt = OPEN): string =>
    repository.saveOpeningCustomerCredit({ id, businessId, customerId, asAt, amountPaise, ...CONFIRM });
  const saveSupplierCredit = (id = "osc-1", amountPaise = 200_000, asAt = OPEN): string =>
    repository.saveOpeningSupplierCredit({ id, businessId, supplierId, asAt, amountPaise, ...CONFIRM });
  return { repository, companyId, businessId, customerId, supplierId, item, lines, entryDate, trial, saveCustomerCredit, saveSupplierCredit };
}

describe("FIX-3c opening customer credit", () => {
  it("Rs 5,000 in credit at 2026-03-31: Dr Opening Balance Equity / Cr Customer Credits, dated as-at", () => {
    const w = world();
    try {
      const id = w.saveCustomerCredit();
      const entry = `je-opening-customer-credit-${id}`;
      expect(w.lines(entry)).toEqual([
        { account: "OPENING_BALANCE_EQUITY", dr: 500_000, cr: 0 },
        { account: "CUSTOMER_CREDITS", dr: 0, cr: 500_000 },
      ]);
      expect(w.entryDate(entry)).toBe(OPEN);
      expect(w.trial("CUSTOMER_CREDITS")?.creditPaise).toBe(500_000);
      expect(w.repository.listOpeningCustomerCredits(w.businessId)).toMatchObject([
        { id, amountPaise: 500_000, refundedPaise: 0, outstandingPaise: 500_000, reversedAt: null },
      ]);
    } finally {
      w.repository.close();
    }
  });

  it("refund Rs 3,000 on 2026-04-10 from SBI: Dr Customer Credits / Cr SBI; Rs 2,000 outstanding; statement -5,000, +3,000, closing -2,000", () => {
    const w = world();
    try {
      const id = w.saveCustomerCredit();
      const entry = w.repository.refundOpeningCustomerCredit({
        id: "ref-1", openingCustomerCreditId: id, amountPaise: 300_000, refundedOn: "2026-04-10", moneyAccount: "SBI", ...CONFIRM,
      });
      expect(w.lines(entry.id)).toEqual([
        { account: "CUSTOMER_CREDITS", dr: 300_000, cr: 0 },
        { account: "SBI", dr: 0, cr: 300_000 },
      ]);
      expect(w.entryDate(entry.id)).toBe("2026-04-10");
      expect(w.repository.listOpeningCustomerCredits(w.businessId)[0]).toMatchObject({ refundedPaise: 300_000, outstandingPaise: 200_000 });
      expect(w.trial("CUSTOMER_CREDITS")?.creditPaise).toBe(200_000);

      const statement = w.repository.getCustomerStatement({ customerId: w.customerId });
      expect(statement.rows.map((r) => [r.type, r.date, r.amountPaise, r.balancePaise])).toEqual([
        ["OPENING_CREDIT", OPEN, -500_000, -500_000],
        ["OPENING_CREDIT_REFUND", "2026-04-10", 300_000, -200_000],
      ]);
      expect(statement.closingBalancePaise).toBe(-200_000);
      // Not an open item: receivables never list what we owe.
      expect(w.repository.getReceivables()).toEqual([]);
      expect(w.repository.getOpenCustomerItems({ businessId: w.businessId })).toEqual([]);
    } finally {
      w.repository.close();
    }
  });

  it("a full refund brings the statement back to nil", () => {
    const w = world();
    try {
      const id = w.saveCustomerCredit();
      w.repository.refundOpeningCustomerCredit({ id: "ref-1", openingCustomerCreditId: id, amountPaise: 500_000, refundedOn: "2026-04-10", paymentAccount: "CASH", ...CONFIRM });
      expect(w.repository.getCustomerStatement({ customerId: w.customerId }).closingBalancePaise).toBe(0);
      expect(w.trial("CUSTOMER_CREDITS")).toMatchObject({ debitPaise: 0, creditPaise: 0 });
    } finally {
      w.repository.close();
    }
  });

  it("refuses: no account, dated on/before the opening date, over the outstanding, a reversed credit", () => {
    const w = world();
    try {
      const id = w.saveCustomerCredit();
      const refund = (over: Record<string, unknown>) =>
        w.repository.refundOpeningCustomerCredit({
          id: `ref-${Math.random()}`, openingCustomerCreditId: id, amountPaise: 100_000, refundedOn: "2026-04-10", moneyAccount: "SBI", ...CONFIRM, ...over,
        });
      expect(() => refund({ moneyAccount: undefined })).toThrow("Pick the account the refund was paid from.");
      expect(() => refund({ refundedOn: OPEN })).toThrow(/on or before the opening date/);
      expect(() => refund({ amountPaise: 500_001 })).toThrow(/exceeds it/);
      refund({ amountPaise: 400_000 });
      expect(() => refund({ amountPaise: 100_001 })).toThrow(/Only Rs 1,000 is outstanding/);
      // Nothing was posted by the refused ones.
      expect(w.trial("CUSTOMER_CREDITS")?.creditPaise).toBe(100_000);
    } finally {
      w.repository.close();
    }
  });

  it("reverse: refused once a refund exists; works before any refund (and frees the customer)", () => {
    const w = world();
    try {
      const id = w.saveCustomerCredit();
      w.repository.refundOpeningCustomerCredit({ id: "ref-1", openingCustomerCreditId: id, amountPaise: 100_000, refundedOn: "2026-04-10", moneyAccount: "SBI", ...CONFIRM });
      expect(() => w.repository.reverseOpeningCustomerCredit({ id, reversedOn: "2026-04-11", ...CONFIRM })).toThrow(/refunds recorded against it/);

      const w2 = world();
      try {
        const id2 = w2.saveCustomerCredit();
        w2.repository.reverseOpeningCustomerCredit({ id: id2, reversedOn: "2026-04-01", ...CONFIRM });
        expect(w2.trial("CUSTOMER_CREDITS")).toMatchObject({ debitPaise: 0, creditPaise: 0 });
        expect(w2.repository.listOpeningCustomerCredits(w2.businessId)[0]).toMatchObject({ reversedAt: "2026-04-01", outstandingPaise: 0 });
        expect(w2.repository.getCustomerStatement({ customerId: w2.customerId }).rows).toEqual([]);
        expect(() => w2.repository.refundOpeningCustomerCredit({ id: "r", openingCustomerCreditId: id2, amountPaise: 1, refundedOn: "2026-04-10", moneyAccount: "SBI", ...CONFIRM })).toThrow(/reversed/);
        // A corrected credit can be entered after the reversal.
        w2.saveCustomerCredit("occ-2", 400_000);
      } finally {
        w2.repository.close();
      }
    } finally {
      w.repository.close();
    }
  });

  it("a customer is owing OR in credit, never both (both directions)", () => {
    const a = world();
    try {
      a.repository.saveOpeningCustomerBalance({ id: "ocb-1", businessId: a.businessId, customerId: a.customerId, asAt: OPEN, amountPaise: 100_000, incomePaise: 0, ...CONFIRM });
      expect(() => a.saveCustomerCredit()).toThrow(
        "This customer already has an opening balance that they owe; a customer is either owing or in credit at the opening date.",
      );
    } finally {
      a.repository.close();
    }
    const b = world();
    try {
      b.saveCustomerCredit();
      expect(() =>
        b.repository.saveOpeningCustomerBalance({ id: "ocb-1", businessId: b.businessId, customerId: b.customerId, asAt: OPEN, amountPaise: 100_000, incomePaise: 0, ...CONFIRM }),
      ).toThrow(/already has an opening credit/);
      // One live credit per customer too.
      expect(() => b.saveCustomerCredit("occ-2")).toThrow(/already has an opening credit/);
    } finally {
      b.repository.close();
    }
  });

  it("a business whose only opening set is a credit has an opening date: earlier documents need a confirm; another date is refused", () => {
    const w = world();
    try {
      w.saveCustomerCredit();
      expect(w.repository.openingDateOf(w.businessId)).toBe(OPEN);
      w.repository.saveDraft({
        id: "inv-1", number: "INV-001/25-26", businessId: w.businessId, customerId: w.customerId, paymentAccount: "RECEIVABLES", status: "DRAFT",
        taxType: "NONE", taxRateBasisPoints: 0, invoiceDate: "2026-03-15",
        lines: [{ itemId: w.item, description: "Line", quantity: 1, unitPricePaise: 100_000 }],
      });
      expect(() => w.repository.finalizeInvoice("inv-1", { confirmBackdatedMonth: true })).toThrow(/on or before your opening date \(31 March 2026\)/);
      expect(() => w.repository.finalizeInvoice("inv-1", { confirmBackdatedMonth: true, confirmBeforeOpening: true })).not.toThrow();

      expect(() =>
        w.repository.saveOpeningBalances({ id: "ob-1", businessId: w.businessId, asAt: "2026-04-30", lines: [{ account: "CASH", debitPaise: 100, creditPaise: 0 }], ...CONFIRM }),
      ).toThrow(/Your opening date is 31 March 2026/);
      // The same date is fine.
      w.repository.saveOpeningBalances({ id: "ob-2", businessId: w.businessId, asAt: OPEN, lines: [{ account: "CASH", debitPaise: 100, creditPaise: 0 }], confirmOpeningOverlap: true, ...CONFIRM });
    } finally {
      w.repository.close();
    }
  });

  it("an opening credit on a different date from the existing opening set is refused", () => {
    const w = world();
    try {
      w.repository.saveOpeningBalances({ id: "ob-1", businessId: w.businessId, asAt: OPEN, lines: [{ account: "CASH", debitPaise: 100, creditPaise: 0 }], ...CONFIRM });
      expect(() => w.saveCustomerCredit("occ-1", 500_000, "2026-04-30")).toThrow(/Your opening date is 31 March 2026/);
    } finally {
      w.repository.close();
    }
  });
});

describe("FIX-3c opening supplier credit", () => {
  it("supplier owes us Rs 2,000: Dr Supplier Credits / Cr OBE; Rs 2,000 received into CASH on 2026-04-05: Dr CASH / Cr Supplier Credits; outstanding 0", () => {
    const w = world();
    try {
      const id = w.saveSupplierCredit();
      const entry = `je-opening-supplier-credit-${id}`;
      expect(w.lines(entry)).toEqual([
        { account: "SUPPLIER_CREDITS", dr: 200_000, cr: 0 },
        { account: "OPENING_BALANCE_EQUITY", dr: 0, cr: 200_000 },
      ]);
      expect(w.entryDate(entry)).toBe(OPEN);
      expect(w.repository.getSupplierStatement(w.supplierId).closingBalancePaise).toBe(-200_000);

      const receipt = w.repository.receiveOpeningSupplierCredit({
        id: "rec-1", openingSupplierCreditId: id, amountPaise: 200_000, receivedOn: "2026-04-05", moneyAccount: "CASH", ...CONFIRM,
      });
      expect(w.lines(receipt.id)).toEqual([
        { account: "CASH", dr: 200_000, cr: 0 },
        { account: "SUPPLIER_CREDITS", dr: 0, cr: 200_000 },
      ]);
      expect(w.repository.listOpeningSupplierCredits(w.businessId)[0]).toMatchObject({ receivedPaise: 200_000, outstandingPaise: 0 });
      const statement = w.repository.getSupplierStatement(w.supplierId);
      expect(statement.rows.map((r) => [r.type, r.date, r.amountPaise, r.balancePaise])).toEqual([
        ["OPENING_CREDIT", OPEN, -200_000, -200_000],
        ["OPENING_CREDIT_RECEIPT", "2026-04-05", 200_000, 0],
      ]);
      expect(statement.closingBalancePaise).toBe(0);
      // Not an open item: payables never list what is owed to us.
      expect(w.repository.getPayables()).toEqual([]);
      expect(w.repository.getOpenSupplierItems({ businessId: w.businessId })).toEqual([]);
    } finally {
      w.repository.close();
    }
  });

  it("refuses: no account, on/before the opening date, over the outstanding; reverse refused after a receipt", () => {
    const w = world();
    try {
      const id = w.saveSupplierCredit();
      const receive = (over: Record<string, unknown>) =>
        w.repository.receiveOpeningSupplierCredit({
          id: `rec-${Math.random()}`, openingSupplierCreditId: id, amountPaise: 50_000, receivedOn: "2026-04-05", moneyAccount: "CASH", ...CONFIRM, ...over,
        });
      expect(() => receive({ moneyAccount: undefined })).toThrow("Pick the account the money was received into.");
      expect(() => receive({ receivedOn: OPEN })).toThrow(/on or before the opening date/);
      expect(() => receive({ amountPaise: 200_001 })).toThrow(/exceeds it/);
      receive({});
      expect(() => w.repository.reverseOpeningSupplierCredit({ id, reversedOn: "2026-04-06", ...CONFIRM })).toThrow(/receipts recorded against it/);
    } finally {
      w.repository.close();
    }
  });

  it("reverse before any receipt works; a supplier is owed OR in debit, never both", () => {
    const w = world();
    try {
      const id = w.saveSupplierCredit();
      w.repository.reverseOpeningSupplierCredit({ id, reversedOn: "2026-04-01", ...CONFIRM });
      expect(w.trial("SUPPLIER_CREDITS")).toMatchObject({ debitPaise: 0, creditPaise: 0 });
      w.repository.saveOpeningSupplierBalance({ id: "osb-1", businessId: w.businessId, supplierId: w.supplierId, asAt: OPEN, amountPaise: 100_000, ...CONFIRM });
      expect(() => w.saveSupplierCredit("osc-2")).toThrow(/already has an opening balance that we owe/);
    } finally {
      w.repository.close();
    }
    const b = world();
    try {
      b.saveSupplierCredit();
      expect(() =>
        b.repository.saveOpeningSupplierBalance({ id: "osb-1", businessId: b.businessId, supplierId: b.supplierId, asAt: OPEN, amountPaise: 100_000, ...CONFIRM }),
      ).toThrow(/already has an opening credit/);
    } finally {
      b.repository.close();
    }
  });
});

describe("FIX-3c cash flow", () => {
  it("April 2026: customer refund 3,000 out, supplier receipt 2,000 in, both operating; opening entries are not flows", () => {
    const w = world();
    try {
      const cc = w.saveCustomerCredit();
      const sc = w.saveSupplierCredit();
      w.repository.refundOpeningCustomerCredit({ id: "ref-1", openingCustomerCreditId: cc, amountPaise: 300_000, refundedOn: "2026-04-10", moneyAccount: "SBI", ...CONFIRM });
      w.repository.receiveOpeningSupplierCredit({ id: "rec-1", openingSupplierCreditId: sc, amountPaise: 200_000, receivedOn: "2026-04-05", moneyAccount: "CASH", ...CONFIRM });

      const april = getCashFlow(w.repository.db, { businessId: w.businessId, from: "2026-04-01", to: "2026-04-30" });
      expect(april.openingCashPaise).toBe(0);
      expect(april.sections.operating).toEqual([
        { label: "Cash received from customers", inflowPaise: 0, outflowPaise: 300_000, netPaise: -300_000 },
        { label: "Cash paid to suppliers", inflowPaise: 200_000, outflowPaise: 0, netPaise: 200_000 },
      ]);
      expect(april.sections.investing).toEqual([]);
      expect(april.sections.financing).toEqual([]);
      expect(april.netChangePaise).toBe(-100_000);
      expect(april.tie.ok).toBe(true);

      // The opening entries themselves (dated 2026-03-31) move no cash: March shows no flow at all.
      const march = getCashFlow(w.repository.db, { businessId: w.businessId, from: "2026-03-01", to: "2026-03-31" });
      expect(march.sections.operating).toEqual([]);
      expect(march.netChangePaise).toBe(0);
      expect(march.tie.ok).toBe(true);
    } finally {
      w.repository.close();
    }
  });
});

describe("FIX-3c routes", () => {
  it("save and refund over HTTP are 201; a refund with no account is 400 with the message", async () => {
    const w = world();
    const app = buildApi(w.repository, { __unsafeDisableAuthForTests: true });
    try {
      const saved = await app.inject({
        method: "POST", url: "/opening-customer-credits",
        payload: { businessId: w.businessId, customerId: w.customerId, asAt: OPEN, amountPaise: 500_000, confirmBackdatedMonth: true },
      });
      expect(saved.statusCode).toBe(201);
      const id = saved.json<{ id: string }>().id;

      const listed = await app.inject({ method: "GET", url: `/opening-customer-credits?businessId=${w.businessId}` });
      expect(listed.json<Array<{ outstandingPaise: number }>>()[0]?.outstandingPaise).toBe(500_000);

      const noAccount = await app.inject({
        method: "POST", url: `/opening-customer-credits/${id}/refunds`,
        payload: { amountPaise: 300_000, refundedOn: "2026-04-10", confirmBackdatedMonth: true },
      });
      expect(noAccount.statusCode).toBe(400);
      expect(noAccount.json<{ error: string }>().error).toBe("Pick the account the refund was paid from.");

      const refunded = await app.inject({
        method: "POST", url: `/opening-customer-credits/${id}/refunds`,
        payload: { amountPaise: 300_000, refundedOn: "2026-04-10", moneyAccount: "SBI", confirmBackdatedMonth: true },
      });
      expect(refunded.statusCode).toBe(201);

      const reverse = await app.inject({ method: "POST", url: `/opening-customer-credits/${id}/reverse`, payload: { reversedOn: "2026-04-11", confirmBackdatedMonth: true } });
      expect(reverse.statusCode).toBe(400);

      const supplier = await app.inject({
        method: "POST", url: "/opening-supplier-credits",
        payload: { businessId: w.businessId, supplierId: w.supplierId, asAt: OPEN, amountPaise: 200_000, confirmBackdatedMonth: true },
      });
      expect(supplier.statusCode).toBe(201);
      const sid = supplier.json<{ id: string }>().id;
      const noAccountS = await app.inject({
        method: "POST", url: `/opening-supplier-credits/${sid}/receipts`,
        payload: { amountPaise: 200_000, receivedOn: "2026-04-05", confirmBackdatedMonth: true },
      });
      expect(noAccountS.statusCode).toBe(400);
      expect(noAccountS.json<{ error: string }>().error).toBe("Pick the account the money was received into.");
      const received = await app.inject({
        method: "POST", url: `/opening-supplier-credits/${sid}/receipts`,
        payload: { amountPaise: 200_000, receivedOn: "2026-04-05", moneyAccount: "CASH", confirmBackdatedMonth: true },
      });
      expect(received.statusCode).toBe(201);
      const listedS = await app.inject({ method: "GET", url: `/opening-supplier-credits?businessId=${w.businessId}` });
      expect(listedS.json<Array<{ outstandingPaise: number }>>()[0]?.outstandingPaise).toBe(0);

      const unknown = await app.inject({
        method: "POST", url: "/opening-customer-credits",
        payload: { businessId: "nope", customerId: w.customerId, asAt: OPEN, amountPaise: 1, confirmBackdatedMonth: true },
      });
      expect(unknown.statusCode).toBe(400);
    } finally {
      await app.close();
      w.repository.close();
    }
  });
});

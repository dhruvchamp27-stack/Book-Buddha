import { describe, expect, it } from "vitest";
import { AccountingRepository } from "./repository.js";
import { buildCustomerStatement } from "./reports-customers.js";
import { todayAt } from "./test-clock.js";

/**
 * A2 slice 1, task 3: cancel an opening-credit refund and an opening supplier-credit receipt, by reversal.
 *
 * Hand figures (paise): opening credit 50,000 at 2025-03-31, refund / receipt 20,000 on 2025-04-10,
 * cancelled on 2025-05-02. The cancel puts the 20,000 back: money account and Customer / Supplier
 * Credits return to where they were before the refund, and the outstanding is 50,000 again.
 */

const CONFIRM = { confirmBackdatedMonth: true } as const;

function world() {
  const r = new AccountingRepository(":memory:", todayAt("2025-05-02"));
  const companyId = r.createCompany({ name: "Co", accountingBasis: "ACCRUAL" });
  const businessId = r.createBusiness({ companyId, name: "Books" });
  const customerId = r.createCustomer({ companyId, name: "Host School" });
  const supplierId = r.createSupplier({ companyId, name: "Paper Co" });
  const bal = (account: string): number =>
    (r.db.prepare("SELECT COALESCE(SUM(debit_paise), 0) - COALESCE(SUM(credit_paise), 0) AS b FROM journal_lines WHERE account = ?").get(account) as { b: number }).b;
  const audit = (action: string): number =>
    (r.db.prepare("SELECT COUNT(*) AS n FROM audit_events WHERE action = ?").get(action) as { n: number }).n;
  /** Credit 50,000, refund 20,000 CASH on 10 Apr. */
  const customerSide = () => {
    const creditId = r.saveOpeningCustomerCredit({ id: "occ-1", businessId, customerId, asAt: "2025-03-31", amountPaise: 50_000, ...CONFIRM });
    r.refundOpeningCustomerCredit({ id: "ref-1", openingCustomerCreditId: creditId, amountPaise: 20_000, refundedOn: "2025-04-10", moneyAccount: "CASH", ...CONFIRM });
    return creditId;
  };
  const supplierSide = () => {
    const creditId = r.saveOpeningSupplierCredit({ id: "osc-1", businessId, supplierId, asAt: "2025-03-31", amountPaise: 50_000, ...CONFIRM });
    r.receiveOpeningSupplierCredit({ id: "rec-1", openingSupplierCreditId: creditId, amountPaise: 20_000, receivedOn: "2025-04-10", moneyAccount: "CASH", ...CONFIRM });
    return creditId;
  };
  return { r, businessId, customerId, supplierId, bal, audit, customerSide, supplierSide };
}

describe("A2: cancel an opening customer-credit refund", () => {
  it("cancels an opening-credit refund", () => {
    const w = world();
    w.customerSide();
    expect(w.bal("CASH")).toBe(-20_000);
    expect(w.bal("CUSTOMER_CREDITS")).toBe(-30_000);

    const reversal = w.r.cancelOpeningCustomerCreditRefund("ref-1", "paid in error");
    expect(reversal.id).toBe("je-opening-credit-refund-ref-1-reversal");
    expect(w.bal("CASH")).toBe(0);
    expect(w.bal("CUSTOMER_CREDITS")).toBe(-50_000);
    expect(w.r.listOpeningCustomerCredits(w.businessId)[0]).toMatchObject({ refundedPaise: 0, outstandingPaise: 50_000 });

    const statement = buildCustomerStatement(w.r.db, { customerId: w.customerId });
    expect(statement.closingBalancePaise).toBe(-50_000);
    expect(statement.rows.map((x) => x.type)).toEqual(["OPENING_CREDIT"]);

    const row = w.r.db.prepare("SELECT cancelled_on, cancellation_reason, reversal_entry_id FROM opening_customer_credit_refunds WHERE id = 'ref-1'").get();
    expect(row).toEqual({ cancelled_on: "2025-05-02", cancellation_reason: "paid in error", reversal_entry_id: "je-opening-credit-refund-ref-1-reversal" });
    expect(w.audit("OPENING_CUSTOMER_CREDIT_REFUND_CANCELLED")).toBe(1);
  });

  it("refuses a second cancel", () => {
    const w = world();
    w.customerSide();
    w.r.cancelOpeningCustomerCreditRefund("ref-1");
    expect(() => w.r.cancelOpeningCustomerCreditRefund("ref-1")).toThrow("Refund ref-1 was already cancelled on 2025-05-02.");
  });

  it("refuses an unknown id", () => {
    const w = world();
    expect(() => w.r.cancelOpeningCustomerCreditRefund("nope")).toThrow("No refund nope.");
  });

  it("the opening credit can then be reversed", () => {
    const w = world();
    const creditId = w.customerSide();
    expect(() => w.r.reverseOpeningCustomerCredit({ id: creditId, reversedOn: "2025-05-02" })).toThrow(/has refunds recorded against it/);
    w.r.cancelOpeningCustomerCreditRefund("ref-1");
    w.r.reverseOpeningCustomerCredit({ id: creditId, reversedOn: "2025-05-02" });
    expect(w.bal("CUSTOMER_CREDITS")).toBe(0);
  });

  it("a refund can be recorded again after the cancel", () => {
    const w = world();
    const creditId = w.customerSide();
    w.r.cancelOpeningCustomerCreditRefund("ref-1");
    // The cancelled 20,000 is not counted, so the full 50,000 can be refunded.
    w.r.refundOpeningCustomerCredit({ id: "ref-2", openingCustomerCreditId: creditId, amountPaise: 50_000, refundedOn: "2025-04-20", moneyAccount: "CASH", ...CONFIRM });
    expect(w.r.listOpeningCustomerCredits(w.businessId)[0]).toMatchObject({ refundedPaise: 50_000, outstandingPaise: 0 });
  });
});

describe("A2: cancel an opening supplier-credit receipt", () => {
  it("cancels a receipt", () => {
    const w = world();
    w.supplierSide();
    expect(w.bal("CASH")).toBe(20_000);
    expect(w.bal("SUPPLIER_CREDITS")).toBe(30_000);

    const reversal = w.r.cancelOpeningSupplierCreditReceipt("rec-1", "wrong supplier");
    expect(reversal.id).toBe("je-opening-credit-receipt-rec-1-reversal");
    expect(w.bal("CASH")).toBe(0);
    expect(w.bal("SUPPLIER_CREDITS")).toBe(50_000);
    expect(w.r.listOpeningSupplierCredits(w.businessId)[0]).toMatchObject({ receivedPaise: 0, outstandingPaise: 50_000 });

    const statement = w.r.getSupplierStatement(w.supplierId);
    expect(statement.closingBalancePaise).toBe(-50_000);
    expect(statement.rows.map((x) => x.type)).not.toContain("OPENING_CREDIT_RECEIPT");

    const row = w.r.db.prepare("SELECT cancelled_on, cancellation_reason, reversal_entry_id FROM opening_supplier_credit_receipts WHERE id = 'rec-1'").get();
    expect(row).toEqual({ cancelled_on: "2025-05-02", cancellation_reason: "wrong supplier", reversal_entry_id: "je-opening-credit-receipt-rec-1-reversal" });
    expect(w.audit("OPENING_SUPPLIER_CREDIT_RECEIPT_CANCELLED")).toBe(1);
  });

  it("refuses a second cancel and an unknown id", () => {
    const w = world();
    w.supplierSide();
    w.r.cancelOpeningSupplierCreditReceipt("rec-1");
    expect(() => w.r.cancelOpeningSupplierCreditReceipt("rec-1")).toThrow("Receipt rec-1 was already cancelled on 2025-05-02.");
    expect(() => w.r.cancelOpeningSupplierCreditReceipt("nope")).toThrow("No receipt nope.");
  });

  it("the opening supplier credit can then be reversed", () => {
    const w = world();
    const creditId = w.supplierSide();
    expect(() => w.r.reverseOpeningSupplierCredit({ id: creditId, reversedOn: "2025-05-02" })).toThrow(/has receipts recorded against it/);
    w.r.cancelOpeningSupplierCreditReceipt("rec-1");
    w.r.reverseOpeningSupplierCredit({ id: creditId, reversedOn: "2025-05-02" });
    expect(w.bal("SUPPLIER_CREDITS")).toBe(0);
  });
});

describe("A2: opening refund and receipt lists", () => {
  it("lists with cancel state", () => {
    const w = world();
    const cc = w.customerSide();
    const sc = w.supplierSide();
    expect(w.r.listOpeningCustomerCreditRefunds(cc)).toEqual([
      { id: "ref-1", amountPaise: 20_000, date: "2025-04-10", moneyAccount: "CASH", paymentMode: null, paymentReference: null, cancelledOn: null, cancellationReason: null },
    ]);
    w.r.cancelOpeningCustomerCreditRefund("ref-1", "oops");
    w.r.cancelOpeningSupplierCreditReceipt("rec-1");
    expect(w.r.listOpeningCustomerCreditRefunds(cc)[0]).toMatchObject({ cancelledOn: "2025-05-02", cancellationReason: "oops" });
    expect(w.r.listOpeningSupplierCreditReceipts(sc)).toMatchObject([
      { id: "rec-1", amountPaise: 20_000, date: "2025-04-10", cancelledOn: "2025-05-02", cancellationReason: null },
    ]);
  });
});

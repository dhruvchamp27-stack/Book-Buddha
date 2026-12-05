import { describe, expect, it } from "vitest";
import { AccountingRepository } from "./repository.js";
import { todayAt } from "./test-clock.js";

/** B1: every invoice row carries its money (whole paise) and a list status. Today is 2025-10-31. */

function world() {
  const repository = new AccountingRepository(":memory:", todayAt("2025-10-31"));
  const companyId = repository.createCompany({ name: "Co", accountingBasis: "ACCRUAL" });
  const businessId = repository.createBusiness({ companyId, name: "Books" });
  const customerId = repository.createCustomer({ companyId, name: "Host School" });
  const item = repository.createItem({ companyId, name: "Design", unit: "job", trackStock: false });
  let counter = 0;
  const make = (options: { paise?: number; dueDate?: string | undefined; cash?: boolean; finalize?: boolean } = {}): string => {
    counter += 1;
    const id = `inv-${counter}`;
    repository.saveDraft({
      id, number: `INV-00${counter}/25-26`, businessId, customerId,
      paymentAccount: options.cash === true ? "CASH" : "RECEIVABLES", status: "DRAFT",
      taxType: "NONE", taxRateBasisPoints: 0, invoiceDate: "2025-10-01",
      ...(options.dueDate === undefined ? {} : { dueDate: options.dueDate }),
      lines: [{ itemId: item, description: "Line", quantity: 1, unitPricePaise: options.paise ?? 100_000 }],
    });
    if (options.finalize !== false) repository.finalizeInvoice(id);
    return id;
  };
  const row = (id: string) => {
    const found = repository.listInvoices().find((r) => r.id === id);
    if (found === undefined) throw new Error("row missing");
    return found;
  };
  return { repository, businessId, customerId, item, make, row };
}

describe("B1 invoice list rows carry money and list status", () => {
  it("draft row: total 100000, paid 0, balance 100000, listStatus DRAFT, daysOverdue null", () => {
    const w = world();
    const r = w.row(w.make({ finalize: false, dueDate: "2025-10-20" }));
    expect(r).toMatchObject({ totalPaise: 100_000, creditedPaise: 0, paidPaise: 0, balanceDuePaise: 100_000, listStatus: "DRAFT", daysOverdue: null });
  });

  it("issued, unpaid, due 2025-10-20: balance 100000, ISSUED, daysOverdue 11", () => {
    const w = world();
    const r = w.row(w.make({ dueDate: "2025-10-20" }));
    expect(r).toMatchObject({ totalPaise: 100_000, paidPaise: 0, balanceDuePaise: 100_000, listStatus: "ISSUED", daysOverdue: 11 });
  });

  it("due in the future or on today: not overdue", () => {
    const w = world();
    expect(w.row(w.make({ dueDate: "2025-10-31" })).daysOverdue).toBeNull();
    expect(w.row(w.make({ dueDate: "2025-11-15" })).daysOverdue).toBeNull();
  });

  it("part paid 40000: paid 40000, balance 60000, PARTLY_PAID", () => {
    const w = world();
    const id = w.make({ dueDate: "2025-10-20" });
    w.repository.recordPayment(id, 40_000);
    expect(w.row(id)).toMatchObject({ paidPaise: 40_000, balanceDuePaise: 60_000, listStatus: "PARTLY_PAID", daysOverdue: 11 });
  });

  it("fully paid: balance 0, PAID, not overdue", () => {
    const w = world();
    const id = w.make({ dueDate: "2025-10-20" });
    w.repository.recordPayment(id, 100_000);
    expect(w.row(id)).toMatchObject({ paidPaise: 100_000, balanceDuePaise: 0, listStatus: "PAID", daysOverdue: null });
  });

  it("payment then cancelled payment: back to ISSUED, balance 100000", () => {
    const w = world();
    const id = w.make();
    const payment = w.repository.recordPayment(id, 40_000);
    w.repository.cancelPayment(payment.id);
    expect(w.row(id)).toMatchObject({ paidPaise: 0, balanceDuePaise: 100_000, listStatus: "ISSUED" });
  });

  it("credit note 20000 on unpaid invoice: credited 20000, balance 80000, ISSUED", () => {
    const w = world();
    const id = w.make();
    w.repository.saveCreditNote({
      id: "cn1", invoiceId: id, number: "CN-1", reason: "Return", status: "DRAFT",
      lines: [{ itemId: w.item, description: "Returned", quantity: 1, unitPricePaise: 20_000 }],
    });
    w.repository.finalizeCreditNote("cn1");
    expect(w.row(id)).toMatchObject({ totalPaise: 100_000, creditedPaise: 20_000, balanceDuePaise: 80_000, listStatus: "ISSUED" });
  });

  it("CASH invoice: paid 100000, balance 0, PAID", () => {
    const w = world();
    const r = w.row(w.make({ cash: true }));
    expect(r).toMatchObject({ totalPaise: 100_000, creditedPaise: 0, paidPaise: 100_000, balanceDuePaise: 0, listStatus: "PAID", daysOverdue: null });
  });

  it("cancelled invoice: CANCELLED, balance 0, never negative", () => {
    const w = world();
    const id = w.make({ dueDate: "2025-10-20" });
    w.repository.cancelInvoice(id);
    expect(w.row(id)).toMatchObject({ listStatus: "CANCELLED", balanceDuePaise: 0, daysOverdue: null });
  });

  it("cancelled invoice that once had a payment (cancelled first) and a cancelled cash sale: balance 0", () => {
    const w = world();
    const id = w.make();
    const payment = w.repository.recordPayment(id, 100_000);
    w.repository.cancelPayment(payment.id);
    w.repository.cancelInvoice(id);
    expect(w.row(id)).toMatchObject({ listStatus: "CANCELLED", balanceDuePaise: 0 });
    const cashId = w.make({ cash: true });
    w.repository.cancelInvoice(cashId);
    expect(w.row(cashId)).toMatchObject({ listStatus: "CANCELLED", balanceDuePaise: 0 });
    expect(w.row(cashId).balanceDuePaise).toBeGreaterThanOrEqual(0);
  });

  it("no due date: daysOverdue null", () => {
    const w = world();
    expect(w.row(w.make()).daysOverdue).toBeNull();
  });

  it("settlement discount 5000 with receipt 95000: balance 0, PAID", () => {
    const w = world();
    const id = w.make();
    w.repository.recordPayment(id, 95_000, undefined, {}, { remainder: "DISCOUNT" });
    expect(w.row(id)).toMatchObject({ paidPaise: 100_000, balanceDuePaise: 0, listStatus: "PAID" });
  });
});

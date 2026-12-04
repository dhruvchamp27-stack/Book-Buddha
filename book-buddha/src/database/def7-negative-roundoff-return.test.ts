import { describe, expect, it } from "vitest";
import { AccountingRepository } from "./repository.js";
import { todayAt } from "./test-clock.js";

/**
 * DEF-7 (acceptance F4): a COMPLETING purchase return was refused for ever when the bill's typed
 * round-off was negative. Worked by hand (TST-I-4, Bill 3):
 *
 *   Bill: Paper Rs 100.00 + Pin Rs 0.20, typed round-off -0.30, payable Rs 99.90.
 *   Return 1 (Paper): Dr Payables 99.90 / Dr Supplier Credits 0.10 / Cr Expense 100.00.
 *   Return 2 (Pin, completes the bill): owed back = 0.20 - 0.30 = -0.10, so the party side is a
 *     CREDIT: Dr Round off 0.30 / Cr Expense 0.20 / Cr Supplier Credits 0.10.
 *   Afterwards Payables 0, Supplier Credits 0, Round off 0, Expense 0.
 */

function setup() {
  const repository = new AccountingRepository(":memory:", todayAt("2026-05-10"));
  const companyId = repository.createCompany({ name: "Co", accountingBasis: "ACCRUAL" });
  const businessId = repository.createBusiness({ companyId, name: "Books" });
  const supplierId = repository.createSupplier({ companyId, name: "Paper Co" });
  return { repository, businessId, supplierId };
}

type W = ReturnType<typeof setup>;

function balance(w: W, account: string): number {
  return (w.repository.db
    .prepare("SELECT COALESCE(SUM(debit_paise), 0) - COALESCE(SUM(credit_paise), 0) AS b FROM journal_lines WHERE account = ?")
    .get(account) as { b: number }).b;
}

function lines(w: W, entryId: string): Array<[string, number, number]> {
  return (w.repository.db
    .prepare("SELECT account, debit_paise, credit_paise FROM journal_lines WHERE journal_entry_id = ? ORDER BY account")
    .all(entryId) as Array<{ account: string; debit_paise: number; credit_paise: number }>)
    .map((l) => [l.account, l.debit_paise, l.credit_paise]);
}

function bill3(w: W, roundOffPaise: number) {
  const bill = w.repository.createPurchaseBill({
    businessId: w.businessId, supplierId: w.supplierId, number: "B3", billDate: "2026-05-10", paymentAccount: "PAYABLES",
    roundOffPaise,
    lines: [
      { description: "Paper", quantity: 1, unitPricePaise: 10000 },
      { description: "Pin", quantity: 1, unitPricePaise: 20 },
    ],
  });
  w.repository.finalizePurchaseBill(bill.id);
  return bill;
}

let n = 0;
function ret(w: W, billId: string, line: { description: string; unitPricePaise: number }) {
  n += 1;
  const r = w.repository.createPurchaseReturn({
    billId, number: `PR-${n}`, reason: "Back", returnDate: "2026-05-15",
    lines: [{ description: line.description, quantity: 1, unitPricePaise: line.unitPricePaise }],
  });
  const entry = w.repository.finalizePurchaseReturn(r.id);
  return { r, entry };
}

describe("DEF-7: a completing purchase return on a bill with a negative round-off", () => {
  it("posts the party side as a credit, and the fully returned bill nets to nil", () => {
    const w = setup();
    try {
      const bill = bill3(w, -30);
      expect(balance(w, "PAYABLES")).toBe(-9990);
      const first = ret(w, bill.id, { description: "Paper", unitPricePaise: 10000 });
      expect(lines(w, first.entry.id)).toEqual([["EXPENSE", 0, 10000], ["PAYABLES", 9990, 0], ["SUPPLIER_CREDITS", 10, 0]]);
      const last = ret(w, bill.id, { description: "Pin", unitPricePaise: 20 });
      expect(lines(w, last.entry.id)).toEqual([["EXPENSE", 0, 20], ["ROUND_OFF", 30, 0], ["SUPPLIER_CREDITS", 0, 10]]);
      for (const account of ["PAYABLES", "SUPPLIER_CREDITS", "ROUND_OFF", "EXPENSE"]) expect(balance(w, account), account).toBe(0);
      const sums = w.repository.db.prepare("SELECT SUM(debit_paise) AS d, SUM(credit_paise) AS c FROM journal_lines").get() as { d: number; c: number };
      expect(sums.d).toBe(sums.c);
    } finally { w.repository.close(); }
  });

  it("cancelling the completing return reverses it exactly; the line is returnable again", () => {
    const w = setup();
    try {
      const bill = bill3(w, -30);
      ret(w, bill.id, { description: "Paper", unitPricePaise: 10000 });
      const last = ret(w, bill.id, { description: "Pin", unitPricePaise: 20 });
      w.repository.cancelPurchaseReturn(last.r.id);
      expect(balance(w, "SUPPLIER_CREDITS")).toBe(10);
      expect(balance(w, "ROUND_OFF")).toBe(-30);
      expect(balance(w, "PAYABLES")).toBe(0);
      const again = ret(w, bill.id, { description: "Pin", unitPricePaise: 20 });
      expect(lines(w, again.entry.id)).toEqual([["EXPENSE", 0, 20], ["ROUND_OFF", 30, 0], ["SUPPLIER_CREDITS", 0, 10]]);
      expect(balance(w, "SUPPLIER_CREDITS")).toBe(0);
    } finally { w.repository.close(); }
  });

  it("a return that completes the bill in ONE go (both lines) also works", () => {
    const w = setup();
    try {
      const bill = bill3(w, -30);
      const r = w.repository.createPurchaseReturn({
        billId: bill.id, number: "PR-ALL", reason: "Back", returnDate: "2026-05-15",
        lines: [{ description: "Paper", quantity: 1, unitPricePaise: 10000 }, { description: "Pin", quantity: 1, unitPricePaise: 20 }],
      });
      w.repository.finalizePurchaseReturn(r.id);
      for (const account of ["PAYABLES", "SUPPLIER_CREDITS", "ROUND_OFF", "EXPENSE"]) expect(balance(w, account), account).toBe(0);
    } finally { w.repository.close(); }
  });

  it("a positive round-off bill is unchanged: the last return still carries it", () => {
    const w = setup();
    try {
      const bill = bill3(w, 30);
      ret(w, bill.id, { description: "Paper", unitPricePaise: 10000 });
      const last = ret(w, bill.id, { description: "Pin", unitPricePaise: 20 });
      // Payable 100.50: Paper takes Dr Payables 100.00, so the Pin + round-off settle the last 0.50.
      expect(lines(w, last.entry.id)).toEqual([["EXPENSE", 0, 20], ["PAYABLES", 50, 0], ["ROUND_OFF", 0, 30]]);
      for (const account of ["PAYABLES", "SUPPLIER_CREDITS", "ROUND_OFF", "EXPENSE"]) expect(balance(w, account), account).toBe(0);
    } finally { w.repository.close(); }
  });
});

import { describe, expect, it } from "vitest";
import { AccountingRepository } from "./repository.js";
import { todayAt } from "./test-clock.js";

/**
 * FIX-1: seven verified purchase-return / bill defects (RA-1, RA-6, RA-2, round-off GAP, RA-3,
 * RA-4, RA-7). Every figure below is worked by hand in the comment above its test.
 */

interface World {
  repository: AccountingRepository;
  businessId: string;
  supplierId: string;
  bookId: string;
  serviceId: string;
}

function setup(): World {
  const repository = new AccountingRepository(":memory:", todayAt("2026-05-10"));
  const companyId = repository.createCompany({ name: "Co", accountingBasis: "ACCRUAL" });
  const businessId = repository.createBusiness({ companyId, name: "Books" });
  const supplierId = repository.createSupplier({ companyId, name: "Paper Co" });
  const bookId = repository.createItem({ companyId, name: "Novel", unit: "each", trackStock: true });
  const serviceId = repository.createItem({ companyId, name: "Design", unit: "job", trackStock: false });
  return { repository, businessId, supplierId, bookId, serviceId };
}

function balance(repository: AccountingRepository, account: string): number {
  return (repository.db
    .prepare("SELECT COALESCE(SUM(debit_paise), 0) - COALESCE(SUM(credit_paise), 0) AS b FROM journal_lines WHERE account = ?")
    .get(account) as { b: number }).b;
}

type BillLine = { itemId?: string; description: string; quantity: number; unitPricePaise: number; taxRateBasisPoints?: number };

function makeBill(w: World, lines: BillLine[], extra: {
  taxType?: "CGST_SGST" | "IGST"; taxRateBasisPoints?: number; discountPaise?: number; roundOffPaise?: number; number?: string;
  paymentAccount?: "CASH" | "PAYABLES";
} = {}) {
  const bill = w.repository.createPurchaseBill({
    businessId: w.businessId, supplierId: w.supplierId, number: extra.number ?? "BILL-1", billDate: "2026-05-10",
    paymentAccount: extra.paymentAccount ?? "PAYABLES",
    ...(extra.taxType === undefined ? {} : { taxType: extra.taxType }),
    ...(extra.taxRateBasisPoints === undefined ? {} : { taxRateBasisPoints: extra.taxRateBasisPoints }),
    ...(extra.discountPaise === undefined ? {} : { discountPaise: extra.discountPaise }),
    ...(extra.roundOffPaise === undefined ? {} : { roundOffPaise: extra.roundOffPaise }),
    lines,
  });
  w.repository.finalizePurchaseBill(bill.id);
  return w.repository.getPurchaseBill(bill.id);
}

let returnCount = 0;
function makeReturn(w: World, billId: string, lines: BillLine[], finalize = true) {
  returnCount += 1;
  const ret = w.repository.createPurchaseReturn({
    billId, number: `PR-${returnCount}`, reason: "Back", returnDate: "2026-05-15", lines,
  });
  if (finalize) w.repository.finalizePurchaseReturn(ret.id);
  return ret;
}

describe("RA-1: a bill with finalized returns cannot be cancelled", () => {
  // Stock Rs 1,000 + service Rs 500, no GST. Returning the service line posts Dr PAYABLES 500 / Cr EXPENSE 500.
  // Cancelling the bill afterwards used to reverse the FULL original and leave PAYABLES Dr 500 / EXPENSE Cr 500.
  it("refuses with the plain message, and leaves the books as they were", () => {
    const w = setup();
    try {
      const bill = makeBill(w, [
        { itemId: w.bookId, description: "Novel", quantity: 10, unitPricePaise: 10000 },
        { itemId: w.serviceId, description: "Design", quantity: 1, unitPricePaise: 50000 },
      ]);
      makeReturn(w, bill.id, [{ itemId: w.serviceId, description: "Design", quantity: 1, unitPricePaise: 50000 }]);
      expect(() => w.repository.cancelPurchaseBill(bill.id)).toThrow("Cancel this bill's purchase returns first (newest first).");
      expect(balance(w.repository, "PAYABLES")).toBe(-100000);
      expect(w.repository.getPurchaseBill(bill.id).status).toBe("FINALIZED");
    } finally { w.repository.close(); }
  });

  it("allows the cancel once the return itself is cancelled", () => {
    const w = setup();
    try {
      const bill = makeBill(w, [
        { itemId: w.bookId, description: "Novel", quantity: 10, unitPricePaise: 10000 },
        { itemId: w.serviceId, description: "Design", quantity: 1, unitPricePaise: 50000 },
      ]);
      const ret = makeReturn(w, bill.id, [{ itemId: w.serviceId, description: "Design", quantity: 1, unitPricePaise: 50000 }]);
      w.repository.cancelPurchaseReturn(ret.id);
      w.repository.cancelPurchaseBill(bill.id);
      expect(balance(w.repository, "PAYABLES")).toBe(0);
      expect(balance(w.repository, "EXPENSE")).toBe(0);
    } finally { w.repository.close(); }
  });
});

describe("RA-6: returns are cancelled newest first", () => {
  it("refuses to cancel an older return while a newer one stands", () => {
    const w = setup();
    try {
      const bill = makeBill(w, [{ itemId: w.bookId, description: "Novel", quantity: 10, unitPricePaise: 10000 }]);
      const first = makeReturn(w, bill.id, [{ itemId: w.bookId, description: "Novel", quantity: 2, unitPricePaise: 10000 }]);
      const second = makeReturn(w, bill.id, [{ itemId: w.bookId, description: "Novel", quantity: 3, unitPricePaise: 10000 }]);
      expect(() => w.repository.cancelPurchaseReturn(first.id)).toThrow("Cancel the newer purchase returns on this bill first.");
      w.repository.cancelPurchaseReturn(second.id);
      w.repository.cancelPurchaseReturn(first.id);
      expect(balance(w.repository, "INVENTORY")).toBe(100000);
      expect(balance(w.repository, "PAYABLES")).toBe(-100000);
    } finally { w.repository.close(); }
  });
});

describe("RA-2: GST paise are not stranded over several returns", () => {
  // 10 units at Rs 99.01 = 99,010 paise; 5% CGST+SGST = round(4,950.5) = 4,951 (CGST 2,475 / SGST 2,476).
  // Two returns of 5: each is round(49,505 x 5%) = 2,475 -> CGST 1,237 each = 2,474, so 1 paisa strands.
  it("the return that completes the bill takes the whole remaining input credit", () => {
    const w = setup();
    try {
      const bill = makeBill(w, [{ itemId: w.bookId, description: "Novel", quantity: 10, unitPricePaise: 9901 }],
        { taxType: "CGST_SGST", taxRateBasisPoints: 500 });
      expect(bill.taxPaise).toBe(4951);
      makeReturn(w, bill.id, [{ itemId: w.bookId, description: "Novel", quantity: 5, unitPricePaise: 9901 }]);
      makeReturn(w, bill.id, [{ itemId: w.bookId, description: "Novel", quantity: 5, unitPricePaise: 9901 }]);
      expect(balance(w.repository, "INPUT_CGST")).toBe(0);
      expect(balance(w.repository, "INPUT_SGST")).toBe(0);
      expect(balance(w.repository, "PAYABLES")).toBe(0);
      expect(balance(w.repository, "INVENTORY")).toBe(0);
    } finally { w.repository.close(); }
  });
});

describe("Round-off GAP: a fully returned bill owes nothing, round-off included", () => {
  // Bill: 10 x Rs 1,000 = 100,000 paise, round-off +44 -> owed 100,044. Returning everything must clear it.
  for (const roundOff of [44, -44]) {
    it(`round-off ${roundOff > 0 ? "+" : ""}${roundOff}: the completing return reverses it; PAYABLES and ROUND_OFF end at 0`, () => {
      const w = setup();
      try {
        const bill = makeBill(w, [{ itemId: w.bookId, description: "Novel", quantity: 10, unitPricePaise: 10000 }], { roundOffPaise: roundOff });
        expect(bill.totalPaise).toBe(100000 + roundOff);
        expect(balance(w.repository, "PAYABLES")).toBe(-(100000 + roundOff));
        // A part return does NOT touch the round-off.
        makeReturn(w, bill.id, [{ itemId: w.bookId, description: "Novel", quantity: 4, unitPricePaise: 10000 }]);
        expect(balance(w.repository, "ROUND_OFF")).toBe(roundOff);
        // The completing return carries it.
        const last = makeReturn(w, bill.id, [{ itemId: w.bookId, description: "Novel", quantity: 6, unitPricePaise: 10000 }]);
        expect(balance(w.repository, "ROUND_OFF")).toBe(0);
        expect(balance(w.repository, "PAYABLES")).toBe(0);
        expect(balance(w.repository, "SUPPLIER_CREDITS")).toBe(0);
        // The caps reach exactly zero: returned == total, so nothing is left to return or pay.
        const returned = (w.repository as unknown as { billReturnedPaise(b: unknown): number }).billReturnedPaise(w.repository.getPurchaseBill(bill.id));
        expect(returned).toBe(bill.totalPaise);

        // Cancelling the completing return puts the round-off back on the books ...
        w.repository.cancelPurchaseReturn(last.id);
        expect(balance(w.repository, "ROUND_OFF")).toBe(roundOff);
        expect(balance(w.repository, "PAYABLES")).toBe(-(100000 + roundOff) + 40000);
        // ... and returning again carries it again (idempotent).
        makeReturn(w, bill.id, [{ itemId: w.bookId, description: "Novel", quantity: 6, unitPricePaise: 10000 }]);
        expect(balance(w.repository, "ROUND_OFF")).toBe(0);
        expect(balance(w.repository, "PAYABLES")).toBe(0);
      } finally { w.repository.close(); }
    });
  }
});

describe("RA-3: a return line with no item must match a no-item bill line", () => {
  it("refuses a made-up line against a stock-only bill", () => {
    const w = setup();
    try {
      const bill = makeBill(w, [{ itemId: w.bookId, description: "Novel", quantity: 10, unitPricePaise: 10000 }]);
      expect(() => makeReturn(w, bill.id, [{ description: "Misc", quantity: 1, unitPricePaise: 100000 }], false)).toThrow(/Misc/);
      expect(balance(w.repository, "EXPENSE")).toBe(0);
    } finally { w.repository.close(); }
  });

  it("accepts a matching description (trim, any case), capped by the value the bill charged less earlier returns", () => {
    const w = setup();
    try {
      const bill = makeBill(w, [
        { itemId: w.bookId, description: "Novel", quantity: 1, unitPricePaise: 10000 },
        { description: "Setup fee", quantity: 2, unitPricePaise: 50000 },
      ]);
      expect(() => makeReturn(w, bill.id, [{ description: "Setup", quantity: 1, unitPricePaise: 50000 }], false)).toThrow(/not a line/i);
      makeReturn(w, bill.id, [{ description: "  SETUP FEE ", quantity: 1, unitPricePaise: 50000 }]);
      expect(balance(w.repository, "EXPENSE")).toBe(50000);
      expect(() => makeReturn(w, bill.id, [{ description: "Setup fee", quantity: 2, unitPricePaise: 50000 }], false)).toThrow(/left/i);
      // A part-credit at a different price is fine while it stays within the value billed (50,000 left).
      makeReturn(w, bill.id, [{ description: "Setup fee", quantity: 1, unitPricePaise: 20000 }]);
      expect(balance(w.repository, "EXPENSE")).toBe(30000);
      expect(() => makeReturn(w, bill.id, [{ description: "Setup fee", quantity: 1, unitPricePaise: 30001 }], false)).toThrow(/left/i);
    } finally { w.repository.close(); }
  });
});

describe("RA-4: a bill's discount lowers the taxable value of the stock lines only", () => {
  // Stock Rs 1,000 @5% + service Rs 1,000 @18%, discount Rs 200 (spread on the stock line).
  // GST = 800 x 5% = 40 + 1,000 x 18% = 180 = Rs 220. Payable = 2,000 - 200 + 220 = Rs 2,020.
  const lines = (w: World): BillLine[] => [
    { itemId: w.bookId, description: "Novel", quantity: 10, unitPricePaise: 10000, taxRateBasisPoints: 500 },
    { itemId: w.serviceId, description: "Design", quantity: 1, unitPricePaise: 100000, taxRateBasisPoints: 1800 },
  ];

  it("posts 220 of input GST and a 2,020 payable", () => {
    const w = setup();
    try {
      const bill = makeBill(w, lines(w), { taxType: "CGST_SGST", taxRateBasisPoints: 500, discountPaise: 20000 });
      expect(bill.taxPaise).toBe(22000);
      expect(bill.totalPaise).toBe(202000);
      expect(balance(w.repository, "INPUT_CGST") + balance(w.repository, "INPUT_SGST")).toBe(22000);
      expect(balance(w.repository, "PAYABLES")).toBe(-202000);
    } finally { w.repository.close(); }
  });

  it("a return of the stock line reverses GST on the NET lot cost (800 x 5% = 40), then the rest comes off to zero", () => {
    const w = setup();
    try {
      const bill = makeBill(w, lines(w), { taxType: "CGST_SGST", taxRateBasisPoints: 500, discountPaise: 20000 });
      makeReturn(w, bill.id, [{ itemId: w.bookId, description: "Novel", quantity: 10, unitPricePaise: 10000 }]);
      expect(balance(w.repository, "INPUT_CGST") + balance(w.repository, "INPUT_SGST")).toBe(22000 - 4000);
      expect(balance(w.repository, "PAYABLES")).toBe(-(202000 - 84000));
      makeReturn(w, bill.id, [{ itemId: w.serviceId, description: "Design", quantity: 1, unitPricePaise: 100000 }]);
      expect(balance(w.repository, "INPUT_CGST") + balance(w.repository, "INPUT_SGST")).toBe(0);
      expect(balance(w.repository, "PAYABLES")).toBe(0);
    } finally { w.repository.close(); }
  });

  it("a single return of both lines takes the discount off the stock line only", () => {
    const w = setup();
    try {
      const bill = makeBill(w, lines(w), { taxType: "CGST_SGST", taxRateBasisPoints: 500, discountPaise: 20000 });
      makeReturn(w, bill.id, lines(w));
      expect(balance(w.repository, "INPUT_CGST") + balance(w.repository, "INPUT_SGST")).toBe(0);
      expect(balance(w.repository, "PAYABLES")).toBe(0);
    } finally { w.repository.close(); }
  });
});

describe("RA-7: a bill or expense with nothing payable is refused at save", () => {
  it("refuses a Rs 0.30 bill with a -30 paise round-off", () => {
    const w = setup();
    try {
      expect(() => w.repository.createPurchaseBill({
        businessId: w.businessId, supplierId: w.supplierId, number: "B-T", billDate: "2026-05-10", paymentAccount: "PAYABLES",
        roundOffPaise: -30, lines: [{ itemId: w.serviceId, description: "Tiny", quantity: 1, unitPricePaise: 30 }],
      })).toThrow(/nothing (is )?payable|above zero/i);
    } finally { w.repository.close(); }
  });

  it("refuses a Rs 0.30 expense with a -30 paise round-off", () => {
    const w = setup();
    try {
      expect(() => w.repository.createExpense({
        businessId: w.businessId, number: "E-T", expenseDate: "2026-05-10", description: "Tiny", amountPaise: 30,
        paymentAccount: "CASH", roundOffPaise: -30,
      })).toThrow(/nothing (is )?payable|above zero/i);
    } finally { w.repository.close(); }
  });
});

import { describe, expect, it } from "vitest";
import { buildApi } from "../api/server.js";
import { AccountingRepository } from "./repository.js";
import { todayAt } from "./test-clock.js";

/**
 * S23-1 (the supplier mirror of S22-3): an opening supplier credit (the supplier owes US at the opening
 * date) can be USED on a later purchase bill of the same supplier, and the use undone. Bills only.
 * Figures are PAISE, the rupee figure in a comment. Today is 2026-05-20, so April dates carry
 * confirmBackdatedMonth.
 *
 * Hand-worked example used throughout (no GST): opening credit Rs 5,000 at 31 Mar 2026; bill PB-bill-1
 * Rs 8,000 on 15 Apr 2026 on credit.
 *   Use Rs 3,000 on 20 Apr -> Dr Payables 3,000 / Cr Supplier Credits 3,000.
 *                             Bill owes Rs 5,000; credit left Rs 2,000; statement closes at Rs 3,000 before and after.
 */

const OPEN = "2026-03-31";
const CONFIRM = { confirmBackdatedMonth: true } as const;

function world(basis: "ACCRUAL" | "CASH" = "ACCRUAL") {
  const repository = new AccountingRepository(":memory:", todayAt("2026-05-20"));
  const companyId = repository.createCompany({ name: "Co", accountingBasis: basis });
  const businessId = repository.createBusiness({ companyId, name: "Books" });
  const otherBusinessId = repository.createBusiness({ companyId, name: "Other Books" });
  const supplierId = repository.createSupplier({ companyId, name: "Paper Co" });
  const otherSupplierId = repository.createSupplier({ companyId, name: "Ink Co" });
  const customerId = repository.createCustomer({ companyId, name: "Host School" });
  const lines = (entryId: string) =>
    repository.db.prepare("SELECT account, debit_paise AS dr, credit_paise AS cr FROM journal_lines WHERE journal_entry_id = ? ORDER BY id").all(entryId);
  const entry = (entryId: string) =>
    repository.db.prepare("SELECT entry_date, project_id, source_id, source_type, is_reversal FROM journal_entries WHERE id = ?").get(entryId) as
      { entry_date: string; project_id: string | null; source_id: string; source_type: string; is_reversal: number } | undefined;
  const balance = (account: string): number =>
    (repository.db.prepare("SELECT COALESCE(SUM(debit_paise), 0) - COALESCE(SUM(credit_paise), 0) AS b FROM journal_lines WHERE account = ?").get(account) as { b: number }).b;
  const ledgerBalances = (): boolean => {
    const row = repository.db.prepare("SELECT COALESCE(SUM(debit_paise), 0) AS dr, COALESCE(SUM(credit_paise), 0) AS cr FROM journal_lines").get() as { dr: number; cr: number };
    return row.dr === row.cr;
  };
  const credit = (id = "osc-1", amountPaise = 500_000): string =>
    repository.saveOpeningSupplierCredit({ id, businessId, supplierId, asAt: OPEN, amountPaise, ...CONFIRM });
  const bill = (
    id = "bill-1", totalPaise = 800_000, billDate = "2026-04-15",
    extra: { supplierId?: string; businessId?: string; paymentAccount?: "CASH" | "PAYABLES"; projectId?: string; finalize?: boolean } = {},
  ): string => {
    repository.createPurchaseBill({
      id, number: `PB-${id}`, businessId: extra.businessId ?? businessId, supplierId: extra.supplierId ?? supplierId, billDate,
      paymentAccount: extra.paymentAccount ?? "PAYABLES",
      lines: [{ description: "Paper", quantity: 1, unitPricePaise: totalPaise }],
      ...(extra.projectId === undefined ? {} : { projectId: extra.projectId }),
    });
    if (extra.finalize !== false) repository.finalizePurchaseBill(id, CONFIRM);
    return id;
  };
  const owed = (billId: string): number =>
    repository.getPayables({ businessId }).find((r) => r.documentId === billId)?.outstandingPaise ?? 0;
  const apply = (over: Record<string, unknown> = {}) =>
    repository.applyOpeningSupplierCredit({
      id: "use-1", openingSupplierCreditId: "osc-1", billId: "bill-1", amountPaise: 300_000, appliedOn: "2026-04-20", ...CONFIRM, ...over,
    } as Parameters<AccountingRepository["applyOpeningSupplierCredit"]>[0]);
  return {
    repository, companyId, businessId, otherBusinessId, supplierId, otherSupplierId, customerId,
    lines, entry, balance, ledgerBalances, credit, bill, owed, apply,
  };
}

describe("S23-1 using an opening supplier credit on a later bill", () => {
  it("Rs 3,000 used on the Rs 8,000 bill: Dr Payables / Cr Supplier Credits on 20 Apr; bill owes Rs 5,000, credit left Rs 2,000", () => {
    const w = world();
    try {
      w.credit();
      w.bill();
      expect(w.balance("PAYABLES")).toBe(-800_000);
      expect(w.balance("SUPPLIER_CREDITS")).toBe(500_000);
      const posted = w.apply();
      expect(posted.id).toBe("je-opening-supplier-credit-apply-use-1");
      expect(w.lines(posted.id)).toEqual([
        { account: "PAYABLES", dr: 300_000, cr: 0 },
        { account: "SUPPLIER_CREDITS", dr: 0, cr: 300_000 },
      ]);
      expect(w.entry(posted.id)).toMatchObject({ entry_date: "2026-04-20", project_id: null, source_id: "bill-1", is_reversal: 0 });
      // Both ledgers moved by exactly Rs 3,000.
      expect(w.balance("PAYABLES")).toBe(-500_000);
      expect(w.balance("SUPPLIER_CREDITS")).toBe(200_000);
      expect(w.ledgerBalances()).toBe(true);
      expect(w.owed("bill-1")).toBe(500_000);
      expect(w.repository.getOpenSupplierItems({ businessId: w.businessId })).toMatchObject([
        { documentId: "bill-1", kind: "BILL", totalPaise: 800_000, settledPaise: 300_000, outstandingPaise: 500_000 },
      ]);
      expect(w.repository.getPurchaseBill("bill-1").paidPaise).toBe(300_000);
      const listed = w.repository.listOpeningSupplierCredits(w.businessId)[0];
      expect(listed).toMatchObject({ receivedPaise: 0, appliedPaise: 300_000, outstandingPaise: 200_000 });
      expect(w.repository.listOpeningSupplierCreditApplications(w.businessId)).toMatchObject([
        { id: "use-1", openingSupplierCreditId: "osc-1", billId: "bill-1", amountPaise: 300_000, appliedOn: "2026-04-20", reversedOn: null },
      ]);
    } finally {
      w.repository.close();
    }
  });

  it("then a payment of Rs 5,500 is refused; Rs 5,000 is accepted and the bill is settled", () => {
    const w = world();
    try {
      w.credit();
      w.bill();
      w.apply();
      expect(() => w.repository.recordSupplierPayment({ billId: "bill-1", amountPaise: 550_000, paidOn: "2026-04-25", ...CONFIRM }))
        .toThrow(/cannot exceed the outstanding balance/);
      w.repository.recordSupplierPayment({ billId: "bill-1", amountPaise: 500_000, paidOn: "2026-04-25", ...CONFIRM });
      expect(w.owed("bill-1")).toBe(0);
      expect(w.repository.getPayables({ businessId: w.businessId })).toEqual([]);
      expect(w.balance("PAYABLES")).toBe(0);
      expect(w.ledgerBalances()).toBe(true);
    } finally {
      w.repository.close();
    }
  });

  it("statement closes at Rs 3,000 before and after the use; the two new rows net to nil", () => {
    const w = world();
    try {
      w.credit();
      w.bill();
      const before = w.repository.getSupplierStatement(w.supplierId);
      expect(before.closingBalancePaise).toBe(300_000);
      w.apply();
      const after = w.repository.getSupplierStatement(w.supplierId);
      expect(after.rows.map((r) => [r.type, r.date, r.reference, r.amountPaise, r.balancePaise])).toEqual([
        ["OPENING_CREDIT", OPEN, "Opening credit", -500_000, -500_000],
        ["BILL", "2026-04-15", "PB-bill-1", 800_000, 300_000],
        ["OPENING_CREDIT_APPLIED", "2026-04-20", "Opening credit", -300_000, 0],
        ["OPENING_CREDIT_USED", "2026-04-20", "PB-bill-1", 300_000, 300_000],
      ]);
      expect(after.closingBalancePaise).toBe(300_000);
      // An undone use is not on the statement.
      w.repository.unapplyOpeningSupplierCredit({ id: "use-1", reversedOn: "2026-04-25", ...CONFIRM });
      expect(w.repository.getSupplierStatement(w.supplierId).rows.map((r) => r.type)).toEqual(["OPENING_CREDIT", "BILL"]);
    } finally {
      w.repository.close();
    }
  });

  it("refuses: other supplier, other business, CASH bill, draft bill, cancelled bill", () => {
    const w = world();
    try {
      w.credit();
      w.bill();
      w.bill("bill-other", 100_000, "2026-04-15", { supplierId: w.otherSupplierId });
      w.bill("bill-biz", 100_000, "2026-04-15", { businessId: w.otherBusinessId });
      w.bill("bill-cash", 100_000, "2026-04-15", { paymentAccount: "CASH" });
      w.bill("bill-draft", 100_000, "2026-04-15", { finalize: false });
      w.bill("bill-cancelled", 100_000);
      w.repository.cancelPurchaseBill("bill-cancelled");
      expect(() => w.apply({ billId: "bill-other" })).toThrow("An opening credit can only be used on a bill from the same supplier.");
      expect(() => w.apply({ billId: "bill-biz" })).toThrow("An opening credit can only be used on a bill in the same business.");
      expect(() => w.apply({ billId: "bill-cash" })).toThrow("A credit can only be used on a bill payable later.");
      expect(() => w.apply({ billId: "bill-draft" })).toThrow("A credit can only be used on a finalized bill.");
      expect(() => w.apply({ billId: "bill-cancelled" })).toThrow("A credit can only be used on a finalized bill.");
      expect(w.balance("SUPPLIER_CREDITS")).toBe(500_000);
    } finally {
      w.repository.close();
    }
  });

  it("refuses: on/before the opening date, before the bill's date, over credit left, over bill owed, zero, no confirmation, duplicate id", () => {
    const w = world();
    try {
      w.credit();
      w.bill();
      w.bill("bill-small", 100_000);
      expect(() => w.apply({ appliedOn: OPEN })).toThrow(/only be used after the opening date/);
      expect(() => w.apply({ appliedOn: "2026-04-14" })).toThrow(/before the bill it settles \(15 April 2026\)/);
      expect(() => w.apply({ amountPaise: 500_001 })).toThrow(/Only Rs 5,000 is left on this opening credit/);
      expect(() => w.apply({ billId: "bill-small", amountPaise: 100_001 })).toThrow(/only owes Rs 1,000/);
      expect(() => w.apply({ amountPaise: 0 })).toThrow(/above zero/);
      expect(() => w.apply({ appliedOn: "not-a-date" })).toThrow();
      expect(() => w.apply({ confirmBackdatedMonth: undefined })).toThrow();
      expect(() => w.apply({ openingSupplierCreditId: "nope" })).toThrow(/was not found/);
      w.apply({ amountPaise: 100_000 });
      expect(() => w.apply({ amountPaise: 100_000 })).toThrow(/already exists/);
      // Credit left is Rs 4,000 now.
      expect(() => w.apply({ id: "use-2", amountPaise: 400_001 })).toThrow(/Only Rs 4,000 is left/);
      expect(w.balance("SUPPLIER_CREDITS")).toBe(400_000);
    } finally {
      w.repository.close();
    }
  });

  it("refuses a reversed credit and an inactive supplier", () => {
    const w = world();
    try {
      w.credit();
      w.bill();
      w.repository.reverseOpeningSupplierCredit({ id: "osc-1", reversedOn: "2026-04-01", ...CONFIRM });
      expect(() => w.apply()).toThrow("A reversed opening credit cannot be used on a bill.");

      const w2 = world();
      try {
        w2.credit();
        w2.bill("bill-1", 100_000);
        w2.repository.recordSupplierPayment({ billId: "bill-1", amountPaise: 100_000, paidOn: "2026-04-16", ...CONFIRM });
        w2.repository.db.prepare("UPDATE suppliers SET active = 0 WHERE id = ?").run(w2.supplierId);
        expect(() => w2.apply({ amountPaise: 1 })).toThrow(/inactive|not active|deactivated/i);
      } finally {
        w2.repository.close();
      }
    } finally {
      w.repository.close();
    }
  });

  it("a receipt and a use share the one credit: Rs 2,000 used leaves only Rs 3,000 to receive", () => {
    const w = world();
    try {
      w.credit();
      w.bill();
      w.apply({ amountPaise: 200_000 });
      expect(() => w.repository.receiveOpeningSupplierCredit({ id: "rec-1", openingSupplierCreditId: "osc-1", amountPaise: 300_001, receivedOn: "2026-04-21", moneyAccount: "CASH", ...CONFIRM }))
        .toThrow(/Only Rs 3,000 is outstanding/);
      w.repository.receiveOpeningSupplierCredit({ id: "rec-1", openingSupplierCreditId: "osc-1", amountPaise: 300_000, receivedOn: "2026-04-21", moneyAccount: "CASH", ...CONFIRM });
      expect(() => w.apply({ id: "use-2", amountPaise: 1 })).toThrow(/Only Rs 0 is left on this opening credit/);
      expect(w.balance("SUPPLIER_CREDITS")).toBe(0);
    } finally {
      w.repository.close();
    }
  });

  it("while used: the credit cannot be reversed and the bill cannot be cancelled", () => {
    const w = world();
    try {
      w.credit();
      w.bill();
      w.apply({ amountPaise: 100_000 });
      expect(() => w.repository.reverseOpeningSupplierCredit({ id: "osc-1", reversedOn: "2026-04-21", ...CONFIRM })).toThrow(/used on a bill\. Undo that first/);
      expect(() => w.repository.cancelPurchaseBill("bill-1")).toThrow(/applied opening credit cannot be cancelled/);
    } finally {
      w.repository.close();
    }
  });

  it("a bill fully settled by the credit, then a finalized purchase return: its settlement goes to Supplier Credits, not Payables", () => {
    const w = world();
    try {
      w.credit();
      w.bill("bill-1", 500_000);
      w.apply({ amountPaise: 500_000 });
      expect(w.owed("bill-1")).toBe(0);
      expect(w.balance("PAYABLES")).toBe(0);
      const ret = w.repository.createPurchaseReturn({
        billId: "bill-1", number: "PR-1", reason: "Faulty", returnDate: "2026-05-20",
        lines: [{ description: "Paper", quantity: 1, unitPricePaise: 500_000 }],
      });
      w.repository.finalizePurchaseReturn(ret.id);
      const posted = w.lines(`je-purchase-return-${ret.id}`) as Array<{ account: string; dr: number; cr: number }>;
      expect(posted.find((l) => l.account === "SUPPLIER_CREDITS")).toMatchObject({ dr: 500_000 });
      expect(posted.some((l) => l.account === "PAYABLES")).toBe(false);
      expect(w.balance("PAYABLES")).toBe(0);
      expect(w.ledgerBalances()).toBe(true);
    } finally {
      w.repository.close();
    }
  });
});

describe("S23-1 undoing a use", () => {
  it("use Rs 3,000 then undo on 25 Apr: Dr Supplier Credits / Cr Payables; bill owes Rs 8,000 again; credit free again", () => {
    const w = world();
    try {
      w.credit();
      w.bill();
      const payablesBefore = w.balance("PAYABLES");
      const creditsBefore = w.balance("SUPPLIER_CREDITS");
      w.apply();
      const undo = w.repository.unapplyOpeningSupplierCredit({ id: "use-1", reversedOn: "2026-04-25", ...CONFIRM });
      expect(undo.id).toBe("je-opening-supplier-credit-unapply-use-1");
      expect(w.lines(undo.id)).toEqual([
        { account: "PAYABLES", dr: 0, cr: 300_000 },
        { account: "SUPPLIER_CREDITS", dr: 300_000, cr: 0 },
      ]);
      expect(w.entry(undo.id)).toMatchObject({ entry_date: "2026-04-25", is_reversal: 1, source_id: "bill-1" });
      // The original row and entry stay: correction by reversal, never deletion.
      expect(w.entry("je-opening-supplier-credit-apply-use-1")?.entry_date).toBe("2026-04-20");
      expect(w.owed("bill-1")).toBe(800_000);
      expect(w.balance("PAYABLES")).toBe(payablesBefore);
      expect(w.balance("SUPPLIER_CREDITS")).toBe(creditsBefore);
      expect(w.ledgerBalances()).toBe(true);
      expect(w.repository.listOpeningSupplierCredits(w.businessId)[0]).toMatchObject({ appliedPaise: 0, outstandingPaise: 500_000 });
      expect(w.repository.listOpeningSupplierCreditApplications(w.businessId)[0]).toMatchObject({ reversedOn: "2026-04-25" });
      // Refused: a second undo.
      expect(() => w.repository.unapplyOpeningSupplierCredit({ id: "use-1", reversedOn: "2026-04-26", ...CONFIRM })).toThrow(/already undone on 25 April 2026/);
      // Now the credit can be reversed and the bill cancelled.
      w.repository.reverseOpeningSupplierCredit({ id: "osc-1", reversedOn: "2026-04-26", ...CONFIRM });
      w.repository.cancelPurchaseBill("bill-1");
      expect(w.ledgerBalances()).toBe(true);
    } finally {
      w.repository.close();
    }
  });

  it("refuses an undo dated before the use, and an unknown use", () => {
    const w = world();
    try {
      w.credit();
      w.bill();
      w.apply();
      expect(() => w.repository.unapplyOpeningSupplierCredit({ id: "use-1", reversedOn: "2026-04-19", ...CONFIRM })).toThrow(/cannot be before the credit was used \(20 April 2026\)/);
      expect(() => w.repository.unapplyOpeningSupplierCredit({ id: "nope", reversedOn: "2026-04-25", ...CONFIRM })).toThrow(/was not found/);
    } finally {
      w.repository.close();
    }
  });

  it("undo after a purchase return on the same bill is allowed, as cancelling a payment is", () => {
    const w = world();
    try {
      w.credit();
      w.bill();
      w.apply();
      const ret = w.repository.createPurchaseReturn({
        billId: "bill-1", number: "PR-1", reason: "Faulty", returnDate: "2026-05-20",
        lines: [{ description: "Paper", quantity: 1, unitPricePaise: 800_000 }],
      });
      w.repository.finalizePurchaseReturn(ret.id);
      expect(() => w.repository.unapplyOpeningSupplierCredit({ id: "use-1", reversedOn: "2026-05-20" })).not.toThrow();
      expect(w.ledgerBalances()).toBe(true);
    } finally {
      w.repository.close();
    }
  });
});

describe("S23-1 projects and the cash view", () => {
  it("a project's bill: two entries meeting in Inter-project Clearing - Supplier Credits outside the project, Payables inside it", () => {
    const w = world();
    try {
      const projectId = w.repository.createProject({ companyId: w.companyId, customerId: w.customerId, name: "Project A" });
      w.credit();
      w.bill("bill-1", 800_000, "2026-04-15", { projectId });
      const posted = w.apply();
      expect(posted.id).toBe("je-opening-supplier-credit-apply-use-1-target");
      expect(w.lines("je-opening-supplier-credit-apply-use-1-source")).toEqual([
        { account: "INTER_PROJECT_CLEARING", dr: 300_000, cr: 0 },
        { account: "SUPPLIER_CREDITS", dr: 0, cr: 300_000 },
      ]);
      expect(w.entry("je-opening-supplier-credit-apply-use-1-source")?.project_id).toBeNull();
      expect(w.lines(posted.id)).toEqual([
        { account: "PAYABLES", dr: 300_000, cr: 0 },
        { account: "INTER_PROJECT_CLEARING", dr: 0, cr: 300_000 },
      ]);
      expect(w.entry(posted.id)?.project_id).toBe(projectId);
      expect(w.balance("INTER_PROJECT_CLEARING")).toBe(0);
      expect(w.owed("bill-1")).toBe(500_000);
      // Undo reverses both, each in its own project.
      w.repository.unapplyOpeningSupplierCredit({ id: "use-1", reversedOn: "2026-04-25", ...CONFIRM });
      expect(w.entry("je-opening-supplier-credit-unapply-use-1-source")?.project_id).toBeNull();
      expect(w.entry("je-opening-supplier-credit-unapply-use-1-target")?.project_id).toBe(projectId);
      expect(w.balance("INTER_PROJECT_CLEARING")).toBe(0);
      expect(w.balance("SUPPLIER_CREDITS")).toBe(500_000);
      expect(w.owed("bill-1")).toBe(800_000);
      expect(w.ledgerBalances()).toBe(true);
    } finally {
      w.repository.close();
    }
  });

  it("cash view: the bill shows the Rs 3,000 paid on the use date, taken back on the undo date", () => {
    const w = world("CASH");
    try {
      w.credit();
      w.bill();
      const april = { businessId: w.businessId, basis: "CASH", fromDate: "2026-04-01", toDate: "2026-04-30" } as const;
      const may = { businessId: w.businessId, basis: "CASH", fromDate: "2026-05-01", toDate: "2026-05-31" } as const;
      expect(w.repository.getProfitAndLoss(april).totalExpensesPaise).toBe(0);
      w.apply();
      // Rs 3,000 of the Rs 8,000 bill is recognised in April, the day the credit is used.
      expect(w.repository.getProfitAndLoss(april).totalExpensesPaise).toBe(300_000);
      w.repository.unapplyOpeningSupplierCredit({ id: "use-1", reversedOn: "2026-05-05" });
      // April stays as reported; the take-back lands in May.
      expect(w.repository.getProfitAndLoss(april).totalExpensesPaise).toBe(300_000);
      expect(w.repository.getProfitAndLoss(may).totalExpensesPaise).toBe(-300_000);
    } finally {
      w.repository.close();
    }
  });

  it("cash view, project bill: the Inter-project Clearing lines net to nil - recognised in April, taken back in May", () => {
    const w = world("CASH");
    try {
      const projectId = w.repository.createProject({ companyId: w.companyId, customerId: w.customerId, name: "Project A" });
      w.credit();
      w.bill("bill-1", 800_000, "2026-04-15", { projectId });
      const april = { businessId: w.businessId, basis: "CASH", fromDate: "2026-04-01", toDate: "2026-04-30" } as const;
      const may = { businessId: w.businessId, basis: "CASH", fromDate: "2026-05-01", toDate: "2026-05-31" } as const;
      w.apply();
      expect(w.repository.getProfitAndLoss(april).totalExpensesPaise).toBe(300_000);
      expect(w.repository.getProfitAndLoss({ ...april, projectId }).totalExpensesPaise).toBe(300_000);
      w.repository.unapplyOpeningSupplierCredit({ id: "use-1", reversedOn: "2026-05-05" });
      expect(w.repository.getProfitAndLoss(april).totalExpensesPaise).toBe(300_000);
      expect(w.repository.getProfitAndLoss(may).totalExpensesPaise).toBe(-300_000);
      expect(w.repository.getProfitAndLoss({ ...may, projectId }).totalExpensesPaise).toBe(-300_000);
    } finally {
      w.repository.close();
    }
  });
});

describe("S23-1 API", () => {
  it("POST /opening-supplier-credits/:id/applications, GET /opening-supplier-credit-applications, POST /opening-supplier-credit-applications/:id/undo", async () => {
    const w = world();
    const app = buildApi(w.repository, { __unsafeDisableAuthForTests: true });
    try {
      w.credit();
      w.bill();
      const used = await app.inject({
        method: "POST", url: "/opening-supplier-credits/osc-1/applications",
        payload: { billId: "bill-1", amountPaise: 300_000, appliedOn: "2026-04-20", confirmBackdatedMonth: true },
      });
      expect(used.statusCode).toBe(201);
      const useId = used.json<{ id: string }>().id;
      expect(w.owed("bill-1")).toBe(500_000);

      const over = await app.inject({
        method: "POST", url: "/opening-supplier-credits/osc-1/applications",
        payload: { billId: "bill-1", amountPaise: 200_001, appliedOn: "2026-04-20", confirmBackdatedMonth: true },
      });
      expect(over.statusCode).toBe(400);
      expect(over.json<{ error: string }>().error).toMatch(/Only Rs 2,000 is left/);

      const listed = await app.inject({ method: "GET", url: `/opening-supplier-credit-applications?businessId=${w.businessId}` });
      expect(listed.json<Array<{ id: string; amountPaise: number }>>()).toMatchObject([{ id: useId, amountPaise: 300_000 }]);

      const undone = await app.inject({ method: "POST", url: `/opening-supplier-credit-applications/${useId}/undo`, payload: { reversedOn: "2026-04-25", confirmBackdatedMonth: true } });
      expect(undone.statusCode).toBe(200);
      expect(w.owed("bill-1")).toBe(800_000);
    } finally {
      await app.close();
      w.repository.close();
    }
  });
});

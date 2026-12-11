import { describe, expect, it } from "vitest";
import type { Invoice } from "../accounting/types.js";
import { buildApi } from "../api/server.js";
import { AccountingRepository } from "./repository.js";
import { todayAt } from "./test-clock.js";

/**
 * S22-3 (his ruling, "the QuickBooks way"): an opening customer credit can be USED on a later
 * invoice of the same customer (and the use undone), and an unused credit shows as a MINUS line on
 * Customer Balance Detail. Figures are PAISE, the rupee figure in a comment. Today is 2026-05-20, so
 * every April date carries confirmBackdatedMonth.
 *
 * Hand-worked example used throughout: opening credit Rs 5,000 at 31 Mar 2026; invoice Rs 8,000 on
 * 15 Apr 2026.
 *   Use Rs 5,000 on 20 Apr  -> Dr Customer Credits 5,000 / Cr Receivables 5,000.
 *                              Invoice owes Rs 3,000; Customer Credits nil; statement closes at Rs 3,000.
 *   Use Rs 2,000 instead    -> invoice owes Rs 6,000; Rs 3,000 credit left; Balance Detail:
 *                              Rs 6,000 invoice line, minus Rs 3,000 credit line, subtotal Rs 3,000.
 */

const OPEN = "2026-03-31";
const CONFIRM = { confirmBackdatedMonth: true } as const;

function world(basis: "ACCRUAL" | "CASH" = "ACCRUAL") {
  const repository = new AccountingRepository(":memory:", todayAt("2026-05-20"));
  const companyId = repository.createCompany({ name: "Co", accountingBasis: basis });
  const businessId = repository.createBusiness({ companyId, name: "Books" });
  const customerId = repository.createCustomer({ companyId, name: "Host School" });
  const otherCustomerId = repository.createCustomer({ companyId, name: "Other School" });
  const now = new Date().toISOString();
  repository.db.prepare(
    "INSERT INTO chart_accounts (code, company_id, name, type, role, parent_code, active, created_at, updated_at) VALUES ('SBI', ?, 'SBI', 'ASSET', 'BANK', NULL, 1, ?, ?)",
  ).run(companyId, now, now);
  const lines = (entryId: string) =>
    repository.db.prepare("SELECT account, debit_paise AS dr, credit_paise AS cr FROM journal_lines WHERE journal_entry_id = ? ORDER BY id").all(entryId);
  const entry = (entryId: string) =>
    repository.db.prepare("SELECT entry_date, project_id, source_id, is_reversal FROM journal_entries WHERE id = ?").get(entryId) as
      { entry_date: string; project_id: string | null; source_id: string; is_reversal: number } | undefined;
  const balance = (account: string): number =>
    (repository.db.prepare("SELECT COALESCE(SUM(debit_paise), 0) - COALESCE(SUM(credit_paise), 0) AS b FROM journal_lines WHERE account = ?").get(account) as { b: number }).b;
  const ledgerBalances = (): boolean => {
    const row = repository.db.prepare("SELECT COALESCE(SUM(debit_paise), 0) AS dr, COALESCE(SUM(credit_paise), 0) AS cr FROM journal_lines").get() as { dr: number; cr: number };
    return row.dr === row.cr;
  };
  const credit = (id = "occ-1", amountPaise = 500_000): string =>
    repository.saveOpeningCustomerCredit({ id, businessId, customerId, asAt: OPEN, amountPaise, ...CONFIRM });
  const invoice = (id = "inv-1", totalPaise = 800_000, invoiceDate = "2026-04-15", extra: Partial<Invoice> = {}): string => {
    const inv: Invoice = {
      id, number: `INV-${id}`, businessId, customerId, invoiceDate,
      taxType: "NONE", taxRateBasisPoints: 0, paymentAccount: "RECEIVABLES", status: "DRAFT",
      lines: [{ description: "Books", quantity: 1, unitPricePaise: totalPaise }],
      ...extra,
    };
    repository.saveDraft(inv);
    repository.finalizeInvoice(id, CONFIRM);
    return id;
  };
  const owed = (invoiceId: string): number =>
    repository.getReceivables({ businessId }).find((r) => r.invoiceId === invoiceId)?.outstandingPaise ?? 0;
  const apply = (over: Record<string, unknown> = {}) =>
    repository.applyOpeningCustomerCredit({
      id: "use-1", openingCustomerCreditId: "occ-1", invoiceId: "inv-1", amountPaise: 500_000, appliedOn: "2026-04-20", ...CONFIRM, ...over,
    } as Parameters<AccountingRepository["applyOpeningCustomerCredit"]>[0]);
  return { repository, companyId, businessId, customerId, otherCustomerId, lines, entry, balance, ledgerBalances, credit, invoice, owed, apply };
}

describe("S22-3 using an opening customer credit on a later invoice", () => {
  it("Rs 5,000 used on the Rs 8,000 invoice: Dr Customer Credits / Cr Receivables on 20 Apr; invoice owes Rs 3,000", () => {
    const w = world();
    try {
      w.credit();
      w.invoice();
      const posted = w.apply();
      expect(posted.id).toBe("je-opening-credit-apply-use-1");
      expect(w.lines(posted.id)).toEqual([
        { account: "CUSTOMER_CREDITS", dr: 500_000, cr: 0 },
        { account: "RECEIVABLES", dr: 0, cr: 500_000 },
      ]);
      expect(w.entry(posted.id)).toMatchObject({ entry_date: "2026-04-20", project_id: null, source_id: "inv-1" });
      expect(w.owed("inv-1")).toBe(300_000);
      expect(w.balance("CUSTOMER_CREDITS")).toBe(0);
      expect(w.balance("RECEIVABLES")).toBe(300_000);
      expect(w.ledgerBalances()).toBe(true);
      expect(w.repository.listOpeningCustomerCredits(w.businessId)[0]).toMatchObject({ refundedPaise: 0, appliedPaise: 500_000, outstandingPaise: 0 });
      expect(w.repository.listOpeningCreditApplications(w.businessId)).toMatchObject([
        { id: "use-1", openingCustomerCreditId: "occ-1", invoiceId: "inv-1", amountPaise: 500_000, appliedOn: "2026-04-20", reversedOn: null },
      ]);
      // A receipt can now take at most the Rs 3,000 still owed.
      expect(() => w.repository.recordPayment("inv-1", 300_001, "2026-04-25", { moneyAccount: "SBI" }, CONFIRM))
        .toThrow(/outstanding balance of Rs 3,000/);
    } finally {
      w.repository.close();
    }
  });

  it("statement: -5,000 opening credit, +8,000 invoice, -5,000 used on it, +5,000 credit used up; closes at Rs 3,000", () => {
    const w = world();
    try {
      w.credit();
      w.invoice();
      w.apply();
      const statement = w.repository.getCustomerStatement({ customerId: w.customerId });
      expect(statement.rows.map((r) => [r.type, r.date, r.reference, r.amountPaise, r.balancePaise])).toEqual([
        ["OPENING_CREDIT", OPEN, "Opening credit", -500_000, -500_000],
        ["INVOICE", "2026-04-15", "INV-inv-1", 800_000, 300_000],
        ["OPENING_CREDIT_APPLIED", "2026-04-20", "Opening credit", -500_000, -200_000],
        ["OPENING_CREDIT_USED", "2026-04-20", "INV-inv-1", 500_000, 300_000],
      ]);
      expect(statement.closingBalancePaise).toBe(300_000);
      // The document's own figures agree with the receivables list.
      expect(statement.documents).toMatchObject([{ documentId: "inv-1", totalPaise: 800_000, settledPaise: 500_000, outstandingPaise: 300_000 }]);
    } finally {
      w.repository.close();
    }
  });

  it("Balance Detail: an unused credit is a MINUS line - Rs 6,000 invoice, minus Rs 3,000 credit, subtotal Rs 3,000", () => {
    const w = world();
    try {
      w.credit();
      w.invoice();
      w.apply({ amountPaise: 200_000 });
      const detail = w.repository.getCustomerBalanceDetail({ businessId: w.businessId });
      expect(detail.groups).toHaveLength(1);
      expect(detail.groups[0]?.items.map((i) => [i.kind, i.number, i.date, i.totalPaise, i.settledPaise, i.outstandingPaise])).toEqual([
        ["OPENING_CREDIT", "Opening credit", OPEN, -500_000, -200_000, -300_000],
        ["INVOICE", "INV-inv-1", "2026-04-15", 800_000, 200_000, 600_000],
      ]);
      expect(detail.groups[0]?.subtotalPaise).toBe(300_000);
      expect(detail.totalPaise).toBe(300_000);
      expect(detail.openingCreditsPaise).toBe(-300_000);
      // Receivables still list only what is OWED: Rs 6,000.
      expect(w.repository.getReceivables({ businessId: w.businessId }).reduce((s, r) => s + r.outstandingPaise, 0)).toBe(600_000);
      // The statement agrees with the net: Rs 3,000.
      expect(w.repository.getCustomerStatement({ customerId: w.customerId }).closingBalancePaise).toBe(300_000);
    } finally {
      w.repository.close();
    }
  });

  it("Balance Detail: a customer with only an unused credit shows one minus line; a fully used or refunded one shows none", () => {
    const w = world();
    try {
      w.credit();
      let detail = w.repository.getCustomerBalanceDetail({ businessId: w.businessId });
      expect(detail.groups.map((g) => [g.customerName, g.subtotalPaise])).toEqual([["Host School", -500_000]]);
      expect(detail.totalPaise).toBe(-500_000);
      // An as-at before the opening date leaves it out; a project filter leaves it out (it belongs to no project).
      expect(w.repository.getCustomerBalanceDetail({ businessId: w.businessId, asAtDate: "2026-03-30" }).groups).toEqual([]);
      w.repository.refundOpeningCustomerCredit({ id: "ref-1", openingCustomerCreditId: "occ-1", amountPaise: 500_000, refundedOn: "2026-04-10", moneyAccount: "SBI", ...CONFIRM });
      detail = w.repository.getCustomerBalanceDetail({ businessId: w.businessId });
      expect(detail.groups).toEqual([]);
      expect(detail.openingCreditsPaise).toBe(0);
    } finally {
      w.repository.close();
    }
  });

  it("a refund and a use share the one credit: Rs 2,000 used leaves only Rs 3,000 to refund", () => {
    const w = world();
    try {
      w.credit();
      w.invoice();
      w.apply({ amountPaise: 200_000 });
      expect(() => w.repository.refundOpeningCustomerCredit({ id: "ref-1", openingCustomerCreditId: "occ-1", amountPaise: 300_001, refundedOn: "2026-04-21", moneyAccount: "SBI", ...CONFIRM }))
        .toThrow(/Only Rs 3,000 is outstanding/);
      w.repository.refundOpeningCustomerCredit({ id: "ref-1", openingCustomerCreditId: "occ-1", amountPaise: 300_000, refundedOn: "2026-04-21", moneyAccount: "SBI", ...CONFIRM });
      expect(() => w.apply({ id: "use-2", amountPaise: 1 })).toThrow(/Only Rs 0 is left on this opening credit/);
      expect(w.balance("CUSTOMER_CREDITS")).toBe(0);
    } finally {
      w.repository.close();
    }
  });

  it("refuses: another customer's invoice, more than the invoice owes, on/before the opening date, before the invoice, a reversed credit, a duplicate id", () => {
    const w = world();
    try {
      w.credit();
      w.invoice();
      w.invoice("inv-other", 100_000, "2026-04-15", { customerId: w.otherCustomerId });
      w.invoice("inv-small", 100_000);
      expect(() => w.apply({ invoiceId: "inv-other" })).toThrow("An opening credit can only be used on an invoice for the same customer.");
      expect(() => w.apply({ invoiceId: "inv-small", amountPaise: 100_001 })).toThrow(/only owes Rs 1,000/);
      expect(() => w.apply({ appliedOn: OPEN })).toThrow(/only be used after the opening date/);
      expect(() => w.apply({ appliedOn: "2026-04-14" })).toThrow(/before the invoice it settles \((15 April 2026)\)/);
      expect(() => w.apply({ amountPaise: 0 })).toThrow(/above zero/);
      expect(() => w.apply({ confirmBackdatedMonth: undefined })).toThrow();
      w.apply({ amountPaise: 100_000 });
      expect(() => w.apply({ amountPaise: 100_000 })).toThrow(/already exists/);
      // Nothing was posted by the refused ones.
      expect(w.balance("CUSTOMER_CREDITS")).toBe(-400_000);

      const w2 = world();
      try {
        w2.credit();
        w2.invoice();
        w2.repository.reverseOpeningCustomerCredit({ id: "occ-1", reversedOn: "2026-04-01", ...CONFIRM });
        expect(() => w2.apply()).toThrow("A reversed opening credit cannot be used on an invoice.");
      } finally {
        w2.repository.close();
      }
    } finally {
      w.repository.close();
    }
  });

  it("while used: the credit cannot be reversed and the invoice cannot be cancelled", () => {
    const w = world();
    try {
      w.credit();
      w.invoice();
      w.apply({ amountPaise: 100_000 });
      expect(() => w.repository.reverseOpeningCustomerCredit({ id: "occ-1", reversedOn: "2026-04-21", ...CONFIRM })).toThrow(/used on an invoice\. Undo that first/);
      expect(() => w.repository.cancelInvoice("inv-1")).toThrow();
    } finally {
      w.repository.close();
    }
  });
});

describe("S22-3 undoing a use", () => {
  it("undo on 25 Apr: Dr Receivables / Cr Customer Credits; the invoice owes Rs 8,000 again; the credit is free again", () => {
    const w = world();
    try {
      w.credit();
      w.invoice();
      w.apply();
      const undo = w.repository.unapplyOpeningCustomerCredit({ id: "use-1", reversedOn: "2026-04-25", ...CONFIRM });
      expect(undo.id).toBe("je-opening-credit-unapply-use-1");
      expect(w.lines(undo.id)).toEqual([
        { account: "CUSTOMER_CREDITS", dr: 0, cr: 500_000 },
        { account: "RECEIVABLES", dr: 500_000, cr: 0 },
      ]);
      expect(w.entry(undo.id)).toMatchObject({ entry_date: "2026-04-25", is_reversal: 1, source_id: "inv-1" });
      // The original row and entry stay: correction by reversal, never deletion.
      expect(w.entry("je-opening-credit-apply-use-1")?.entry_date).toBe("2026-04-20");
      expect(w.owed("inv-1")).toBe(800_000);
      expect(w.balance("CUSTOMER_CREDITS")).toBe(-500_000);
      expect(w.ledgerBalances()).toBe(true);
      expect(w.repository.listOpeningCustomerCredits(w.businessId)[0]).toMatchObject({ appliedPaise: 0, outstandingPaise: 500_000 });
      expect(w.repository.listOpeningCreditApplications(w.businessId)[0]).toMatchObject({ reversedOn: "2026-04-25" });
      // An undone use is not on the statement (as a cancelled receipt is not).
      const statement = w.repository.getCustomerStatement({ customerId: w.customerId });
      expect(statement.rows.map((r) => r.type)).toEqual(["OPENING_CREDIT", "INVOICE"]);
      expect(statement.closingBalancePaise).toBe(300_000);
      // Refused: a second undo, and an undo dated before the use.
      expect(() => w.repository.unapplyOpeningCustomerCredit({ id: "use-1", reversedOn: "2026-04-26", ...CONFIRM })).toThrow(/already undone on 25 April 2026/);
      // Now the credit can be reversed and the invoice cancelled.
      w.repository.reverseOpeningCustomerCredit({ id: "occ-1", reversedOn: "2026-04-26", ...CONFIRM });
      w.repository.cancelInvoice("inv-1");
      expect(w.ledgerBalances()).toBe(true);
    } finally {
      w.repository.close();
    }
  });

  it("undo after a credit note on the same invoice is allowed, as cancelling a receipt is: the note's refundable part stays owed back", () => {
    const w = world();
    try {
      w.credit();
      w.invoice();
      w.apply();
      // A full Rs 8,000 note on 20 May (today): Rs 3,000 is set against what was still owed, Rs 5,000
      // (the part the opening credit had settled) becomes refundable.
      w.repository.saveCreditNote({ id: "cn-1", invoiceId: "inv-1", number: "CN-1", reason: "Return", status: "DRAFT", lines: [{ description: "Back", quantity: 1, unitPricePaise: 800_000 }] });
      w.repository.finalizeCreditNote("cn-1");
      expect(w.owed("inv-1")).toBe(0);
      expect(w.repository.getCreditNoteBalance("cn-1").outstandingPaise).toBe(500_000);
      w.repository.unapplyOpeningCustomerCredit({ id: "use-1", reversedOn: "2026-05-20" });
      // Rs 8,000 - Rs 3,000 credited = Rs 5,000 owed again; we owe back Rs 5,000 opening credit + Rs 5,000 note.
      expect(w.owed("inv-1")).toBe(500_000);
      expect(w.balance("CUSTOMER_CREDITS")).toBe(-1_000_000);
      expect(w.balance("RECEIVABLES")).toBe(500_000);
      expect(w.ledgerBalances()).toBe(true);
    } finally {
      w.repository.close();
    }
  });

  it("refuses an undo dated before the use", () => {
    const w = world();
    try {
      w.credit();
      w.invoice();
      w.apply();
      expect(() => w.repository.unapplyOpeningCustomerCredit({ id: "use-1", reversedOn: "2026-04-19", ...CONFIRM })).toThrow(/cannot be before the credit was used \(20 April 2026\)/);
      expect(() => w.repository.unapplyOpeningCustomerCredit({ id: "nope", reversedOn: "2026-04-25", ...CONFIRM })).toThrow(/was not found/);
    } finally {
      w.repository.close();
    }
  });
});

describe("S22-3 projects and the cash view", () => {
  it("a project's invoice: two entries meeting in Inter-project Clearing - Customer Credits outside the project, Receivables inside it", () => {
    const w = world();
    try {
      const projectId = w.repository.createProject({ companyId: w.companyId, customerId: w.customerId, name: "Project A" });
      w.credit();
      w.invoice("inv-1", 800_000, "2026-04-15", { projectId });
      const posted = w.apply();
      expect(posted.id).toBe("je-opening-credit-apply-use-1-target");
      expect(w.lines("je-opening-credit-apply-use-1-source")).toEqual([
        { account: "CUSTOMER_CREDITS", dr: 500_000, cr: 0 },
        { account: "INTER_PROJECT_CLEARING", dr: 0, cr: 500_000 },
      ]);
      expect(w.entry("je-opening-credit-apply-use-1-source")?.project_id).toBeNull();
      expect(w.lines(posted.id)).toEqual([
        { account: "INTER_PROJECT_CLEARING", dr: 500_000, cr: 0 },
        { account: "RECEIVABLES", dr: 0, cr: 500_000 },
      ]);
      expect(w.entry(posted.id)?.project_id).toBe(projectId);
      expect(w.balance("INTER_PROJECT_CLEARING")).toBe(0);
      expect(w.owed("inv-1")).toBe(300_000);
      // Undo reverses both, each in its own project.
      w.repository.unapplyOpeningCustomerCredit({ id: "use-1", reversedOn: "2026-04-25", ...CONFIRM });
      expect(w.entry("je-opening-credit-unapply-use-1-source")?.project_id).toBeNull();
      expect(w.entry("je-opening-credit-unapply-use-1-target")?.project_id).toBe(projectId);
      expect(w.balance("INTER_PROJECT_CLEARING")).toBe(0);
      expect(w.balance("CUSTOMER_CREDITS")).toBe(-500_000);
      expect(w.owed("inv-1")).toBe(800_000);
      expect(w.ledgerBalances()).toBe(true);
    } finally {
      w.repository.close();
    }
  });

  it("cash basis, project invoice: the Inter-project Clearing lines net to nil - Rs 5,000 recognised in April, taken back in May", () => {
    const w = world("CASH");
    try {
      const projectId = w.repository.createProject({ companyId: w.companyId, customerId: w.customerId, name: "Project A" });
      w.credit();
      w.invoice("inv-1", 800_000, "2026-04-15", { projectId });
      const april = { businessId: w.businessId, basis: "CASH", fromDate: "2026-04-01", toDate: "2026-04-30" } as const;
      const may = { businessId: w.businessId, basis: "CASH", fromDate: "2026-05-01", toDate: "2026-05-31" } as const;
      w.apply();
      expect(w.repository.getProfitAndLoss(april).totalIncomePaise).toBe(500_000);
      expect(w.repository.getProfitAndLoss({ ...april, projectId }).totalIncomePaise).toBe(500_000);
      w.repository.unapplyOpeningCustomerCredit({ id: "use-1", reversedOn: "2026-05-05" });
      expect(w.repository.getProfitAndLoss(april).totalIncomePaise).toBe(500_000);
      expect(w.repository.getProfitAndLoss(may).totalIncomePaise).toBe(-500_000);
      expect(w.repository.getProfitAndLoss({ ...may, projectId }).totalIncomePaise).toBe(-500_000);
    } finally {
      w.repository.close();
    }
  });

  it("cash basis: Rs 5,000 of the sale is recognised in April when the credit is used; an undo on 5 May takes it back in May, April unchanged", () => {
    const w = world("CASH");
    try {
      w.credit();
      w.invoice();
      const april = { businessId: w.businessId, basis: "CASH", fromDate: "2026-04-01", toDate: "2026-04-30" } as const;
      const may = { businessId: w.businessId, basis: "CASH", fromDate: "2026-05-01", toDate: "2026-05-31" } as const;
      expect(w.repository.getProfitAndLoss(april).totalIncomePaise).toBe(0);
      w.apply();
      expect(w.repository.getProfitAndLoss(april).totalIncomePaise).toBe(500_000);
      w.repository.unapplyOpeningCustomerCredit({ id: "use-1", reversedOn: "2026-05-05" });
      expect(w.repository.getProfitAndLoss(april).totalIncomePaise).toBe(500_000);
      expect(w.repository.getProfitAndLoss(may).totalIncomePaise).toBe(-500_000);
    } finally {
      w.repository.close();
    }
  });
});

describe("S22-3 API", () => {
  it("POST /opening-customer-credits/:id/applications, GET /opening-credit-applications, POST /opening-credit-applications/:id/undo", async () => {
    const w = world();
    const app = buildApi(w.repository, { __unsafeDisableAuthForTests: true });
    try {
      w.credit();
      w.invoice();
      const used = await app.inject({
        method: "POST", url: "/opening-customer-credits/occ-1/applications",
        payload: { invoiceId: "inv-1", amountPaise: 200_000, appliedOn: "2026-04-20", confirmBackdatedMonth: true },
      });
      expect(used.statusCode).toBe(201);
      const useId = used.json<{ id: string }>().id;
      expect(w.owed("inv-1")).toBe(600_000);

      const over = await app.inject({
        method: "POST", url: "/opening-customer-credits/occ-1/applications",
        payload: { invoiceId: "inv-1", amountPaise: 300_001, appliedOn: "2026-04-20", confirmBackdatedMonth: true },
      });
      expect(over.statusCode).toBe(400);
      expect(over.json<{ error: string }>().error).toMatch(/Only Rs 3,000 is left/);

      const listed = await app.inject({ method: "GET", url: `/opening-credit-applications?businessId=${w.businessId}` });
      expect(listed.json<Array<{ id: string; amountPaise: number }>>()).toMatchObject([{ id: useId, amountPaise: 200_000 }]);

      const undone = await app.inject({ method: "POST", url: `/opening-credit-applications/${useId}/undo`, payload: { reversedOn: "2026-04-25", confirmBackdatedMonth: true } });
      expect(undone.statusCode).toBe(200);
      expect(w.owed("inv-1")).toBe(800_000);
    } finally {
      await app.close();
      w.repository.close();
    }
  });
});

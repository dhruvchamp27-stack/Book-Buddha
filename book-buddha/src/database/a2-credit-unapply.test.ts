import { describe, expect, it } from "vitest";
import { AccountingRepository } from "./repository.js";
import { buildCustomerStatement } from "./reports-customers.js";
import { openCustomerItemRows } from "./open-items.js";
import { todayAt } from "./test-clock.js";

/**
 * A2 slice 1, task 4: undo the use of a credit note on another invoice, by reversal.
 *
 * Hand figures (paise): INV-001 100,000 paid in full; CN-001 30,000 (so 30,000 sits in Customer
 * Credits); INV-002 100,000 unpaid. CN-001 used on INV-002 for 30,000 -> INV-002 owes 70,000.
 * Undoing the use puts INV-002 back to 100,000 owed and the note back to 30,000 unused.
 */

const BACKDATED = { confirmBackdatedMonth: true } as const;
const ACCOUNTS = ["CUSTOMER_CREDITS", "RECEIVABLES", "INTER_PROJECT_CLEARING"] as const;

function world(projects = false) {
  const r = new AccountingRepository(":memory:", todayAt("2026-01-05"));
  const companyId = r.createCompany({ name: "Co", accountingBasis: "ACCRUAL" });
  const businessId = r.createBusiness({ companyId, name: "Books" });
  const customerId = r.createCustomer({ companyId, name: "Ramesh" });
  const itemId = r.createItem({ companyId, name: "Novel", unit: "each", trackStock: false });
  const projectA = projects ? r.createProject({ companyId, customerId: customerId, name: "Project A" }) : undefined;
  const projectB = projects ? r.createProject({ companyId, customerId: customerId, name: "Project B" }) : undefined;
  const bal = (account: string, projectId?: string): number =>
    (
      r.db
        .prepare(
          `SELECT COALESCE(SUM(jl.debit_paise), 0) - COALESCE(SUM(jl.credit_paise), 0) AS b
             FROM journal_lines jl JOIN journal_entries je ON je.id = jl.journal_entry_id
            WHERE jl.account = ? AND (? IS NULL OR je.project_id = ?)`,
        )
        .get(account, projectId ?? null, projectId ?? null) as { b: number }
    ).b;
  const snapshot = (): Record<string, number> => {
    const out: Record<string, number> = {};
    for (const scope of [undefined, projectA, projectB]) {
      for (const a of ACCOUNTS) out[`${scope ?? "ALL"}|${a}`] = bal(a, scope);
    }
    return out;
  };
  const audit = (action: string): number =>
    (r.db.prepare("SELECT COUNT(*) AS n FROM audit_events WHERE action = ?").get(action) as { n: number }).n;
  const invoice = (id: string, date: string, projectId?: string): void => {
    r.saveDraft({
      id, number: id, businessId, customerId, paymentAccount: "RECEIVABLES", status: "DRAFT",
      taxType: "NONE", taxRateBasisPoints: 0, invoiceDate: date, ...(projectId === undefined ? {} : { projectId }),
      lines: [{ itemId, description: "Line", quantity: 1, unitPricePaise: 100_000 }],
    });
    r.finalizeInvoice(id, BACKDATED);
  };
  const owed = (invoiceId: string): number =>
    openCustomerItemRows(r.db, { includeSettled: true }).find((x) => x.documentId === invoiceId)?.outstandingPaise ?? -1;
  /** INV-001 paid, CN-001 30,000, INV-002 unpaid; returns the snapshot just before the apply. */
  const setup = (projectOf1?: string, projectOf2?: string): Record<string, number> => {
    invoice("INV-001", "2025-12-01", projectOf1);
    r.recordPayment("INV-001", 100_000, "2025-12-05", {}, BACKDATED);
    r.saveCreditNote({
      id: "CN-001", invoiceId: "INV-001", number: "CN-001", reason: "Return", noteDate: "2025-12-10", status: "DRAFT",
      lines: [{ itemId, description: "Returned", quantity: 1, unitPricePaise: 30_000 }],
    });
    r.finalizeCreditNote("CN-001", BACKDATED);
    invoice("INV-002", "2025-12-15", projectOf2);
    return snapshot();
  };
  const apply = (): void => {
    r.applyCreditNote({ id: "AP-1", creditNoteId: "CN-001", invoiceId: "INV-002", amountPaise: 30_000, appliedOn: "2025-12-20", ...BACKDATED });
  };
  return { r, customerId, projectA, projectB, bal, snapshot, audit, owed, setup, apply };
}

describe("A2: undo a credit-note use", () => {
  it("undoes a use by reversal", () => {
    const w = world();
    const before = w.setup();
    w.apply();
    expect(w.owed("INV-002")).toBe(70_000);
    expect(w.r.getCreditNoteBalance("CN-001").outstandingPaise).toBe(0);

    const reversal = w.r.unapplyCreditNote({ id: "AP-1", reversedOn: "2026-01-05" });
    expect(reversal.id).toBe("je-credit-unapply-AP-1");
    expect(w.owed("INV-002")).toBe(100_000);
    expect(w.r.getCreditNoteBalance("CN-001").outstandingPaise).toBe(30_000);
    expect(w.r.db.prepare("SELECT reversed_on, reversal_entry_id FROM credit_note_applications WHERE id = 'AP-1'").get())
      .toEqual({ reversed_on: "2026-01-05", reversal_entry_id: "je-credit-unapply-AP-1" });
    expect(w.audit("credit_note.application_undone")).toBe(1);
    expect(w.snapshot()).toEqual(before);
    expect(w.bal("RECEIVABLES")).toBe(100_000);
    expect(w.bal("CUSTOMER_CREDITS")).toBe(-30_000);
  });

  it("refuses a second undo", () => {
    const w = world();
    w.setup();
    w.apply();
    w.r.unapplyCreditNote({ id: "AP-1", reversedOn: "2026-01-05" });
    expect(() => w.r.unapplyCreditNote({ id: "AP-1", reversedOn: "2026-01-05" })).toThrow("This credit use was already undone on 5 January 2026.");
  });

  it("refuses an undo dated before the use", () => {
    const w = world();
    w.setup();
    w.apply();
    expect(() => w.r.unapplyCreditNote({ id: "AP-1", reversedOn: "2025-12-19", ...BACKDATED })).toThrow(/before the credit was used/);
  });

  it("refuses an unknown id", () => {
    const w = world();
    w.setup();
    expect(() => w.r.unapplyCreditNote({ id: "nope", reversedOn: "2026-01-05" })).toThrow("No credit-note application nope.");
  });

  it("a back-dated undo needs the confirm", () => {
    const w = world();
    w.setup();
    w.apply();
    expect(() => w.r.unapplyCreditNote({ id: "AP-1", reversedOn: "2025-12-28" })).toThrow();
    expect(w.r.db.prepare("SELECT reversed_on FROM credit_note_applications WHERE id = 'AP-1'").get()).toEqual({ reversed_on: null });
    expect(() => w.r.unapplyCreditNote({ id: "AP-1", reversedOn: "2025-12-28", ...BACKDATED })).not.toThrow();
  });

  it("cross-project undo restores each project", () => {
    const w = world(true);
    const before = w.setup(w.projectA, w.projectB);
    w.apply();
    expect(w.snapshot()).not.toEqual(before);
    const reversal = w.r.unapplyCreditNote({ id: "AP-1", reversedOn: "2026-01-05" });
    expect(reversal.id).toBe("je-credit-unapply-AP-1-target");
    expect(w.r.db.prepare("SELECT reversal_entry_id FROM credit_note_applications WHERE id = 'AP-1'").get())
      .toEqual({ reversal_entry_id: "je-credit-unapply-AP-1-target" });
    expect(w.r.db.prepare("SELECT project_id FROM journal_entries WHERE id = 'je-credit-unapply-AP-1-source'").get()).toEqual({ project_id: w.projectA });
    expect(w.r.db.prepare("SELECT project_id FROM journal_entries WHERE id = 'je-credit-unapply-AP-1-target'").get()).toEqual({ project_id: w.projectB });
    expect(w.snapshot()).toEqual(before);
  });

  it("the credit note can then be cancelled", () => {
    const w = world();
    w.setup();
    w.apply();
    expect(() => w.r.cancelCreditNote("CN-001")).toThrow(/undo the use first/);
    w.r.unapplyCreditNote({ id: "AP-1", reversedOn: "2026-01-05" });
    expect(() => w.r.cancelCreditNote("CN-001")).not.toThrow();
  });

  it("INV-002 can be paid in full after the undo", () => {
    const w = world();
    w.setup();
    w.apply();
    w.r.unapplyCreditNote({ id: "AP-1", reversedOn: "2026-01-05" });
    expect(() => w.r.recordPayment("INV-002", 100_000, "2026-01-05")).not.toThrow();
    expect(w.owed("INV-002")).toBe(0);
  });

  it("statement and unapplied credit ignore the undone use", () => {
    const w = world();
    w.setup();
    w.apply();
    expect(JSON.stringify(buildCustomerStatement(w.r.db, { customerId: w.customerId }))).toContain("CREDIT_APPLIED");
    expect(buildCustomerStatement(w.r.db, { customerId: w.customerId }).unappliedCreditPaise).toBe(0);
    w.r.unapplyCreditNote({ id: "AP-1", reversedOn: "2026-01-05" });
    const statement = buildCustomerStatement(w.r.db, { customerId: w.customerId });
    expect(JSON.stringify(statement)).not.toContain("CREDIT_APPLIED");
    expect(statement.unappliedCreditPaise).toBe(30_000);
  });

  it("lists applications with undo state", () => {
    const w = world();
    w.setup();
    w.apply();
    expect(w.r.listCreditNoteApplications("CN-001")).toEqual([
      { id: "AP-1", invoiceId: "INV-002", amountPaise: 30_000, appliedOn: "2025-12-20", reversedOn: null },
    ]);
    w.r.unapplyCreditNote({ id: "AP-1", reversedOn: "2026-01-05" });
    expect(w.r.listCreditNoteApplications("CN-001")).toEqual([
      { id: "AP-1", invoiceId: "INV-002", amountPaise: 30_000, appliedOn: "2025-12-20", reversedOn: "2026-01-05" },
    ]);
  });
});

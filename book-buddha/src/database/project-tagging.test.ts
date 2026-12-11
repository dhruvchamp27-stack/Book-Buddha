import { describe, expect, it } from "vitest";
import { AccountingRepository, RepositoryValidationError } from "./repository.js";
import { applyProjectDimensionSchema } from "./project-dimension-schema.js";
import { buildApi } from "../api/server.js";
import { todayAt } from "./test-clock.js";

interface World {
  repository: AccountingRepository;
  companyId: string;
  businessId: string;
  customerId: string;
  supplierId: string;
  stockItemId: string;
  projectA: string;
  projectB: string;
}

function setup(): World {
  const repository = new AccountingRepository(":memory:", todayAt("2026-11-01"));
  const companyId = repository.createCompany({ name: "Co" });
  const businessId = repository.createBusiness({ companyId, name: "Books" });
  const customerId = repository.createCustomer({ companyId, name: "Host School" });
  const supplierId = repository.createSupplier({ companyId, name: "Paper House" });
  const stockItemId = repository.createItem({ companyId, name: "Atlas", unit: "each", trackStock: true });
  const projectA = repository.createProject({ companyId, customerId: customerId, name: "Project A" });
  const projectB = repository.createProject({ companyId, customerId: customerId, name: "Project B" });
  return { repository, companyId, businessId, customerId, supplierId, stockItemId, projectA, projectB };
}

function projectOf(repository: AccountingRepository, entryId: string): string | null {
  const row = repository.db.prepare("SELECT project_id FROM journal_entries WHERE id = ?").get(entryId) as { project_id: string | null } | undefined;
  if (row === undefined) throw new Error(`No journal entry ${entryId}`);
  return row.project_id;
}

function entryProjects(repository: AccountingRepository): Record<string, string | null> {
  const rows = repository.db.prepare("SELECT id, project_id FROM journal_entries ORDER BY id").all() as Array<{ id: string; project_id: string | null }>;
  return Object.fromEntries(rows.map((r) => [r.id, r.project_id]));
}

function buy(w: World, id: string, quantity: number, unitPricePaise: number, projectId?: string): void {
  const bill = w.repository.createPurchaseBill({
    id, businessId: w.businessId, supplierId: w.supplierId, number: id, billDate: "2026-11-01", paymentAccount: "CASH",
    ...(projectId === undefined ? {} : { projectId }),
    lines: [{ itemId: w.stockItemId, description: "Atlas", quantity, unitPricePaise }],
  });
  w.repository.finalizePurchaseBill(bill.id);
}

function sell(w: World, id: string, quantity: number, unitPricePaise: number, projectId?: string, account: "CASH" | "RECEIVABLES" = "CASH"): void {
  w.repository.saveDraft({
    id, number: id, businessId: w.businessId, customerId: w.customerId, paymentAccount: account, status: "DRAFT",
    ...(projectId === undefined ? {} : { projectId }),
    lines: [{ itemId: w.stockItemId, description: "Atlas", quantity, unitPricePaise }],
  });
  w.repository.finalizeInvoice(id);
}

function creditNote(w: World, id: string, invoiceId: string, quantity: number, unitPricePaise: number): void {
  w.repository.saveCreditNote({
    id, invoiceId, number: id, reason: "Returned", status: "DRAFT",
    lines: [{ itemId: w.stockItemId, description: "Atlas", quantity, unitPricePaise }],
  });
  w.repository.finalizeCreditNote(id);
}

describe("project tagging, slice 8b", () => {
  describe("journal entries carry the project of their source document", () => {
    it("tags the invoice finalize, COGS, payment and credit note entries with the invoice project", () => {
      const w = setup();
      buy(w, "B0", 10, 4000);
      sell(w, "I1", 4, 10000, w.projectA, "RECEIVABLES");
      const payment = w.repository.recordPayment("I1", 10000);
      creditNote(w, "CN1", "I1", 1, 10000);
      expect(projectOf(w.repository, "je-I1")).toBe(w.projectA);
      expect(projectOf(w.repository, "je-inventory-I1")).toBe(w.projectA);
      expect(projectOf(w.repository, `je-payment-${payment.id}`)).toBe(w.projectA);
      expect(projectOf(w.repository, "je-credit-note-CN1")).toBe(w.projectA);
      expect(projectOf(w.repository, "je-credit-note-inventory-CN1")).toBe(w.projectA);
      expect(projectOf(w.repository, "je-bill-B0")).toBeNull();
    });

    it("tags the invoice cancellation reversal and inventory reversal with the invoice project", () => {
      const w = setup();
      buy(w, "B0", 10, 4000);
      sell(w, "I1", 4, 10000, w.projectB);
      w.repository.cancelInvoice("I1");
      expect(projectOf(w.repository, "je-I1-reversal")).toBe(w.projectB);
      expect(projectOf(w.repository, "je-inventory-I1-reversal")).toBe(w.projectB);
    });

    it("tags bill and expense finalize, supplier payments and cancellations with the document project", () => {
      const w = setup();
      const bill = w.repository.createPurchaseBill({
        id: "PB1", businessId: w.businessId, supplierId: w.supplierId, projectId: w.projectA, number: "PB1", billDate: "2026-11-01",
        paymentAccount: "PAYABLES", lines: [{ description: "Stall hire", quantity: 1, unitPricePaise: 50000 }],
      });
      const expense = w.repository.createExpense({
        id: "EX1", businessId: w.businessId, supplierId: w.supplierId, projectId: w.projectB, number: "EX1", expenseDate: "2026-11-02",
        description: "Transport", amountPaise: 20000, paymentAccount: "PAYABLES",
      });
      expect(bill.projectId).toBe(w.projectA);
      expect(expense.projectId).toBe(w.projectB);
      w.repository.finalizePurchaseBill("PB1");
      w.repository.finalizeExpense("EX1");
      const billPay = w.repository.recordSupplierPayment({ billId: "PB1", amountPaise: 10000 });
      const expensePay = w.repository.recordSupplierPayment({ expenseId: "EX1", amountPaise: 5000 });
      expect(projectOf(w.repository, "je-bill-PB1")).toBe(w.projectA);
      expect(projectOf(w.repository, "je-expense-EX1")).toBe(w.projectB);
      expect(projectOf(w.repository, `je-supplier-payment-${billPay.id}`)).toBe(w.projectA);
      expect(projectOf(w.repository, `je-supplier-payment-${expensePay.id}`)).toBe(w.projectB);

      const bill2 = w.repository.createPurchaseBill({
        id: "PB2", businessId: w.businessId, supplierId: w.supplierId, projectId: w.projectB, number: "PB2", billDate: "2026-11-03",
        paymentAccount: "CASH", lines: [{ description: "Banners", quantity: 1, unitPricePaise: 1000 }],
      });
      const expense2 = w.repository.createExpense({
        id: "EX2", businessId: w.businessId, projectId: w.projectA, number: "EX2", expenseDate: "2026-11-03",
        description: "Tea", amountPaise: 300, paymentAccount: "CASH",
      });
      w.repository.finalizePurchaseBill(bill2.id);
      w.repository.finalizeExpense(expense2.id);
      w.repository.cancelPurchaseBill("PB2");
      w.repository.cancelExpense("EX2");
      expect(projectOf(w.repository, "je-bill-PB2-reversal")).toBe(w.projectB);
      expect(projectOf(w.repository, "je-expense-EX2-reversal")).toBe(w.projectA);
    });

    it("leaves project_id NULL for everything when no project is used, and never throws", () => {
      const w = setup();
      expect(() => {
        buy(w, "B1", 10, 4000);
        sell(w, "I1", 2, 10000, undefined, "RECEIVABLES");
        w.repository.recordPayment("I1", 5000);
        creditNote(w, "CN1", "I1", 1, 10000);
        sell(w, "I2", 1, 10000);
        w.repository.cancelInvoice("I2");
        w.repository.createExpense({
          id: "EX1", businessId: w.businessId, supplierId: w.supplierId, number: "EX1", expenseDate: "2026-11-02",
          description: "Transport", amountPaise: 20000, paymentAccount: "PAYABLES",
        });
        w.repository.finalizeExpense("EX1");
        w.repository.recordSupplierPayment({ expenseId: "EX1", amountPaise: 100 });
      }).not.toThrow();
      const projects = entryProjects(w.repository);
      expect(Object.keys(projects).length).toBeGreaterThan(8);
      expect(Object.values(projects).every((f) => f === null)).toBe(true);
      expect(w.repository.listStockMovements().every((m) => m.projectId === undefined)).toBe(true);
      expect(w.repository.getPurchaseBill("B1").projectId).toBeUndefined();
    });

    it("does not cross-contaminate two projects under one business", () => {
      const w = setup();
      buy(w, "B0", 20, 4000);
      sell(w, "IA", 3, 10000, w.projectA);
      sell(w, "IB", 2, 10000, w.projectB);
      w.repository.cancelInvoice("IB");
      const projects = entryProjects(w.repository);
      expect(projects["je-IA"]).toBe(w.projectA);
      expect(projects["je-inventory-IA"]).toBe(w.projectA);
      expect(projects["je-IB"]).toBe(w.projectB);
      expect(projects["je-IB-reversal"]).toBe(w.projectB);
      const a = w.repository.db.prepare("SELECT COUNT(*) AS n FROM journal_entries WHERE project_id = ?").get(w.projectA) as { n: number };
      const b = w.repository.db.prepare("SELECT COUNT(*) AS n FROM journal_entries WHERE project_id = ?").get(w.projectB) as { n: number };
      expect(a.n).toBe(2);
      expect(b.n).toBe(4);
      const saleProjects = w.repository.listStockMovements().filter((m) => m.movementType === "SALE").map((m) => [m.sourceId, m.projectId]);
      expect(saleProjects).toEqual([["IA", w.projectA], ["IB", w.projectB]]);
    });

    it("validates the project in the repository: empty or unknown is refused", () => {
      const w = setup();
      const insert = (projectId: string): void =>
        (w.repository as unknown as { insertJournalEntry(e: unknown, d: unknown): void }).insertJournalEntry(
          { id: "je-x", sourceId: "x", description: "x", isReversal: false, lines: [] },
          { businessId: w.businessId, entryDate: "2026-11-01", projectId },
        );
      expect(() => insert("")).toThrow(RepositoryValidationError);
      expect(() => insert("   ")).toThrow(RepositoryValidationError);
      expect(() => insert("no-such-project")).toThrow(/not found/);
    });
  });

  describe("stock movements carry the project as a reporting tag only", () => {
    // Two invoices, because R3 made cancelling a CREDITED invoice illegal: cancellation reverses
    // the original entry in full, so on a credited invoice it reversed more than was ever owed
    // and left SALES with a debit balance and RECEIVABLES negative. The tagging this test is
    // about is unaffected - one invoice carries the credit note, the other is cancelled, and both
    // reversal routes still tag their stock movement with the source project.
    it("tags PURCHASE, SALE and SALE_REVERSAL (cancel and credit note) with the source project", () => {
      const w = setup();
      buy(w, "B1", 10, 4000, w.projectA);
      sell(w, "I1", 4, 10000, w.projectB);
      creditNote(w, "CN1", "I1", 1, 10000);
      sell(w, "I2", 2, 10000, w.projectB);
      w.repository.cancelInvoice("I2");
      const moves = w.repository.listStockMovements().map((m) => [m.movementType, m.sourceId, m.projectId]);
      expect(moves).toEqual([
        ["PURCHASE", "B1", w.projectA],
        ["SALE", "I1", w.projectB],
        ["SALE_REVERSAL", "CN1", w.projectB],
        ["SALE", "I2", w.projectB],
        ["SALE_REVERSAL", "I2", w.projectB],
      ]);
      // And the illegal combination is refused rather than silently corrupting the ledger.
      expect(() => w.repository.cancelInvoice("I1")).toThrow(/credit notes? against it/); // slice 2: a cash sale's note now meets the live-notes guard (singular wording)
    });

    it("lets OPENING and ADJUSTMENT take an explicit project or none, and validates it", () => {
      const w = setup();
      const opening = w.repository.addStockMovement({ itemId: w.stockItemId, movementType: "OPENING", quantity: 5, unitCostPaise: 100, projectId: w.projectA });
      const adjust = w.repository.addStockMovement({ itemId: w.stockItemId, movementType: "ADJUSTMENT", quantity: 1, unitCostPaise: 100 });
      expect(opening.projectId).toBe(w.projectA);
      expect(adjust.projectId).toBeUndefined();
      expect(() => w.repository.addStockMovement({ itemId: w.stockItemId, movementType: "OPENING", quantity: 1, unitCostPaise: 1, projectId: "ghost" }))
        .toThrow(RepositoryValidationError);
      // S17: a bare PURCHASE is refused outright now (it used to be refused only with a project tag).
      expect(() => w.repository.addStockMovement({ itemId: w.stockItemId, movementType: "PURCHASE", quantity: 1, unitCostPaise: 1, projectId: w.projectA }))
        .toThrow(RepositoryValidationError);
    });

    it("keeps one shared pool: quantity on hand is a single figure whatever the projects", () => {
      const w = setup();
      buy(w, "B1", 10, 4000, w.projectA);
      buy(w, "B2", 5, 5000, w.projectB);
      sell(w, "I1", 12, 10000, w.projectB);
      const balance = w.repository.getStockBalances().find((b) => b.itemId === w.stockItemId);
      expect(balance?.quantity).toBe(3);
      expect(balance?.valuePaise).toBe(3 * 5000);
    });

    it("FIFO output is IDENTICAL with projects attached and with none (COGS, valuation, layer consumption)", () => {
      /** The same purchase/sale/return/cancel script, with or without projects on every document. */
      const run = (withProjects: boolean) => {
        const w = setup();
        const f = (project: string): string | undefined => (withProjects ? project : undefined);
        buy(w, "B1", 10, 4000, f(w.projectA));
        buy(w, "B2", 10, 5000, f(w.projectB));
        buy(w, "B3", 5, 6000);
        w.repository.addStockMovement({ itemId: w.stockItemId, movementType: "ADJUSTMENT", quantity: 2, unitCostPaise: 3000, ...(withProjects ? { projectId: w.projectA } : {}) });
        sell(w, "I1", 13, 10000, f(w.projectB));      // crosses lots, mixed-project layers
        sell(w, "I2", 4, 10000, f(w.projectA));       // consumes across a project boundary
        creditNote(w, "CN1", "I1", 3, 10000);
        sell(w, "I3", 6, 10000);                   // projectless sale draws on project-tagged layers
        w.repository.cancelInvoice("I3");
        sell(w, "I4", 9, 10000, f(w.projectA));
        const trial = w.repository.getTrialBalance();
        const cogs = trial.find((r) => r.account === "COGS");
        const inventory = trial.find((r) => r.account === "INVENTORY");
        return {
          trial,
          cogs: cogs === undefined ? 0 : cogs.debitPaise - cogs.creditPaise,
          inventory: inventory === undefined ? 0 : inventory.debitPaise - inventory.creditPaise,
          balances: w.repository.getStockBalances().map(({ itemId: _ignored, ...rest }) => rest),
          // Layer consumption: the exact (item, source, type, qty, cost) sequence, in order.
          movements: w.repository.listStockMovements().map((m) => [m.itemId === w.stockItemId, m.sourceId, m.movementType, m.quantityDelta, m.unitCostPaise]),
          entryLines: w.repository.db.prepare(
            "SELECT je.id AS id, jl.account AS account, jl.debit_paise AS d, jl.credit_paise AS c FROM journal_lines jl JOIN journal_entries je ON je.id = jl.journal_entry_id WHERE je.id LIKE 'je-inventory-%' OR je.id LIKE 'je-credit-note-inventory-%' ORDER BY je.id, jl.rowid",
          ).all(),
          projectTagged: w.repository.listStockMovements().filter((m) => m.projectId !== undefined).length,
        };
      };
      const plain = run(false);
      const tagged = run(true);
      expect(plain.projectTagged).toBe(0);
      expect(tagged.projectTagged).toBeGreaterThan(5); // the projects really were attached
      expect(tagged.cogs).toBe(plain.cogs);
      expect(tagged.cogs).toBeGreaterThan(0);
      expect(tagged.inventory).toBe(plain.inventory);
      expect(tagged.balances).toEqual(plain.balances);
      expect(tagged.movements).toEqual(plain.movements);
      expect(tagged.entryLines).toEqual(plain.entryLines);
      expect(tagged.trial).toEqual(plain.trial);
    });
  });

  describe("bills and expenses validate the project", () => {
    function foreign(w: World): string {
      const otherCompany = w.repository.createCompany({ name: "Other Co" });
      const host = w.repository.createCustomer({ companyId: otherCompany, name: "Other School" });
      return w.repository.createProject({ companyId: otherCompany, customerId: host, name: "Foreign Project" });
    }

    it("rejects a project from a different company on a bill", () => {
      const w = setup();
      expect(() => w.repository.createPurchaseBill({
        businessId: w.businessId, supplierId: w.supplierId, projectId: foreign(w), number: "PB", billDate: "2026-11-01",
        paymentAccount: "CASH", lines: [{ description: "x", quantity: 1, unitPricePaise: 100 }],
      })).toThrow(/same company/);
      expect(w.repository.listPurchaseBills()).toEqual([]);
    });

    it("rejects a project from a different company on an expense", () => {
      const w = setup();
      expect(() => w.repository.createExpense({
        businessId: w.businessId, projectId: foreign(w), number: "EX", expenseDate: "2026-11-01",
        description: "x", amountPaise: 100, paymentAccount: "CASH",
      })).toThrow(/same company/);
      expect(w.repository.listExpenses()).toEqual([]);
    });

    it("rejects an unknown or empty project on a bill and an expense", () => {
      const w = setup();
      for (const projectId of ["ghost", ""]) {
        expect(() => w.repository.createPurchaseBill({
          businessId: w.businessId, supplierId: w.supplierId, projectId, number: "PB", billDate: "2026-11-01",
          paymentAccount: "CASH", lines: [{ description: "x", quantity: 1, unitPricePaise: 100 }],
        })).toThrow(RepositoryValidationError);
        expect(() => w.repository.createExpense({
          businessId: w.businessId, projectId, number: "EX", expenseDate: "2026-11-01",
          description: "x", amountPaise: 100, paymentAccount: "CASH",
        })).toThrow(RepositoryValidationError);
      }
    });
  });

  describe("immutability", () => {
    it("refuses to change the project of a finalized invoice through the only update path", () => {
      const w = setup();
      buy(w, "B0", 10, 4000);
      sell(w, "I1", 1, 10000, w.projectA);
      const finalized = w.repository.getInvoice("I1");
      expect(() => w.repository.updateDraft({ ...finalized, projectId: w.projectB })).toThrow(/Only draft/);
      expect(w.repository.getInvoice("I1").projectId).toBe(w.projectA);
    });

    it("offers no way to edit the project of a bill or an expense after creation", () => {
      const repo = new AccountingRepository() as unknown as Record<string, unknown>;
      const editors = Object.getOwnPropertyNames(AccountingRepository.prototype).filter((n) => /^(update|set|edit|patch)(PurchaseBill|Expense|Bill)\b/i.test(n));
      expect(editors).toEqual([]);
      expect(typeof repo["updatePurchaseBill"]).toBe("undefined");
      expect(typeof repo["updateExpense"]).toBe("undefined");
    });
  });

  describe("forward writes agree with migration v6's backfill", () => {
    it("re-deriving every invoice entry's project with the v6 backfill reproduces what the forward path wrote", () => {
      const w = setup();
      buy(w, "B0", 30, 4000);
      sell(w, "I1", 4, 10000, w.projectA, "RECEIVABLES");
      w.repository.recordPayment("I1", 10000);
      creditNote(w, "CN1", "I1", 1, 10000);
      sell(w, "I2", 2, 10000, w.projectB);
      w.repository.cancelInvoice("I2");
      sell(w, "I3", 2, 10000);                       // no project
      const forward = entryProjects(w.repository);
      // Wipe the dimension on the invoice-sourced entries, then let the v6 mapping fill it back.
      w.repository.db.exec("UPDATE journal_entries SET project_id = NULL WHERE source_type = 'INVOICE'");
      // The v6 body is a historical migration and speaks the pre-v48 names, so put those names back for
      // the length of the call (renames only - no data moves), then restore the current ones.
      const db = w.repository.db;
      const tagged = ["invoices", "journal_entries", "stock_movements", "purchase_bills", "expenses"];
      db.exec("ALTER TABLE projects RENAME TO fairs; ALTER TABLE fairs RENAME COLUMN customer_id TO host_customer_id;");
      for (const table of tagged) db.exec(`ALTER TABLE ${table} RENAME COLUMN project_id TO fair_id`);
      applyProjectDimensionSchema(db);
      for (const table of tagged) db.exec(`ALTER TABLE ${table} RENAME COLUMN fair_id TO project_id`);
      db.exec("ALTER TABLE fairs RENAME COLUMN host_customer_id TO customer_id; ALTER TABLE fairs RENAME TO projects;");
      expect(entryProjects(w.repository)).toEqual(forward);
      expect(forward["je-I1"]).toBe(w.projectA);
      expect(forward["je-I3"]).toBeNull();
    });
  });

  describe("API", () => {
    it("accepts projectId on /purchase-bills and /expenses and rejects an empty one", async () => {
      const w = setup();
      const app = buildApi(w.repository, { __unsafeDisableAuthForTests: true });
      try {
        const bill = await app.inject({
          method: "POST", url: "/purchase-bills",
          payload: { businessId: w.businessId, supplierId: w.supplierId, projectId: w.projectA, number: "PB-API", paymentAccount: "CASH", lines: [{ description: "x", quantity: 1, unitPricePaise: 100 }] },
        });
        expect(bill.statusCode).toBe(201);
        expect(bill.json().projectId).toBe(w.projectA);
        const expense = await app.inject({
          method: "POST", url: "/expenses",
          payload: { businessId: w.businessId, projectId: w.projectB, number: "EX-API", description: "x", amountPaise: 100, paymentAccount: "CASH" },
        });
        expect(expense.statusCode).toBe(201);
        expect(expense.json().projectId).toBe(w.projectB);
        const plain = await app.inject({
          method: "POST", url: "/expenses",
          payload: { businessId: w.businessId, number: "EX-API-2", description: "x", amountPaise: 100, paymentAccount: "CASH" },
        });
        expect(plain.statusCode).toBe(201);
        expect(plain.json().projectId).toBeUndefined();
        const empty = await app.inject({
          method: "POST", url: "/expenses",
          payload: { businessId: w.businessId, projectId: "", number: "EX-API-3", description: "x", amountPaise: 100, paymentAccount: "CASH" },
        });
        expect(empty.statusCode).toBe(400);
      } finally {
        await app.close();
      }
    });
  });
});

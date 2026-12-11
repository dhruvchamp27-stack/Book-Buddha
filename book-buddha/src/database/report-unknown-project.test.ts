import { describe, expect, it } from "vitest";
import { AccountingRepository, RepositoryValidationError } from "./repository.js";
import {
  creditNoteReport, salesByBusiness, salesByCustomer, salesByProject, salesByItem, salesByTax, salesReturnReport,
} from "./reports-sales.js";
import { stockMovementReport, transactionDetailByAccount, transactionListByDate } from "./reports-transactions.js";
import { todayAt } from "./test-clock.js";

// S11-9: a report for a project that does not exist must say so, not return zero rows (which reads as
// "no sales at that project"). A real project with no activity still legitimately yields an empty report.

interface World { repository: AccountingRepository; projectA: string; projectB: string }

function setup(): World {
  const repository = new AccountingRepository(":memory:", todayAt("2026-11-30"));
  const companyId = repository.createCompany({ name: "Co" });
  const businessId = repository.createBusiness({ companyId, name: "Books A" });
  const customerId = repository.createCustomer({ companyId, name: "Host School" });
  const supplierId = repository.createSupplier({ companyId, name: "Paper House" });
  const itemId = repository.createItem({ companyId, name: "Atlas", unit: "each", trackStock: true });
  const projectA = repository.createProject({ companyId, customerId: customerId, name: "Project A" });
  const projectB = repository.createProject({ companyId, customerId: customerId, name: "Project B" });
  const bill = repository.createPurchaseBill({
    id: "B0", businessId, supplierId, number: "B0", billDate: "2026-10-01", paymentAccount: "CASH",
    lines: [{ itemId, description: "Atlas", quantity: 20, unitPricePaise: 4000 }],
  });
  repository.finalizePurchaseBill(bill.id, { confirmBackdatedMonth: true }); // October bill, today pinned in late November
  const sell = (id: string, quantity: number, projectId: string, date: string): void => {
    repository.saveDraft({
      id, number: id, businessId, customerId, paymentAccount: "CASH", status: "DRAFT", projectId, invoiceDate: date,
      lines: [{ itemId, description: "Atlas", quantity, unitPricePaise: 10000 }],
    });
    repository.finalizeInvoice(id);
  };
  sell("IA", 4, projectA, "2026-11-05"); // Project A: 40,000
  sell("IB", 2, projectB, "2026-11-08"); // Project B: 20,000
  // Project A returns 1 Atlas at 10,000: Project A nets to 30,000 of sales with a 10,000 credit note.
  repository.saveCreditNote({
    id: "CNA", invoiceId: "IA", number: "CN-A", reason: "Return", status: "DRAFT",
    lines: [{ itemId, description: "Atlas", quantity: 1, unitPricePaise: 10000 }],
  });
  repository.finalizeCreditNote("CNA");
  return { repository, projectA, projectB };
}

type Run = (w: World, projectId?: string) => unknown;
const f = (projectId: string | undefined): { projectId?: string } => (projectId === undefined ? {} : { projectId });
/** The one customer in this world (the project's customer, who is also the buyer). */
/**
 * setup() sells for CASH, so nothing is owed. The open-items reports need an unpaid invoice in Project A
 * to have data to return; it is added only by the entries that need it, so every other entry keeps
 * the exact figures above. Idempotent per world.
 */
function withUnpaidInvoice(w: World): World {
  const one = (sql: string): string => (w.repository.db.prepare(sql).get() as { id: string }).id;
  if (w.repository.db.prepare("SELECT 1 FROM invoices WHERE id = 'IR'").get() !== undefined) return w;
  w.repository.saveDraft({
    id: "IR", number: "IR", businessId: one("SELECT id FROM businesses LIMIT 1"), customerId: one("SELECT id FROM customers LIMIT 1"),
    paymentAccount: "RECEIVABLES", status: "DRAFT", projectId: w.projectA, invoiceDate: "2026-11-06",
    lines: [{ itemId: one("SELECT id FROM items LIMIT 1"), description: "Atlas", quantity: 1, unitPricePaise: 10000 }],
  });
  w.repository.finalizeInvoice("IR");
  return w;
}
const hostCustomer = (w: World): string => (w.repository.db.prepare("SELECT id FROM customers LIMIT 1").get() as { id: string }).id;

/** All ten public entry points (the trial balance, P&L and balance-sheet rows share one of them). */
const ENTRY_POINTS: ReadonlyArray<{ name: string; run: Run; real: (result: any) => void }> = [
  { name: "reportConditions wrapper (getProfitAndLoss)", run: (w, id) => w.repository.getProfitAndLoss(f(id)), real: (r) => expect(r.totalIncomePaise).toBe(30000) },
  { name: "reportConditions wrapper (getTrialBalance)", run: (w, id) => w.repository.getTrialBalance(f(id)), real: (r) => expect(r.find((x: { account: string }) => x.account === "SALES").creditPaise).toBe(30000) },
  { name: "reportConditions wrapper (getGeneralLedger)", run: (w, id) => w.repository.getGeneralLedger(f(id)), real: (r) => expect(r.length).toBeGreaterThan(0) },
  { name: "reportConditions wrapper (deriveCashView)", run: (w, id) => w.repository.deriveCashView(f(id)), real: (r) => expect(r.recognitions.every((x: { documentId: string }) => x.documentId === "IA")).toBe(true) },
  { name: "salesByCustomer", run: (w, id) => salesByCustomer(w.repository.db, f(id)), real: (r) => expect(r.totals).toMatchObject({ invoicedPaise: 40000, creditNotesPaise: 10000, netSalesPaise: 30000 }) },
  { name: "salesByBusiness", run: (w, id) => salesByBusiness(w.repository.db, f(id)), real: (r) => expect(r.totals).toMatchObject({ invoicedPaise: 40000, creditNotesPaise: 10000, netSalesPaise: 30000 }) },
  { name: "salesByProject", run: (w, id) => salesByProject(w.repository.db, f(id)), real: (r) => expect(r.totals).toMatchObject({ invoicedPaise: 40000, creditNotesPaise: 10000, netSalesPaise: 30000 }) },
  { name: "salesByTax", run: (w, id) => salesByTax(w.repository.db, f(id)), real: (r) => expect(r.totals).toMatchObject({ invoicedPaise: 40000, creditNotesPaise: 10000, netSalesPaise: 30000 }) },
  { name: "creditNoteReport", run: (w, id) => creditNoteReport(w.repository.db, f(id)), real: (r) => { expect(r.rows).toHaveLength(1); expect(r.rows[0]).toMatchObject({ creditNoteId: "CNA", invoiceId: "IA", taxablePaise: 10000, valuePaise: 10000 }); expect(r.totals.valuePaise).toBe(10000); } },
  { name: "salesReturnReport", run: (w, id) => salesReturnReport(w.repository.db, f(id)), real: (r) => { expect(r.rows).toHaveLength(1); expect(r.rows[0]).toMatchObject({ creditNoteId: "CNA", itemName: "Atlas", quantity: 1, valuePaise: 10000 }); expect(r.byItem).toHaveLength(1); expect(r.totalValuePaise).toBe(10000); } },
  { name: "salesByItem", run: (w, id) => salesByItem(w.repository.db, f(id)), real: (r) => expect(r.length).toBeGreaterThan(0) },
  { name: "transactionListByDate", run: (w, id) => transactionListByDate(w.repository.db, f(id)), real: (r) => expect(r.length).toBeGreaterThan(0) },
  { name: "transactionDetailByAccount", run: (w, id) => transactionDetailByAccount(w.repository.db, f(id)), real: (r) => expect(r.length).toBeGreaterThan(0) },
  { name: "stockMovementReport", run: (w, id) => stockMovementReport(w.repository.db, f(id)), real: (r) => expect(r.length).toBeGreaterThan(0) },
  // Session 12: the four customer / profitability reports, and getReceivables now that it takes a project.
  { name: "getReceivables (projectId)", run: (w, id) => withUnpaidInvoice(w).repository.getReceivables(f(id)), real: (r) => { expect(r).toHaveLength(1); expect(r[0]).toMatchObject({ invoiceId: "IR", outstandingPaise: 10000 }); } },
  { name: "getCustomerStatement", run: (w, id) => withUnpaidInvoice(w).repository.getCustomerStatement({ customerId: hostCustomer(w), ...f(id) }), real: (r) => expect(r.rows.length).toBeGreaterThan(0) },
  { name: "getCustomerBalanceDetail", run: (w, id) => withUnpaidInvoice(w).repository.getCustomerBalanceDetail(f(id)), real: (r) => { expect(r.groups.flatMap((g: { items: unknown[] }) => g.items).length).toBeGreaterThan(0); expect(r.groups.flatMap((g: { items: Array<{ kind: string }> }) => g.items).some((i: { kind: string }) => i.kind === "INVOICE")).toBe(true); } },
  { name: "getCollections", run: (w, id) => withUnpaidInvoice(w).repository.getCollections(f(id)), real: (r) => expect(r.rows.length).toBeGreaterThan(0) },
  { name: "getItemProfitability", run: (w, id) => w.repository.getItemProfitability(f(id)), real: (r) => expect(r.rows.length).toBeGreaterThan(0) },
];

describe("a report for an unknown project is an error, not an empty report (S11-9)", () => {
  for (const entry of ENTRY_POINTS) {
    it(`${entry.name}: an unknown project throws and names it`, () => {
      const w = setup();
      try {
        expect(() => entry.run(w, "no-such-project")).toThrow(RepositoryValidationError);
        expect(() => entry.run(w, "no-such-project")).toThrow(/Project no-such-project was not found/);
      } finally {
        w.repository.close();
      }
    });

    it(`${entry.name}: a real project still returns its data`, () => {
      const w = setup();
      try {
        entry.real(entry.run(w, w.projectA));
      } finally {
        w.repository.close();
      }
    });

    it(`${entry.name}: omitting projectId is still consolidated, and an empty projectId is refused`, () => {
      const w = setup();
      try {
        expect(() => entry.run(w)).not.toThrow();
        expect(() => entry.run(w, "")).toThrow(/A project id cannot be empty/);
        expect(() => entry.run(w, "   ")).toThrow(RepositoryValidationError);
      } finally {
        w.repository.close();
      }
    });
  }

  it("a real project with no activity is a legitimately empty report", () => {
    const w = setup();
    try {
      const idle = w.repository.createProject({
        companyId: (w.repository.db.prepare("SELECT company_id AS c FROM projects WHERE id = ?").get(w.projectA) as { c: string }).c,
        customerId: (w.repository.db.prepare("SELECT customer_id AS c FROM projects WHERE id = ?").get(w.projectA) as { c: string }).c,
        name: "Idle Project",
      });
      expect(salesByCustomer(w.repository.db, { projectId: idle }).rows).toEqual([]);
      expect(w.repository.getProfitAndLoss({ projectId: idle }).totalIncomePaise).toBe(0);
      expect(transactionListByDate(w.repository.db, { projectId: idle })).toEqual([]);
    } finally {
      w.repository.close();
    }
  });
});

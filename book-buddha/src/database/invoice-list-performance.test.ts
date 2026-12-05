import { beforeAll, describe, expect, it } from "vitest";
import { AccountingRepository } from "./repository.js";
import { todayAt } from "./test-clock.js";

/** Fix round 1: the invoice list and its summary must not run per-invoice queries (5,000 rows). Today is 2025-10-31. */

const COUNT = 5_000;

let repository: AccountingRepository;
let businessId: string;

function build(): void {
  repository = new AccountingRepository(":memory:", todayAt("2025-10-31"));
  const companyId = repository.createCompany({ name: "Co", accountingBasis: "ACCRUAL" });
  businessId = repository.createBusiness({ companyId, name: "Books" });
  const customerId = repository.createCustomer({ companyId, name: "Host School" });
  const item = repository.createItem({ companyId, name: "Design", unit: "job", trackStock: false });
  for (let i = 1; i <= COUNT; i += 1) {
    const id = `inv-${i}`;
    const kind = i % 10;
    const cash = kind === 7;
    const dueDay = String(1 + (i % 28)).padStart(2, "0");
    repository.saveDraft({
      id, number: `INV-${String(i).padStart(5, "0")}/25-26`, businessId, customerId,
      paymentAccount: cash ? "CASH" : "RECEIVABLES", status: "DRAFT",
      taxType: i % 3 === 0 ? "IGST" : "NONE", taxRateBasisPoints: i % 3 === 0 ? 1_800 : 0, invoiceDate: "2025-10-01",
      ...(kind === 9 ? {} : { dueDate: `2025-10-${dueDay}` }),
      lines: [
        { itemId: item, description: "Line A", quantity: 1 + (i % 4), unitPricePaise: 100_000 + (i % 7) * 1_000 },
        { itemId: item, description: "Line B", quantity: 1, unitPricePaise: 25_050 },
      ],
    });
    if (kind === 0) continue; // draft
    repository.finalizeInvoice(id);
    if (kind === 3) repository.recordPayment(id, 40_000);
    if (kind === 4 || kind === 5) {
      const gross = (repository as unknown as { invoiceTotal(invoice: unknown): number }).invoiceTotal(repository.getInvoice(id));
      if (kind === 5) repository.recordPayment(id, gross);
      else repository.recordPayment(id, gross - 5_000, undefined, {}, { remainder: "DISCOUNT" });
    }
    if (kind === 6) repository.cancelInvoice(id);
    if (kind === 8 && i % 50 === 8) {
      repository.saveCreditNote({
        id: `cn-${i}`, invoiceId: id, number: `CN-${i}`, reason: "Return", status: "DRAFT",
        lines: [{ itemId: item, description: "Returned", quantity: 1, unitPricePaise: 20_000 }],
      });
      repository.finalizeCreditNote(`cn-${i}`);
    }
  }
}

describe("invoice list performance (5,000 invoices)", () => {
  beforeAll(() => { build(); }, 600_000);

  it("listInvoices and the summary run in a bounded time", () => {
    const t0 = performance.now();
    const rows = repository.listInvoices(businessId);
    const listMs = performance.now() - t0;
    const t1 = performance.now();
    const summary = repository.invoiceListSummary({ businessId });
    const summaryMs = performance.now() - t1;
    console.log(`PERF listInvoices(${rows.length}) = ${listMs.toFixed(0)} ms; invoiceListSummary = ${summaryMs.toFixed(0)} ms`);
    expect(rows).toHaveLength(COUNT);
    expect(summary.overdue.count + summary.notDueYet.count).toBeGreaterThan(0);
    expect(listMs).toBeLessThan(1_500);
    expect(summaryMs).toBeLessThan(1_500);
  }, 60_000);

  it("the batch list figures equal the single-invoice helpers' figures for every invoice", () => {
    const rows = repository.listInvoices(businessId);
    const internals = repository as unknown as {
      invoiceListAmounts(row: unknown, today: string): Record<string, unknown>;
      db: { prepare(sql: string): { get(id: string): unknown } };
    };
    let withCredit = 0;
    for (const row of rows) {
      const stored = internals.db.prepare("SELECT * FROM invoices WHERE id = ?").get(row.id);
      const expected = internals.invoiceListAmounts(stored, "2025-10-31");
      expect({
        totalPaise: row.totalPaise, creditedPaise: row.creditedPaise, paidPaise: row.paidPaise,
        balanceDuePaise: row.balanceDuePaise, listStatus: row.listStatus, daysOverdue: row.daysOverdue,
      }, row.id).toEqual(expected);
      if (row.creditedPaise > 0) withCredit += 1;
    }
    expect(withCredit).toBeGreaterThan(0);
    expect(new Set(rows.map((r) => r.listStatus)).size).toBeGreaterThanOrEqual(5);
  }, 120_000);
});

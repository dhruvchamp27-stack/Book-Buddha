import Fastify, { type FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Invoice } from "../accounting/types.js";
import { insertStatementLine } from "../banking/statement-lines.js";
import { AccountingRepository, RepositoryValidationError } from "../database/repository.js";
import { todayAt } from "../database/test-clock.js";
import { registerReviewQueueRoutes } from "./review-queue-routes.js";

const RS = (rupees: number): number => rupees * 100;

let repository: AccountingRepository;
let app: FastifyInstance;
let companyId: string;
let businessId: string;
let customerId: string;

interface Doc { kind: string; id: string; number: string; date: string; amountPaise: number; outstandingPaise: number }
interface Split { ok: boolean; reason?: string; partyName: string; owedPaise: number; message?: string; documents?: Doc[] }

beforeEach(async () => {
  repository = new AccountingRepository(":memory:", todayAt("2025-10-02"));
  companyId = repository.createCompany({ name: "Co", accountingBasis: "ACCRUAL" });
  businessId = repository.createBusiness({ companyId, name: "Biz" });
  customerId = repository.createCustomer({ companyId, name: "Raman Books" });
  const now = new Date().toISOString();
  repository.db.prepare(
    "INSERT INTO chart_accounts (code, company_id, name, type, role, parent_code, active, created_at, updated_at) VALUES ('HDFC', ?, 'HDFC', 'ASSET', 'BANK', NULL, 1, ?, ?)",
  ).run(companyId, now, now);
  app = Fastify();
  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof RepositoryValidationError) return reply.code(400).send({ error: error.message });
    return reply.code(500).send({ error: "Internal server error." });
  });
  registerReviewQueueRoutes(app, { repository });
  await app.ready();
});
afterEach(async () => {
  await app.close();
  repository.close();
});

function invoice(id: string, number: string, rupees: number, date: string, over: { biz?: string; customer?: string } = {}): void {
  const inv: Invoice = {
    id, number, businessId: over.biz ?? businessId, customerId: over.customer ?? customerId, invoiceDate: date, status: "DRAFT",
    paymentAccount: "RECEIVABLES", lines: [{ description: "Books", quantity: 1, unitPricePaise: RS(rupees) }],
  };
  repository.saveDraft(inv);
  repository.finalizeInvoice(id);
}
function bill(number: string, rupees: number, supplierId: string, date = "2025-10-01"): string {
  const b = repository.createPurchaseBill({ businessId, supplierId, number, billDate: date, paymentAccount: "PAYABLES", lines: [{ description: "Paper", quantity: 1, unitPricePaise: RS(rupees) }] });
  repository.finalizePurchaseBill(b.id);
  return b.id;
}
const seed = (amount: number, biz: string | null = businessId): string =>
  insertStatementLine(repository.db, {
    companyId, accountCode: "HDFC", txnDate: "2025-10-08", description: "UPI", reference: "UPI-1", amountPaise: amount, businessId: biz,
  }).id;
const split = async (lineId: string, kind: string, partyId: string) =>
  app.inject({ method: "GET", url: `/bank-feed/lines/${lineId}/party-split?kind=${kind}&partyId=${partyId}` });
const body = async (lineId: string, kind: string, partyId: string): Promise<Split> => (await split(lineId, kind, partyId)).json<Split>();

describe("party split route", () => {
  it("pays two invoices oldest first, both in full; documents sum exactly to the line", async () => {
    invoice("inv-new", "INV-002", 10_000, "2025-10-02");
    invoice("inv-old", "INV-001", 13_600, "2025-10-01");
    const res = await body(seed(RS(23_600)), "CUSTOMER", customerId);
    expect(res).toMatchObject({ ok: true, partyName: "Raman Books", owedPaise: RS(23_600) });
    expect(res.documents!.map((d) => [d.id, d.kind, d.amountPaise, d.outstandingPaise])).toEqual([
      ["inv-old", "INVOICE", RS(13_600), RS(13_600)], ["inv-new", "INVOICE", RS(10_000), RS(10_000)],
    ]);
    expect(res.documents![0]!.date).toBe("2025-10-01");
  });

  it("a smaller line takes the oldest in full and the remainder on the next (part payment)", async () => {
    invoice("inv-old", "INV-001", 13_600, "2025-10-01");
    invoice("inv-new", "INV-002", 10_000, "2025-10-02");
    const res = await body(seed(RS(20_000)), "CUSTOMER", customerId);
    expect(res.ok).toBe(true);
    expect(res.documents!.map((d) => d.amountPaise)).toEqual([RS(13_600), RS(6_400)]);
    expect(res.documents!.reduce((s, d) => s + d.amountPaise, 0)).toBe(RS(20_000));
    const small = await body(seed(RS(5_000)), "CUSTOMER", customerId);
    expect(small.documents).toHaveLength(1);
    expect(small.documents![0]!.amountPaise).toBe(RS(5_000));
  });

  it("same date: lower number first", async () => {
    invoice("inv-b", "INV-020", 100, "2025-10-02");
    invoice("inv-a", "INV-010", 100, "2025-10-02");
    const res = await body(seed(RS(150)), "CUSTOMER", customerId);
    expect(res.documents!.map((d) => d.number)).toEqual(["INV-010", "INV-020"]);
  });

  it("excludes another business's and another customer's invoices", async () => {
    const other = repository.createBusiness({ companyId, name: "Biz 2" });
    const otherCustomer = repository.createCustomer({ companyId, name: "Someone Else" });
    invoice("inv-mine", "INV-001", 1_000, "2025-10-02");
    invoice("inv-biz2", "INV-002", 5_000, "2025-10-01", { biz: other });
    invoice("inv-other", "INV-003", 7_000, "2025-10-01", { customer: otherCustomer });
    const res = await body(seed(RS(400)), "CUSTOMER", customerId);
    expect(res.owedPaise).toBe(RS(1_000));
    expect(res.documents!.map((d) => d.id)).toEqual(["inv-mine"]);
  });

  it("a line with no business uses the only business", async () => {
    invoice("inv-a", "INV-001", 1_000, "2025-10-02");
    const res = await body(seed(RS(400), null), "CUSTOMER", customerId);
    expect(res.ok).toBe(true);
    expect(res.documents![0]!.id).toBe("inv-a");
  });

  it("supplier: money out pays bills oldest first", async () => {
    const supplierId = repository.createSupplier({ companyId, name: "Paper Co" });
    const b2 = bill("PB-2", 3_000, supplierId, "2025-10-02");
    const b1 = bill("PB-1", 2_000, supplierId, "2025-10-01");
    const res = await body(seed(-RS(4_000)), "SUPPLIER", supplierId);
    expect(res).toMatchObject({ ok: true, partyName: "Paper Co", owedPaise: RS(5_000) });
    expect(res.documents!.map((d) => [d.id, d.kind, d.amountPaise])).toEqual([[b1, "BILL", RS(2_000)], [b2, "BILL", RS(2_000)]]);
  });

  it("refuses with OVER_PAYMENT, NOTHING_OWED, WRONG_DIRECTION, CHOOSE_BUSINESS and the figures", async () => {
    const supplierId = repository.createSupplier({ companyId, name: "Paper Co" });
    // NOTHING_OWED
    expect(await body(seed(RS(100)), "CUSTOMER", customerId)).toEqual({
      ok: false, reason: "NOTHING_OWED", partyName: "Raman Books", owedPaise: 0, message: "Raman Books owes nothing right now. Pick an account instead.",
    });
    expect(await body(seed(-RS(100)), "SUPPLIER", supplierId)).toMatchObject({
      reason: "NOTHING_OWED", owedPaise: 0, message: "Nothing is owed to Paper Co right now. Pick an account instead.",
    });
    // OVER_PAYMENT
    invoice("inv-a", "INV-001", 13_600, "2025-10-02");
    expect(await body(seed(RS(20_000)), "CUSTOMER", customerId)).toEqual({
      ok: false, reason: "OVER_PAYMENT", partyName: "Raman Books", owedPaise: RS(13_600),
      message: "More than Raman Books owes (₹13,600.00). Pick an account instead.",
    });
    bill("PB-1", 1_250, supplierId);
    expect(await body(seed(-RS(2_000)), "SUPPLIER", supplierId)).toMatchObject({
      reason: "OVER_PAYMENT", owedPaise: RS(1_250), message: "More than you owe Paper Co (₹1,250.00). Pick an account instead.",
    });
    // WRONG_DIRECTION
    expect(await body(seed(-RS(100)), "CUSTOMER", customerId)).toMatchObject({
      ok: false, reason: "WRONG_DIRECTION", message: "A customer pays money in; pick an account for money going out.",
    });
    expect(await body(seed(RS(100)), "SUPPLIER", supplierId)).toMatchObject({
      ok: false, reason: "WRONG_DIRECTION", message: "A supplier is paid with money going out; pick an account for money coming in.",
    });
    // CHOOSE_BUSINESS (two businesses, line has none)
    repository.createBusiness({ companyId, name: "Biz 2" });
    expect(await body(seed(RS(100), null), "CUSTOMER", customerId)).toMatchObject({
      ok: false, reason: "CHOOSE_BUSINESS", message: "Choose a business for this line first.",
    });
  });

  it("400 for bad kind, missing partyId, unknown line or party, another company's party, and a line not FOR_REVIEW", async () => {
    const id = seed(RS(100));
    expect((await split(id, "BOGUS", customerId)).statusCode).toBe(400);
    expect((await app.inject({ method: "GET", url: `/bank-feed/lines/${id}/party-split?kind=CUSTOMER` })).statusCode).toBe(400);
    expect((await app.inject({ method: "GET", url: `/bank-feed/lines/${id}/party-split` })).statusCode).toBe(400);
    expect((await split("nope", "CUSTOMER", customerId)).statusCode).toBe(400);
    expect((await split(id, "CUSTOMER", "no-such-customer")).statusCode).toBe(400);
    expect((await split(id, "SUPPLIER", customerId)).statusCode).toBe(400);
    const company2 = repository.createCompany({ name: "Co2", accountingBasis: "ACCRUAL" });
    const foreign = repository.createCustomer({ companyId: company2, name: "Foreign" });
    expect((await split(id, "CUSTOMER", foreign)).statusCode).toBe(400);
    const foreignSupplier = repository.createSupplier({ companyId: company2, name: "Foreign Supplier" });
    expect((await split(seed(-RS(5)), "SUPPLIER", foreignSupplier)).statusCode).toBe(400);
    const excluded = seed(RS(100));
    expect((await app.inject({ method: "POST", url: `/bank-feed/lines/${excluded}/exclude`, payload: {} })).statusCode).toBe(200);
    expect((await split(excluded, "CUSTOMER", customerId)).statusCode).toBe(400);
  });

  it("writes nothing", async () => {
    invoice("inv-a", "INV-001", 1_000, "2025-10-02");
    const id = seed(RS(400));
    const count = (t: string): number => (repository.db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get() as { n: number }).n;
    const before = [count("audit_events"), count("payments"), count("journal_entries")];
    await split(id, "CUSTOMER", customerId);
    expect([count("audit_events"), count("payments"), count("journal_entries")]).toEqual(before);
  });

  it("end to end: POSTing the proposed documents to /match succeeds and leaves the part payment outstanding", async () => {
    invoice("inv-old", "INV-001", 13_600, "2025-10-01");
    invoice("inv-new", "INV-002", 10_000, "2025-10-02");
    const id = seed(RS(20_000));
    const proposal = await body(id, "CUSTOMER", customerId);
    const documents = proposal.documents!.map((d) => ({ kind: d.kind, id: d.id, amountPaise: d.amountPaise }));
    const res = await app.inject({ method: "POST", url: `/bank-feed/lines/${id}/match`, payload: { documents, confirm: true, confirmBackdatedMonth: true } });
    expect(res.statusCode).toBe(200);
    expect(res.json<{ confirmed: boolean }>().confirmed).toBe(true);
    const left = repository.getReceivables({ businessId }).map((r) => [r.invoiceId, r.outstandingPaise]);
    expect(left).toEqual([["inv-new", RS(3_600)]]);
    // the line is no longer for review
    expect((await split(id, "CUSTOMER", customerId)).statusCode).toBe(400);
  });
});

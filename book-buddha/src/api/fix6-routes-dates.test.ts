import Fastify, { type FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Invoice } from "../accounting/types.js";
import { insertStatementLine } from "../banking/statement-lines.js";
import { AccountingRepository, RepositoryValidationError } from "../database/repository.js";
import { buildCollectionsReport } from "../database/reports-customers.js";
import { inventoryValuationDetail, stockAgeing } from "../database/reports-stock.js";
import { registerReviewQueueRoutes } from "./review-queue-routes.js";
import { buildApi } from "./server.js";
import { todayAt } from "../database/test-clock.js";

const RS = (rupees: number): number => rupees * 100;

describe("FIX-6 RC-3: bank-feed preview of a past-month line", () => {
  let repository: AccountingRepository;
  let app: FastifyInstance;
  let companyId: string;
  let businessId: string;

  beforeEach(async () => {
    repository = new AccountingRepository(":memory:", todayAt("2025-11-10"));
    companyId = repository.createCompany({ name: "Co", accountingBasis: "ACCRUAL" });
    businessId = repository.createBusiness({ companyId, name: "Biz" });
    const now = new Date().toISOString();
    repository.db.prepare(
      "INSERT INTO chart_accounts (code, company_id, name, type, role, parent_code, active, created_at, updated_at) VALUES ('HDFC', ?, 'HDFC', 'ASSET', 'BANK', NULL, 1, ?, ?)",
    ).run(companyId, now, now);
    repository.createAccount({ companyId, code: "OFFICE_EXPENSES", name: "Office Expenses", type: "EXPENSE" });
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

  const seed = (amount: number, date = "2025-10-20"): string =>
    insertStatementLine(repository.db, {
      companyId, accountCode: "HDFC", txnDate: date, description: "UPI-OFFICE", reference: "UPI-1", amountPaise: amount, businessId,
    }).id;
  const post = (url: string, payload: object) => app.inject({ method: "POST", url, payload });
  const count = (table: string): number => (repository.db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;
  type Preview = { confirmed: boolean; willPost: unknown[]; backdated?: boolean; message?: string };

  it("RC-3 add: preview 200 backdated:true, nothing posted; confirm without flag 400; with flag posts", async () => {
    const id = seed(-RS(1_180));
    const splits = [{ accountCode: "OFFICE_EXPENSES", amountPaise: RS(1_180) }];
    const journals = count("journal_entries");
    const preview = await post(`/bank-feed/lines/${id}/add`, { splits, confirm: false });
    expect(preview.statusCode).toBe(200);
    const body = preview.json<Preview>();
    expect(body).toMatchObject({ confirmed: false, backdated: true });
    expect(body.willPost.length).toBe(1);
    expect(body.message).toContain("confirm and post it again");
    expect(count("journal_entries")).toBe(journals);
    expect(count("vouchers")).toBe(0);
    expect((await post(`/bank-feed/lines/${id}/add`, { splits, confirm: true })).statusCode).toBe(400);
    expect((await post(`/bank-feed/lines/${id}/add`, { splits, confirm: true, confirmBackdatedMonth: true })).statusCode).toBe(200);
    expect(count("vouchers")).toBe(1);
  });

  it("RC-3 current-month line previews with no backdated flag", async () => {
    const id = seed(-RS(100), "2025-11-05");
    const res = await post(`/bank-feed/lines/${id}/add`, { splits: [{ accountCode: "OFFICE_EXPENSES", amountPaise: RS(100) }], confirm: false });
    expect(res.statusCode).toBe(200);
    expect(res.json<Preview>().backdated).toBeUndefined();
  });

  it("RC-3 uncategorise and transfer: preview 200 backdated, confirm without flag 400", async () => {
    const u = seed(RS(50));
    const up = await post(`/bank-feed/lines/${u}/uncategorise`, { confirm: false });
    expect(up.statusCode).toBe(200);
    expect(up.json<Preview>()).toMatchObject({ backdated: true });
    expect((await post(`/bank-feed/lines/${u}/uncategorise`, { confirm: true })).statusCode).toBe(400);
    const t = seed(-RS(500));
    const tp = await post(`/bank-feed/lines/${t}/transfer`, { otherAccountCode: "CASH", confirm: false });
    expect(tp.statusCode).toBe(200);
    expect(tp.json<Preview>()).toMatchObject({ backdated: true });
    expect((await post(`/bank-feed/lines/${t}/transfer`, { otherAccountCode: "CASH", confirm: true })).statusCode).toBe(400);
    expect((await post(`/bank-feed/lines/${t}/transfer`, { otherAccountCode: "CASH", confirm: true, confirmBackdatedMonth: true })).statusCode).toBe(200);
    expect(count("journal_entries")).toBe(1);
  });

  it("RC-3 match: preview of a past-month line 200 backdated, nothing paid; confirm without flag 400", async () => {
    const customerId = repository.createCustomer({ companyId, name: "Raman Books" });
    const invoice: Invoice = {
      id: "inv-a", number: "INV-001", businessId, customerId, invoiceDate: "2025-10-02", status: "DRAFT", paymentAccount: "RECEIVABLES",
      lines: [{ description: "Books", quantity: 1, unitPricePaise: RS(23_600) }],
    };
    repository.saveDraft(invoice);
    repository.finalizeInvoice("inv-a", { confirmBackdatedMonth: true });
    const id = seed(RS(23_600), "2025-10-08");
    const documents = [{ kind: "INVOICE", id: "inv-a", amountPaise: RS(23_600) }];
    const journals = count("journal_entries");
    const preview = await post(`/bank-feed/lines/${id}/match`, { documents, confirm: false });
    expect(preview.statusCode).toBe(200);
    expect(preview.json<Preview>()).toMatchObject({ confirmed: false, backdated: true });
    expect(count("payments")).toBe(0);
    expect(count("journal_entries")).toBe(journals);
    expect((await post(`/bank-feed/lines/${id}/match`, { documents, confirm: true })).statusCode).toBe(400);
    expect((await post(`/bank-feed/lines/${id}/match`, { documents, confirm: true, confirmBackdatedMonth: true })).statusCode).toBe(200);
    expect(count("payments")).toBe(1);
  });

  it("RC-3 a line in a locked financial year is refused even in preview", async () => {
    const yearId = repository.createFinancialYear({ businessId, startsOn: "2025-04-01", endsOn: "2026-03-31" });
    repository.setFinancialYearLocked(yearId, true);
    const id = seed(-RS(100));
    const res = await post(`/bank-feed/lines/${id}/add`, { splits: [{ accountCode: "OFFICE_EXPENSES", amountPaise: RS(100) }], confirm: false });
    expect(res.statusCode).toBe(400);
    expect(res.json<{ error: string }>().error).not.toContain("confirm and post it again");
    expect(count("journal_entries")).toBe(0);
  });
});

describe("FIX-6 RC-7: report modules default to the app's settable today", () => {
  it("RC-7 collections, stock ageing and inventory valuation detail use the set date, not the real clock", () => {
    const repository = new AccountingRepository(":memory:", todayAt("2025-01-15"));
    try {
      const companyId = repository.createCompany({ name: "Co", accountingBasis: "ACCRUAL" });
      const businessId = repository.createBusiness({ companyId, name: "Biz" });
      const customerId = repository.createCustomer({ companyId, name: "Raman Books" });
      const invoice: Invoice = {
        id: "inv-a", number: "INV-001", businessId, customerId, invoiceDate: "2025-01-01", dueDate: "2025-02-01", status: "DRAFT",
        paymentAccount: "RECEIVABLES", lines: [{ description: "Books", quantity: 1, unitPricePaise: RS(1_000) }],
      };
      repository.saveDraft(invoice);
      repository.finalizeInvoice("inv-a");
      // Called on the bare db, as the report modules are: the registered "today" must be honoured.
      const collections = buildCollectionsReport(repository.db, {});
      expect(collections.asAtDate).toBe("2025-01-15");
      expect(collections.rows).toHaveLength(0); // not due until 1 Feb on the set date; overdue on the real clock
      expect(stockAgeing(repository.db, {}).asAtDate).toBe("2025-01-15");
      expect(inventoryValuationDetail(repository.db, {}).asAtDate).toBe("2025-01-15");
    } finally {
      repository.close();
    }
  });
});

describe("FIX-6 RC-9: client `number` is refused, not silently dropped (S17-4)", () => {
  const NUMBER_MESSAGE = "The app numbers this document; leave the number out.";

  it("RC-9 transfers and vouchers: a body with `number` is 400 and posts nothing; without it they post", async () => {
    const repository = new AccountingRepository(":memory:", todayAt("2025-11-10"));
    const app = buildApi(repository, { __unsafeDisableAuthForTests: true });
    try {
      const companyId = repository.createCompany({ name: "Co", accountingBasis: "ACCRUAL" });
      const businessId = repository.createBusiness({ companyId, name: "Biz" });
      const now = new Date().toISOString();
      repository.db.prepare(
        "INSERT INTO chart_accounts (code, company_id, name, type, role, parent_code, active, created_at, updated_at) VALUES ('HDFC', ?, 'HDFC', 'ASSET', 'BANK', NULL, 1, ?, ?)",
      ).run(companyId, now, now);
      repository.createAccount({ companyId, code: "OFFICE_EXPENSES", name: "Office Expenses", type: "EXPENSE" });
      const journals = (): number => (repository.db.prepare("SELECT COUNT(*) AS n FROM journal_entries").get() as { n: number }).n;
      const transfer = { businessId, date: "2025-11-05", fromAccount: "HDFC", toAccount: "CASH", amountPaise: RS(500) };
      const voucher = { kind: "PAYMENT", businessId, date: "2025-11-05", moneyAccount: "HDFC", lines: [{ account: "OFFICE_EXPENSES", amountPaise: RS(100) }] };

      for (const [url, payload] of [["/internal-transfers", transfer], ["/vouchers", voucher]] as const) {
        const refused = await app.inject({ method: "POST", url, payload: { ...payload, number: "X-1" } });
        expect(refused.statusCode).toBe(400);
        expect(refused.json<{ error: string }>().error).toContain(NUMBER_MESSAGE);
      }
      expect(journals()).toBe(0);
      expect((await app.inject({ method: "POST", url: "/internal-transfers", payload: transfer })).statusCode).toBe(201);
      expect((await app.inject({ method: "POST", url: "/vouchers", payload: voucher })).statusCode).toBe(201);
      expect(journals()).toBe(2);
    } finally {
      await app.close();
      repository.close();
    }
  });

  it("RC-9 quotation convert: a body with `number` is 400 and converts nothing; an empty body converts", async () => {
    const repository = new AccountingRepository(":memory:", todayAt("2025-11-10"));
    const app = buildApi(repository, { __unsafeDisableAuthForTests: true });
    try {
      const companyId = repository.createCompany({ name: "Co", accountingBasis: "ACCRUAL" });
      const businessId = repository.createBusiness({ companyId, name: "Biz" });
      const customerId = repository.createCustomer({ companyId, name: "Raman Books" });
      const quotation: Invoice = {
        id: "q-1", number: "QUO-001", businessId, customerId, invoiceDate: "2025-11-05", status: "QUOTATION", paymentAccount: "RECEIVABLES",
        lines: [{ description: "Books", quantity: 1, unitPricePaise: RS(1_000) }],
      };
      repository.saveDraft(quotation);
      const refused = await app.inject({ method: "POST", url: "/quotations/q-1/convert", payload: { number: "INV-999" } });
      expect(refused.statusCode).toBe(400);
      expect(refused.json<{ error: string }>().error).toContain(NUMBER_MESSAGE);
      expect(repository.getInvoice("q-1").convertedInvoiceId ?? null).toBeNull();
      const ok = await app.inject({ method: "POST", url: "/quotations/q-1/convert" });
      expect(ok.statusCode).toBe(200);
      expect(repository.getInvoice("q-1").convertedInvoiceId).toBeTruthy();
    } finally {
      await app.close();
      repository.close();
    }
  });
});

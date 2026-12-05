import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApi } from "../api/server.js";
import { AccountingRepository } from "./repository.js";
import { moveToday, todayAt } from "./test-clock.js";

/** S25-1: plain refusals (D1), the number follows the financial year on re-dating (D2), conversion dates (D3). */
let repository: AccountingRepository;
let app: FastifyInstance;
beforeEach(async () => {
  repository = new AccountingRepository(":memory:", todayAt("2025-04-01"));
  app = buildApi(repository, { __unsafeDisableAuthForTests: true });
  await app.ready();
});
afterEach(async () => {
  await app.close();
  repository.close();
});

interface R { status: number; body: any }
type Method = "GET" | "POST" | "PUT";
async function req(method: Method, url: string, payload?: object): Promise<R> {
  const res = await app.inject({ method, url, ...(payload === undefined ? {} : { payload }) });
  let body: any;
  try { body = res.json(); } catch { body = res.body; }
  return { status: res.statusCode, body };
}
async function must(method: Method, url: string, payload?: object): Promise<any> {
  const r = await req(method, url, payload);
  if (r.status >= 300) throw new Error(`SETUP: ${method} ${url} -> ${r.status} ${JSON.stringify(r.body)}`);
  return r.body;
}

interface W { businessId: string; customerId: string }
async function world(): Promise<W> {
  const companyId = (await must("POST", "/companies", { name: "Co", accountingBasis: "ACCRUAL" })).id;
  const businessId = (await must("POST", "/businesses", { companyId, name: "Books" })).id;
  const customerId = (await must("POST", "/customers", { companyId, name: "Asha School" })).id;
  return { businessId, customerId };
}
const doc = (w: W, id: string, invoiceDate: string, status = "DRAFT", extra: object = {}): any => ({
  id, businessId: w.businessId, customerId: w.customerId, paymentAccount: "RECEIVABLES", invoiceDate, status,
  lines: [{ description: "Service", quantity: 1, unitPricePaise: 10000 }], ...extra,
});
const numberOf = async (id: string): Promise<string> => (await must("GET", `/invoices/${id}`)).number as string;
const MESSAGE = "Only draft invoices and quotations can be edited.";

describe("D1 - plain messages instead of Internal server error", () => {
  it("editing a finalized invoice is refused with 400 and the plain message", async () => {
    const w = await world();
    await must("POST", "/invoices", doc(w, "a", "2025-04-10"));
    await must("POST", "/invoices/a/finalize", {});
    const r = await req("PUT", "/invoices/a", doc(w, "a", "2025-04-10"));
    expect(r.status).toBe(400);
    expect(r.body.error).toBe(MESSAGE);
  });

  it("editing a cancelled invoice is refused with 400 and the plain message", async () => {
    const w = await world();
    await must("POST", "/invoices", doc(w, "a", "2025-04-10"));
    await must("POST", "/invoices/a/finalize", {});
    await must("POST", "/invoices/a/cancel", { reason: "Mistake", confirmBackdatedMonth: true });
    const r = await req("PUT", "/invoices/a", doc(w, "a", "2025-04-10"));
    expect(r.status).toBe(400);
    expect(r.body.error).toBe(MESSAGE);
  });

  it("finalizing an already finalized invoice, and a quotation, is a 400 with a plain message", async () => {
    const w = await world();
    await must("POST", "/invoices", doc(w, "a", "2025-04-10"));
    await must("POST", "/invoices/a/finalize", {});
    const again = await req("POST", "/invoices/a/finalize", {});
    expect(again.status).toBe(400);
    expect(again.body.error).toBe("Only draft invoices can be finalized.");
    await must("POST", "/quotations", doc(w, "q", "2025-04-10", "QUOTATION"));
    const quote = await req("POST", "/invoices/q/finalize", {});
    expect(quote.status).toBe(400);
    expect(quote.body.error).toBe("Only draft invoices can be finalized.");
  });
});

describe("D2 - a draft re-dated into another financial year gets that year number", () => {
  it("INV-001/25-26 dated 2026-03-20 moved to 2026-04-05 becomes INV-001/26-27; a second edit keeps it; the old year restarts at 001", async () => {
    const w = await world();
    await must("POST", "/invoices", doc(w, "a", "2026-03-20"));
    expect(await numberOf("a")).toBe("INV-001/25-26");
    await must("PUT", "/invoices/a", doc(w, "a", "2026-04-05"));
    expect(await numberOf("a")).toBe("INV-001/26-27");
    await must("PUT", "/invoices/a", doc(w, "a", "2026-05-09"));
    expect(await numberOf("a")).toBe("INV-001/26-27");
    await must("POST", "/invoices", doc(w, "b", "2026-03-21"));
    expect(await numberOf("b")).toBe("INV-001/25-26");
  });

  it("a gap is left in the old year: 002 moved away, the next 25-26 invoice is highest + 1 (004)", async () => {
    const w = await world();
    await must("POST", "/invoices", doc(w, "a", "2026-03-20"));
    await must("POST", "/invoices", doc(w, "b", "2026-03-21"));
    await must("POST", "/invoices", doc(w, "c", "2026-03-22"));
    await must("PUT", "/invoices/b", doc(w, "b", "2026-04-05"));
    expect(await numberOf("b")).toBe("INV-001/26-27");
    await must("POST", "/invoices", doc(w, "d", "2026-03-23"));
    expect(await numberOf("d")).toBe("INV-004/25-26");
  });

  it("the audit trail records the old and the new number", async () => {
    const w = await world();
    await must("POST", "/invoices", doc(w, "a", "2026-03-20"));
    await must("PUT", "/invoices/a", doc(w, "a", "2026-04-05"));
    const rows = repository.db
      .prepare("SELECT * FROM audit_events WHERE action = 'invoice.draft_updated'")
      .all() as Array<Record<string, unknown>>;
    expect(rows.length).toBe(1);
    expect(JSON.stringify(rows[0])).toContain("INV-001/25-26");
    expect(JSON.stringify(rows[0])).toContain("INV-001/26-27");
  });

  it("an edit inside the same financial year keeps the number", async () => {
    const w = await world();
    await must("POST", "/invoices", doc(w, "a", "2025-04-10"));
    await must("PUT", "/invoices/a", doc(w, "a", "2026-03-31"));
    expect(await numberOf("a")).toBe("INV-001/25-26");
  });

  it("a quotation QUO-001/25-26 re-dated into 26-27 becomes QUO-001/26-27", async () => {
    const w = await world();
    await must("POST", "/quotations", doc(w, "q", "2026-03-20", "QUOTATION"));
    expect(await numberOf("q")).toBe("QUO-001/25-26");
    await must("PUT", "/invoices/q", doc(w, "q", "2026-04-05", "QUOTATION"));
    expect(await numberOf("q")).toBe("QUO-001/26-27");
  });

  it("an imported draft with a number not in the app format keeps it when re-dated across years", async () => {
    const w = await world();
    await must("POST", "/invoices", doc(w, "a", "2026-03-20"));
    repository.db.prepare("UPDATE invoices SET number = 'OLD-7' WHERE id = 'a'").run();
    await must("PUT", "/invoices/a", doc(w, "a", "2026-04-05"));
    expect(await numberOf("a")).toBe("OLD-7");
  });
});

describe("D3 - converting a quotation dates the invoice the day of conversion", () => {
  it("dated 2026-04-02, due date keeps its 15 days, numbered from 26-27, draft and linked", async () => {
    const w = await world();
    await must("POST", "/quotations", doc(w, "q", "2026-03-10", "QUOTATION", { dueDate: "2026-03-25" }));
    moveToday(repository, "2026-04-02");
    const converted = await must("POST", "/quotations/q/convert", {});
    expect(converted.invoiceDate).toBe("2026-04-02");
    expect(converted.dueDate).toBe("2026-04-17");
    expect(converted.number).toBe("INV-001/26-27");
    expect(converted.status).toBe("DRAFT");
    expect(converted.sourceQuotationId).toBe("q");
    expect((await must("GET", "/invoices/q")).convertedInvoiceIds).toEqual([converted.id]);
  });

  it("a quotation with no due date gives an invoice with none", async () => {
    const w = await world();
    await must("POST", "/quotations", doc(w, "q", "2026-03-10", "QUOTATION"));
    moveToday(repository, "2026-04-02");
    const converted = await must("POST", "/quotations/q/convert", {});
    expect(converted.invoiceDate).toBe("2026-04-02");
    expect(converted.dueDate ?? null).toBeNull();
  });
});

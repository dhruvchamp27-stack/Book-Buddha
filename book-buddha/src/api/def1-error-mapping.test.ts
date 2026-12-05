import Fastify from "fastify";
import { describe, expect, it } from "vitest";
import { AccountingError } from "../accounting/engine.js";
import { AccountingRepository, AuthenticationError } from "../database/repository.js";
import { RepositoryNotFoundError, RepositoryValidationError } from "../database/errors.js";
import { mapError, RequestValidationError } from "./error-envelope.js";
import { buildApi } from "./server.js";
import { todayAt } from "../database/test-clock.js";

/**
 * DEF-1 / DEF-2: one shared mapError decides every status and body, for buildApi's handler AND any
 * test app that installs its own. Probed 4 Dec 2026: the two REAL inputs that answered 500 before
 * this fix were (1) finalizing a draft invoice whose lines total Rs 0, and (2) cancelling an
 * invoice that is already cancelled. Both are the engine's AccountingError, thrown outside guard().
 */
function world() {
  const repository = new AccountingRepository(":memory:", todayAt("2026-05-20"));
  const companyId = repository.createCompany({ name: "Co", accountingBasis: "ACCRUAL" });
  const businessId = repository.createBusiness({ companyId, name: "Books" });
  const customerId = repository.createCustomer({ companyId, name: "Sunrise" });
  const itemId = repository.createItem({ companyId, name: "Pen", unit: "each", trackStock: false });
  const app = buildApi(repository, { __unsafeDisableAuthForTests: true });
  const draftBody = (unitPricePaise: number) => ({
    businessId, customerId, invoiceDate: "2026-05-10", paymentAccount: "RECEIVABLES", taxType: "NONE", taxRateBasisPoints: 0,
    lines: [{ itemId, description: "Pen", quantity: 1, unitPricePaise }],
  });
  return { repository, app, companyId, businessId, customerId, itemId, draftBody };
}
const CONFIRM = { confirmBackdatedMonth: true };

describe("DEF-1 mapError rules, one table", () => {
  const issue = { code: "custom", path: ["lines", 0, "quantity"], message: "Too small" } as never;
  const fastifyError = (statusCode: number, message: string, code?: string) =>
    Object.assign(new Error(message), { statusCode, ...(code === undefined ? {} : { code }) });

  it("maps each error type to its status and code", () => {
    expect(mapError(new RequestValidationError([issue]))).toEqual({
      status: 400,
      body: { error: "Request validation failed.", code: "VALIDATION", issues: [{ path: ["lines", 0, "quantity"], message: "Too small" }] },
    });
    expect(mapError(new AuthenticationError("Sign in required.", 401))).toEqual({ status: 401, body: { error: "Sign in required.", code: "AUTH" } });
    expect(mapError(new AuthenticationError("Locked.", 423)).status).toBe(423);
    expect(mapError(new AccountingError("Only finalized invoices can be cancelled."))).toEqual({
      status: 400, body: { error: "Only finalized invoices can be cancelled.", code: "VALIDATION" },
    });
    expect(mapError(new RepositoryValidationError("Nope."))).toEqual({ status: 400, body: { error: "Nope.", code: "VALIDATION" } });
    expect(mapError(fastifyError(415, "Unsupported Media Type: application/xml", "FST_ERR_CTP_INVALID_MEDIA_TYPE"))).toEqual({
      status: 415, body: { error: "This kind of request body is not supported. Send JSON.", code: "BAD_REQUEST" },
    });
    expect(mapError(fastifyError(400, "Body is not valid JSON", "FST_ERR_CTP_INVALID_JSON_BODY"))).toEqual({
      status: 400, body: { error: "The request body is not valid JSON.", code: "BAD_REQUEST" },
    });
    expect(mapError(fastifyError(413, "Request body is too large"))).toEqual({ status: 413, body: { error: "Request body is too large", code: "BAD_REQUEST" } });
    expect(mapError(new Error("boom"))).toEqual({ status: 500, body: { error: "Internal server error.", code: "INTERNAL" } });
    expect(mapError("not even an error")).toEqual({ status: 500, body: { error: "Internal server error.", code: "INTERNAL" } });
    // A 5xx statusCode on a foreign error is NOT passed through.
    expect(mapError(fastifyError(503, "secret internals")).body.error).toBe("Internal server error.");
  });

  it("a not-found is 404 only when the missing id is the record named in the URL path; an id in the body stays 400", () => {
    const missing = new RepositoryNotFoundError("Invoice abc was not found.", "abc");
    expect(mapError(missing, { params: { invoiceId: "abc" } })).toEqual({ status: 404, body: { error: "Invoice abc was not found.", code: "NOT_FOUND" } });
    expect(mapError(missing, { params: { invoiceId: "other" } }).status).toBe(400);
    expect(mapError(missing, { params: {} }).status).toBe(400);
    expect(mapError(missing).status).toBe(400);
    expect(mapError(missing, { params: { invoiceId: "other" } }).body.code).toBe("NOT_FOUND");
    expect(missing).toBeInstanceOf(RepositoryValidationError);
  });
});

describe("DEF-1 over HTTP", () => {
  it("GET /invoices/<unknown> and GET /credit-notes/<unknown> are 404 with the plain message", async () => {
    const w = world();
    try {
      const inv = await w.app.inject({ method: "GET", url: "/invoices/does-not-exist" });
      expect(inv.statusCode).toBe(404);
      expect(inv.json()).toMatchObject({ error: "Invoice does-not-exist was not found.", code: "NOT_FOUND" });
      const note = await w.app.inject({ method: "GET", url: "/credit-notes/does-not-exist" });
      expect(note.statusCode).toBe(404);
      expect(note.json<{ error: string }>().error).toBe("Credit note does-not-exist was not found.");
    } finally {
      await w.app.close();
      w.repository.close();
    }
  });

  it("an unknown invoice id inside a request BODY stays 400, not 404", async () => {
    const w = world();
    try {
      const res = await w.app.inject({
        method: "POST", url: "/credit-notes",
        payload: { invoiceId: "does-not-exist", reason: "Returned", lines: [{ description: "Pen", quantity: 1, unitPricePaise: 1000 }] },
      });
      expect(res.statusCode).toBe(400);
      expect(res.json<{ error: string }>().error).toMatch(/not found/);
    } finally {
      await w.app.close();
      w.repository.close();
    }
  });

  it("REAL 500 #1: finalizing an invoice that totals Rs 0 is now a 400 with the engine's words", async () => {
    const w = world();
    try {
      const draft = await w.app.inject({ method: "POST", url: "/invoices", payload: w.draftBody(0) });
      expect(draft.statusCode).toBe(201);
      const res = await w.app.inject({ method: "POST", url: `/invoices/${draft.json<{ id: string }>().id}/finalize`, payload: CONFIRM });
      expect(res.statusCode).toBe(400);
      expect(res.json<{ error: string; code: string }>().code).toBe("VALIDATION");
      expect(res.json<{ error: string }>().error).not.toBe("Internal server error.");
    } finally {
      await w.app.close();
      w.repository.close();
    }
  });

  it("REAL 500 #2: cancelling an invoice a second time is now a 400", async () => {
    const w = world();
    try {
      const draft = await w.app.inject({ method: "POST", url: "/invoices", payload: w.draftBody(5000) });
      const id = draft.json<{ id: string }>().id;
      expect((await w.app.inject({ method: "POST", url: `/invoices/${id}/finalize`, payload: CONFIRM })).statusCode).toBe(200);
      expect((await w.app.inject({ method: "POST", url: `/invoices/${id}/cancel`, payload: {} })).statusCode).toBe(200);
      const again = await w.app.inject({ method: "POST", url: `/invoices/${id}/cancel`, payload: {} });
      expect(again.statusCode).toBe(400);
      expect(again.json<{ error: string }>().error).toBe("Only finalized invoices can be cancelled.");
    } finally {
      await w.app.close();
      w.repository.close();
    }
  });

  it("invalid line quantity and tax rate stay 400 (pins today's behaviour)", async () => {
    const w = world();
    try {
      for (const quantity of [0, -3, 1.5]) {
        const body = w.draftBody(1000);
        body.lines[0] = { ...body.lines[0]!, quantity };
        expect((await w.app.inject({ method: "POST", url: "/invoices", payload: body })).statusCode, `qty ${quantity}`).toBe(400);
      }
      for (const taxRateBasisPoints of [-1, 99999]) {
        const body = w.draftBody(1000);
        body.lines[0] = { ...body.lines[0]!, taxRateBasisPoints } as never;
        expect((await w.app.inject({ method: "POST", url: "/invoices", payload: body })).statusCode, `rate ${taxRateBasisPoints}`).toBe(400);
      }
    } finally {
      await w.app.close();
      w.repository.close();
    }
  });

  it("malformed JSON is 400 and an unsupported media type is 415, never 500", async () => {
    const w = world();
    try {
      const bad = await w.app.inject({ method: "POST", url: "/invoices", payload: "{bad", headers: { "content-type": "application/json" } });
      expect(bad.statusCode).toBe(400);
      expect(bad.json<{ code: string }>().code).toBe("BAD_REQUEST");
      const xml = await w.app.inject({ method: "POST", url: "/invoices", payload: "<a/>", headers: { "content-type": "application/xml" } });
      expect(xml.statusCode).toBe(415);
      expect(xml.json<{ code: string }>().code).toBe("BAD_REQUEST");
    } finally {
      await w.app.close();
      w.repository.close();
    }
  });

  it("a genuine bug is still 500 with the generic message and no stack in the body", async () => {
    const repository = new AccountingRepository(":memory:", todayAt("2026-05-20"));
    const app = buildApi(repository, { __unsafeDisableAuthForTests: true });
    try {
      repository.getInvoice = () => { throw new Error("boom: secret internals at C:\\data\\books.db"); };
      const res = await app.inject({ method: "GET", url: "/invoices/anything" });
      expect(res.statusCode).toBe(500);
      expect(res.json()).toEqual({ error: "Internal server error.", code: "INTERNAL" });
      expect(res.body).not.toMatch(/boom|stack|books\.db|\bat /);
    } finally {
      await app.close();
      repository.close();
    }
  });

  it("a bare Fastify app that installs mapError answers exactly like buildApi", async () => {
    const app = Fastify();
    app.setErrorHandler((error, request, reply) => {
      const { status, body } = mapError(error, { params: request.params });
      return reply.code(status).send(body);
    });
    app.get("/boom", async () => { throw new Error("boom"); });
    app.get<{ Params: { id: string } }>("/things/:id", async (request) => { throw new RepositoryNotFoundError(`Thing ${request.params.id} was not found.`, request.params.id); });
    await app.ready();
    try {
      expect((await app.inject({ method: "GET", url: "/boom" })).json()).toEqual({ error: "Internal server error.", code: "INTERNAL" });
      expect((await app.inject({ method: "GET", url: "/things/7" })).statusCode).toBe(404);
    } finally {
      await app.close();
    }
  });
});

// ---------------------------------------------------------------------------------------------
// DEF-2: the envelope { error, code, issues?, details? } and the plain-English wording fixes (F6).
// ---------------------------------------------------------------------------------------------
describe("DEF-2 the error envelope", () => {
  it("every status class answers an error string and a code", async () => {
    const repository = new AccountingRepository(":memory:", todayAt("2026-05-20"));
    const open = buildApi(repository, { __unsafeDisableAuthForTests: true });
    const locked = buildApi(repository);
    try {
      const zod = await open.inject({ method: "POST", url: "/invoices", payload: {} });
      expect(zod.statusCode).toBe(400);
      const zodBody = zod.json<{ error: string; code: string; issues: Array<{ path: unknown[]; message: string }> }>();
      expect(typeof zodBody.error).toBe("string");
      expect(zodBody.code).toBe("VALIDATION");
      expect(Array.isArray(zodBody.issues[0]?.path)).toBe(true);
      expect(typeof zodBody.issues[0]?.message).toBe("string");

      const plain = await open.inject({ method: "GET", url: "/financial-years" });
      expect(plain.statusCode).toBe(400);
      expect(plain.json()).toMatchObject({ code: "VALIDATION" });
      expect(plain.json()).not.toHaveProperty("issues");

      const notFound = await open.inject({ method: "GET", url: "/invoices/zzz" });
      expect(notFound.json()).toMatchObject({ code: "NOT_FOUND" });

      const auth = await locked.inject({ method: "GET", url: "/invoices/zzz" });
      expect([401, 409]).toContain(auth.statusCode);
      expect(auth.json()).toMatchObject({ code: "AUTH" });
      expect(typeof auth.json<{ error: string }>().error).toBe("string");
    } finally {
      await open.close();
      await locked.close();
      repository.close();
    }
  });

  it("a back-dated payment refusal is CONFIRMATION_REQUIRED with details.needs == [BACKDATED_MONTH], status 400", async () => {
    const w = world();
    try {
      const draft = await w.app.inject({ method: "POST", url: "/invoices", payload: { ...w.draftBody(500_000), invoiceDate: "2026-03-05" } });
      const id = draft.json<{ id: string }>().id;
      expect((await w.app.inject({ method: "POST", url: `/invoices/${id}/finalize`, payload: CONFIRM })).statusCode).toBe(200);
      const refused = await w.app.inject({ method: "POST", url: `/invoices/${id}/payments`, payload: { amountPaise: 100_000, paidOn: "2026-03-10" } });
      expect(refused.statusCode).toBe(400);
      const body = refused.json<{ error: string; code: string; details: { needs: string[] } }>();
      expect(body.code).toBe("CONFIRMATION_REQUIRED");
      expect(body.details.needs).toEqual(["BACKDATED_MONTH"]);
      expect(body.error).toContain("10 March 2026");
      expect(body.error).not.toMatch(/\d{4}-\d{2}-\d{2}/);

      // F6: the over-payment refusal quotes rupees, never paise.
      const over = await w.app.inject({ method: "POST", url: `/invoices/${id}/payments`, payload: { amountPaise: 9_000_000, paidOn: "2026-03-10", confirmBackdatedMonth: true } });
      expect(over.statusCode).toBe(400);
      expect(over.json<{ error: string }>().error).toBe("Payment cannot exceed the invoice outstanding balance of Rs 5,000.");
    } finally {
      await w.app.close();
      w.repository.close();
    }
  });

  it("a before-opening refusal is [BEFORE_OPENING] with the openingDate, and dates read as 15 March 2025", async () => {
    const repository = new AccountingRepository(":memory:", todayAt("2025-03-01"));
    const app = buildApi(repository, { __unsafeDisableAuthForTests: true });
    try {
      const companyId = repository.createCompany({ name: "Co", accountingBasis: "ACCRUAL" });
      const businessId = repository.createBusiness({ companyId, name: "Books" });
      const customerId = repository.createCustomer({ companyId, name: "Host School" });
      const itemId = repository.createItem({ companyId, name: "Novel", unit: "each", trackStock: false });
      repository.saveOpeningCustomerBalance({ id: "OCB-1", businessId, customerId, asAt: "2025-03-31", amountPaise: 100_000, incomePaise: 0, confirmOpeningOverlap: true });
      const draft = await app.inject({
        method: "POST", url: "/invoices",
        payload: { businessId, customerId, invoiceDate: "2025-03-15", paymentAccount: "RECEIVABLES", taxType: "NONE", taxRateBasisPoints: 0, lines: [{ itemId, description: "Novel", quantity: 1, unitPricePaise: 100_000 }] },
      });
      const refused = await app.inject({ method: "POST", url: `/invoices/${draft.json<{ id: string }>().id}/finalize`, payload: {} });
      expect(refused.statusCode).toBe(400);
      const body = refused.json<{ error: string; code: string; details: { needs: string[]; openingDate: string } }>();
      expect(body.code).toBe("CONFIRMATION_REQUIRED");
      expect(body.details).toEqual({ needs: ["BEFORE_OPENING"], openingDate: "2025-03-31" });
      expect(body.error).toContain("15 March 2025");
      expect(body.error).toContain("31 March 2025");
    } finally {
      await app.close();
      repository.close();
    }
  });

  it("F6: an empty import file says so in plain words, not 'Too small'", async () => {
    const w = world();
    try {
      const empty = await w.app.inject({ method: "POST", url: "/imports/inspect", payload: { kind: "customers", fileName: "c.csv", contentBase64: "" } });
      expect(empty.statusCode).toBe(400);
      expect(empty.json<{ error: string }>().error).toBe("The file is empty.");
      expect(JSON.stringify(empty.json())).not.toMatch(/Too small/);
      const blank = await w.app.inject({ method: "POST", url: "/imports/inspect", payload: { kind: "customers", fileName: "c.csv", contentBase64: "  \n " } });
      expect(blank.statusCode).toBe(400);
      expect(blank.json<{ error: string }>().error).toBe("The file is empty.");
      const bank = await w.app.inject({ method: "POST", url: "/bank-statements/inspect", payload: { fileName: "s.csv", contentBase64: "" } });
      expect(bank.json<{ error: string }>().error).toBe("The file is empty.");
    } finally {
      await w.app.close();
      w.repository.close();
    }
  });

  it("F6: a refusal names the item, not its internal id", async () => {
    const w = world();
    try {
      const stocked = w.repository.createItem({ companyId: w.companyId, name: "Atlas", unit: "each", trackStock: true });
      const body = w.draftBody(1000);
      body.lines[0] = { ...body.lines[0]!, itemId: stocked, description: "Atlas" };
      const draft = await w.app.inject({ method: "POST", url: "/invoices", payload: body });
      const refused = await w.app.inject({ method: "POST", url: `/invoices/${draft.json<{ id: string }>().id}/finalize`, payload: CONFIRM });
      expect(refused.statusCode).toBe(400);
      expect(refused.json<{ error: string }>().error).toBe('Insufficient stock for "Atlas".');
    } finally {
      await w.app.close();
      w.repository.close();
    }
  });

  it("RepositoryValidationError keeps its old two-argument-free shape and carries code and details on request", () => {
    const plain = new RepositoryValidationError("x");
    expect(plain.code).toBeUndefined();
    expect(plain.details).toBeUndefined();
    const rich = new RepositoryValidationError("x", { code: "CONFIRMATION_REQUIRED", details: { needs: ["A"] } });
    expect(mapError(rich)).toEqual({ status: 400, body: { error: "x", code: "CONFIRMATION_REQUIRED", details: { needs: ["A"] } } });
    expect(mapError(new RepositoryValidationError("x", { code: "SOMETHING_ELSE" })).body.code).toBe("VALIDATION");
  });
});

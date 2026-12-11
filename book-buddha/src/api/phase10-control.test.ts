import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApi } from "./server.js";
import { AccountingRepository } from "../database/repository.js";
import { appendAuditEvent } from "../database/audit-log.js";
import { todayAt } from "../database/test-clock.js";

/** Slice 10.0b: the audit timeline (P10-Q1), the books check (P10-Q2) and business edit (P10-Q3). */
describe("Phase 10 control backend", () => {
  let dir: string;
  let repo: AccountingRepository;
  let app: ReturnType<typeof buildApi>;

  beforeEach(async () => {
    dir = mkdtempSync(path.join(tmpdir(), "bb-p10-"));
    repo = new AccountingRepository(path.join(dir, "books.db"), todayAt("2026-10-15"));
    app = buildApi(repo, { __unsafeDisableAuthForTests: true });
    await app.ready();
  });
  afterEach(async () => {
    await app.close();
    repo.close();
    rmSync(dir, { recursive: true, force: true });
  });

  const call = async (method: "GET" | "POST" | "PATCH", url: string, payload?: object) => {
    const r = await app.inject({ method, url, ...(payload === undefined ? {} : { payload }) });
    return { status: r.statusCode, body: r.json() as any };
  };
  const world = async () => {
    const companyId = (await call("POST", "/companies", { name: "Co" })).body.id;
    const businessId = (await call("POST", "/businesses", { companyId, name: "Books" })).body.id;
    const customerId = (await call("POST", "/customers", { companyId, name: "Cust" })).body.id;
    const supplierId = (await call("POST", "/suppliers", { companyId, name: "Supp" })).body.id;
    return { companyId, businessId, customerId, supplierId };
  };
  const postInvoice = async (w: { businessId: string; customerId: string }, price = 30000) => {
    const invoiceId = (await call("POST", "/invoices", {
      businessId: w.businessId, customerId: w.customerId, paymentAccount: "RECEIVABLES",
      lines: [{ description: "Book", quantity: 1, unitPricePaise: price }],
    })).body.id as string;
    await call("POST", `/invoices/${invoiceId}/finalize`);
    return invoiceId;
  };
  const dropAuditTriggers = () => {
    const triggers = repo.db.prepare("SELECT name FROM sqlite_master WHERE type='trigger' AND tbl_name='audit_events'").all() as Array<{ name: string }>;
    for (const t of triggers) repo.db.exec(`DROP TRIGGER "${t.name}"`);
  };

  describe("audit timeline", () => {
    it("keeps the legacy entityId call flat and oldest first", async () => {
      const w = await world();
      const invoiceId = await postInvoice(w);
      const legacy = await call("GET", `/audit-events?entityId=${invoiceId}`);
      expect(Array.isArray(legacy.body)).toBe(true);
      expect(legacy.body.length).toBeGreaterThan(0);
      for (const row of legacy.body) expect(Object.keys(row)).toEqual(expect.arrayContaining(["action", "entityId", "occurredAt"]));
      expect(legacy.body.every((row: any) => row.entityId === invoiceId)).toBe(true);
      expect((await call("GET", "/audit-events")).body).toEqual(repo.listAuditEvents());
    });

    it("filters by action, entity, company and date, and widens the row shape", async () => {
      const w = await world();
      const invoiceId = await postInvoice(w);
      await call("PATCH", `/businesses/${w.businessId}`, { name: "Books Ltd" });
      const all = (await call("GET", "/audit-events?limit=200")).body;
      expect(all.events.length).toBeGreaterThan(2);
      expect(all.events.map((e: any) => e.id)).toEqual([...all.events.map((e: any) => e.id)].sort((a, b) => b - a));
      expect(all.nextBefore).toBeNull();

      const byAction = (await call("GET", "/audit-events?action=business.updated")).body;
      expect(byAction.events).toHaveLength(1);
      expect(byAction.events[0]).toMatchObject({
        action: "business.updated", entityType: "business", entityId: w.businessId,
        before: { name: "Books", address: null }, after: { name: "Books Ltd", address: null },
        summary: "Business Books Ltd updated",
      });
      expect(Object.keys(byAction.events[0])).toEqual(expect.arrayContaining(["id", "occurredAt", "actorId", "reason", "before", "after", "summary"]));

      expect((await call("GET", `/audit-events?entityId=${invoiceId}&order=desc`)).body.events.every((e: any) => e.entityId === invoiceId)).toBe(true);
      expect((await call("GET", `/audit-events?entityType=business&companyId=${w.companyId}`)).body.events.every((e: any) => e.entityType === "business")).toBe(true);
      expect((await call("GET", "/audit-events?companyId=nope")).body.events).toEqual([]);
      // Events written with no company stamp (customer, invoice) still belong to the one company.
      const companyAll = (await call("GET", `/audit-events?companyId=${w.companyId}&limit=200`)).body.events;
      expect(companyAll.map((e: any) => e.id)).toEqual(all.events.map((e: any) => e.id));
      const customers = (await call("GET", `/audit-events?entityType=customer&companyId=${w.companyId}`)).body.events;
      expect(customers.map((e: any) => e.entityId)).toContain(w.customerId);
      expect((await call("GET", `/audit-events?entityId=${invoiceId}&companyId=${w.companyId}`)).body.events.length).toBeGreaterThan(0);

      const today = new Date().toISOString().slice(0, 10);
      const tomorrow = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
      expect((await call("GET", `/audit-events?fromDate=${tomorrow}`)).body.events).toEqual([]);
      expect((await call("GET", "/audit-events?toDate=2000-01-01")).body.events).toEqual([]);
      expect((await call("GET", `/audit-events?fromDate=2000-01-01&toDate=${tomorrow}`)).body.events.length).toBe(all.events.length);
      expect(today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });

    it("uses the IST calendar day for the date filters", async () => {
      await world();
      // An event stamped 20:00 UTC on the 10th is already the 11th in India (01:30).
      repo.db.exec("DROP TRIGGER IF EXISTS audit_events_no_update");
      const row = repo.db.prepare("SELECT id FROM audit_events ORDER BY id LIMIT 1").get() as { id: number };
      repo.db.prepare("UPDATE audit_events SET occurred_at = '2026-03-10T20:00:00.000Z' WHERE id = ?").run(row.id);
      expect((await call("GET", "/audit-events?fromDate=2026-03-11&toDate=2026-03-11")).body.events.map((e: any) => e.id)).toEqual([row.id]);
      expect((await call("GET", "/audit-events?fromDate=2026-03-10&toDate=2026-03-10")).body.events).toEqual([]);
    });

    it("pages newest first with a cursor that is stable across pages", async () => {
      const w = await world();
      for (let i = 0; i < 4; i++) await postInvoice(w, 1000 + i);
      const everything = (await call("GET", "/audit-events?limit=200")).body.events.map((e: any) => e.id) as number[];
      expect(everything.length).toBeGreaterThanOrEqual(5);
      const seen: number[] = [];
      let cursor: number | null = null;
      for (let guard = 0; guard < 50; guard++) {
        const page: any = (await call("GET", `/audit-events?limit=2${cursor === null ? "" : `&before=${cursor}`}`)).body;
        expect(page.events.length).toBeLessThanOrEqual(2);
        seen.push(...page.events.map((e: any) => e.id));
        // a new write between pages must not shift the pages already read
        if (guard === 0) await postInvoice(w, 7777);
        if (page.nextBefore === null) break;
        expect(page.nextBefore).toBe(page.events[page.events.length - 1].id);
        cursor = page.nextBefore;
      }
      expect(seen).toEqual(everything.filter((id) => seen.includes(id)));
      expect(new Set(seen).size).toBe(seen.length);
      // the page cut leaves nothing out: every original id is there once
      expect([...seen].sort((a, b) => a - b)).toEqual([...everything].sort((a, b) => a - b));
    });

    it("pages oldest first when asked, the cursor continuing after the last id", async () => {
      const w = await world();
      await postInvoice(w);
      const first = (await call("GET", "/audit-events?order=asc&limit=2")).body;
      expect(first.events.map((e: any) => e.id)).toEqual([...first.events.map((e: any) => e.id)].sort((a: number, b: number) => a - b));
      expect(first.nextBefore).toBe(first.events[1].id);
      const second = (await call("GET", `/audit-events?order=asc&limit=2&before=${first.nextBefore}`)).body;
      expect(second.events[0].id).toBeGreaterThan(first.events[1].id);
    });

    it("rejects unknown or malformed parameters in plain words", async () => {
      expect((await call("GET", "/audit-events?bogus=1")).status).toBe(400);
      expect((await call("GET", "/audit-events?limit=500")).status).toBe(400);
      expect((await call("GET", "/audit-events?fromDate=11-12-2026")).status).toBe(400);
    });

    it("says what happened in one plain sentence", async () => {
      const w = await world();
      const invoiceId = await postInvoice(w);
      const number = (repo.db.prepare("SELECT number FROM invoices WHERE id = ?").get(invoiceId) as { number: string }).number;
      const year = (await call("POST", "/financial-years", { businessId: w.businessId, startsOn: "2025-04-01", endsOn: "2026-03-31" })).body.id;
      await call("POST", `/financial-years/${year}/lock`, { locked: true });
      const projectId = repo.createProject({ companyId: w.companyId, customerId: w.customerId, name: "Pune Book Fair" });
      repo.setProjectStatus(projectId, "COMPLETED");

      const summaries = (await call("GET", "/audit-events?limit=200")).body.events.map((e: any) => e.summary) as string[];
      expect(summaries).toContain(`Invoice ${number} posted`);
      expect(summaries).toContain("Financial year 2025-26 locked");
      expect(summaries).toContain("Project Pune Book Fair status changed to Completed");
    });

    it("falls back to a plain sentence (entity type and action in words, no id) for an action it does not know", async () => {
      await world();
      appendAuditEvent(repo.db, { action: "gizmo.frobbed", entityId: "g-1", entityType: "gizmo", occurredAt: new Date().toISOString() });
      const hit = (await call("GET", "/audit-events?action=gizmo.frobbed")).body.events[0];
      expect(hit.summary).toBe("Gizmo changed (gizmo frobbed)");
    });

    it("returns the actor and, when it is a known user, a readable name", async () => {
      await world();
      repo.db.prepare(
        "INSERT INTO auth_users (id, role, email, password_hash, created_at, updated_at) VALUES ('u-1', 'ADMIN', 'owner@example.com', 'x', '2026-01-01', '2026-01-01')",
      ).run();
      appendAuditEvent(repo.db, { action: "item.updated", entityId: "i-1", entityType: "item", actorId: "u-1", reason: "price fix", occurredAt: new Date().toISOString() });
      const hit = (await call("GET", "/audit-events?action=item.updated")).body.events[0];
      expect(hit).toMatchObject({ actorId: "u-1", actorName: "owner@example.com", reason: "price fix" });
    });
  });

  describe("books check", () => {
    it("is all green on a small posted fixture, and writes nothing", async () => {
      const w = await world();
      const invoiceId = await postInvoice(w, 50000);
      await call("POST", `/invoices/${invoiceId}/payments`, { amountPaise: 20000, paidOn: "2026-10-10", confirmBackdatedMonth: true });
      const bill = (await call("POST", "/purchase-bills", {
        businessId: w.businessId, supplierId: w.supplierId, number: "PB-1", paymentAccount: "PAYABLES",
        lines: [{ description: "Atlas", quantity: 1, unitPricePaise: 4000 }],
      })).body.id;
      await call("POST", `/purchase-bills/${bill}/finalize`, {});
      const itemId = repo.createItem({ companyId: w.companyId, name: "Atlas", unit: "each", trackStock: true });
      repo.addStockMovement({ itemId, movementType: "OPENING", quantity: 5, unitCostPaise: 10_000, businessId: w.businessId, occurredOn: "2026-10-01" });

      const before = (repo.db.prepare("SELECT COUNT(*) AS n FROM audit_events").get() as { n: number }).n;
      const result = await call("GET", `/integrity-check?companyId=${w.companyId}`);
      expect(result.status).toBe(200);
      expect(result.body.checks.map((c: any) => c.key)).toEqual(["database", "trial-balance", "receivables", "payables", "stock", "audit-chain"]);
      expect(result.body.checks.filter((c: any) => !c.ok)).toEqual([]);
      expect(result.body.ok).toBe(true);
      expect(typeof result.body.checkedAt).toBe("string");
      const byKey = Object.fromEntries(result.body.checks.map((c: any) => [c.key, c]));
      expect(byKey["receivables"].figures).toMatchObject({ leftPaise: 30000, rightPaise: 30000, differencePaise: 0 });
      expect(byKey["payables"].figures).toMatchObject({ leftPaise: 4000, rightPaise: 4000 });
      expect(byKey["stock"].figures).toMatchObject({ leftPaise: 50000, rightPaise: 50000 });
      expect(byKey["trial-balance"].figures.differencePaise).toBe(0);
      expect(byKey["database"].figures).toBeUndefined();
      expect((repo.db.prepare("SELECT COUNT(*) AS n FROM audit_events").get() as { n: number }).n).toBe(before);
      // the same answer scoped to the one business
      expect((await call("GET", `/integrity-check?companyId=${w.companyId}&businessId=${w.businessId}`)).body.ok).toBe(true);
    });

    it("is green on an empty company", async () => {
      const companyId = (await call("POST", "/companies", { name: "Empty" })).body.id;
      expect((await call("GET", `/integrity-check?companyId=${companyId}`)).body.ok).toBe(true);
    });

    it("fails the audit-chain line, and only that one, when an audit row has been tampered with", async () => {
      const w = await world();
      await postInvoice(w);
      dropAuditTriggers();
      repo.db.prepare("UPDATE audit_events SET reason = 'edited by hand' WHERE id = (SELECT MIN(id) FROM audit_events)").run();
      const result = (await call("GET", `/integrity-check?companyId=${w.companyId}`)).body;
      expect(result.ok).toBe(false);
      const failed = result.checks.filter((c: any) => !c.ok);
      expect(failed.map((c: any) => c.key)).toEqual(["audit-chain"]);
      expect(failed[0].detail).toMatch(/audit trail/i);
    });

    it("fails the payables line when the ledger and the supplier bills disagree", async () => {
      const w = await world();
      const bill = (await call("POST", "/purchase-bills", {
        businessId: w.businessId, supplierId: w.supplierId, number: "PB-1", paymentAccount: "PAYABLES",
        lines: [{ description: "Atlas", quantity: 1, unitPricePaise: 4000 }],
      })).body.id;
      await call("POST", `/purchase-bills/${bill}/finalize`, {});
      const triggers = repo.db.prepare("SELECT name FROM sqlite_master WHERE type='trigger' AND tbl_name='journal_lines'").all() as Array<{ name: string }>;
      for (const t of triggers) repo.db.exec(`DROP TRIGGER "${t.name}"`);
      repo.db.prepare("UPDATE journal_lines SET credit_paise = credit_paise + 100 WHERE account = 'PAYABLES'").run();
      const result = (await call("GET", `/integrity-check?companyId=${w.companyId}`)).body;
      const byKey = Object.fromEntries(result.checks.map((c: any) => [c.key, c]));
      expect(byKey["payables"].ok).toBe(false);
      expect(byKey["payables"].figures).toMatchObject({ leftPaise: 4000, rightPaise: 4100, differencePaise: -100 });
      expect(byKey["payables"].detail).toMatch(/do not agree/);
      expect(byKey["trial-balance"].ok).toBe(false);
      expect(result.ok).toBe(false);
    });

    it("asks for a company and refuses an unknown one", async () => {
      expect((await call("GET", "/integrity-check")).status).toBe(400);
      expect((await call("GET", "/integrity-check?companyId=nope")).status).toBe(400);
      const w = await world();
      expect((await call("GET", `/integrity-check?companyId=${w.companyId}&businessId=nope`)).status).toBe(400);
    });
  });

  describe("business edit", () => {
    it("renames and sets an address, audits it, and GET /businesses returns the address", async () => {
      const w = await world();
      expect((await call("GET", `/businesses?companyId=${w.companyId}`)).body).toEqual([
        { id: w.businessId, companyId: w.companyId, name: "Books", address: null },
      ]);
      const patched = await call("PATCH", `/businesses/${w.businessId}`, { name: "  Book Buddha Traders ", address: " 12 MG Road\nPune " });
      expect(patched.status).toBe(200);
      expect((await call("GET", `/businesses?companyId=${w.companyId}`)).body[0]).toMatchObject({ name: "Book Buddha Traders", address: "12 MG Road\nPune" });
      const event = repo.db.prepare("SELECT action, entity_type, company_id, before_values, after_values FROM audit_events WHERE action = 'business.updated'").get() as any;
      expect(event).toMatchObject({ entity_type: "business", company_id: w.companyId });
      expect(JSON.parse(event.before_values)).toEqual({ name: "Books", address: null });
      expect(JSON.parse(event.after_values)).toEqual({ name: "Book Buddha Traders", address: "12 MG Road\nPune" });
      // the address alone, then clearing it
      await call("PATCH", `/businesses/${w.businessId}`, { address: "New place" });
      expect((await call("PATCH", `/businesses/${w.businessId}`, { address: null })).status).toBe(200);
      expect((await call("GET", `/businesses?companyId=${w.companyId}`)).body[0]).toMatchObject({ name: "Book Buddha Traders", address: null });
      expect(repo.verifyAuditChain().ok).toBe(true);
    });

    it("writes no audit event when nothing actually changes", async () => {
      const w = await world();
      await call("PATCH", `/businesses/${w.businessId}`, { name: "Books" });
      expect(repo.db.prepare("SELECT COUNT(*) AS n FROM audit_events WHERE action = 'business.updated'").get()).toEqual({ n: 0 });
    });

    it("refuses an empty name, a name taken in the same company, an unknown business and unknown fields", async () => {
      const w = await world();
      await call("POST", "/businesses", { companyId: w.companyId, name: "Other" });
      expect((await call("PATCH", `/businesses/${w.businessId}`, { name: "   " })).status).toBe(400);
      const clash = await call("PATCH", `/businesses/${w.businessId}`, { name: "Other" });
      expect(clash.status).toBe(400);
      expect(JSON.stringify(clash.body)).toContain("already called");
      expect((await call("PATCH", "/businesses/nope", { name: "X" })).status).toBe(400);
      expect((await call("PATCH", `/businesses/${w.businessId}`, { gstin: "x" })).status).toBe(400);
      expect((await call("PATCH", `/businesses/${w.businessId}`, {})).status).toBe(400);
      // the same name in ANOTHER company is fine
      const other = (await call("POST", "/companies", { name: "Co2" })).body.id;
      const b2 = (await call("POST", "/businesses", { companyId: other, name: "Elsewhere" })).body.id;
      expect((await call("PATCH", `/businesses/${b2}`, { name: "Books" })).status).toBe(200);
    });
  });
});

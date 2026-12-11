import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApi } from "./server.js";
import { AccountingRepository } from "../database/repository.js";
import { todayAt } from "../database/test-clock.js";

describe("N2-N5 backend additions", () => {
  let dir: string;
  let file: string;
  let repo: AccountingRepository;
  let app: ReturnType<typeof buildApi>;

  const open = async (r: AccountingRepository = repo) => {
    repo = r;
    app = buildApi(repo, { __unsafeDisableAuthForTests: true });
    await app.ready();
  };
  beforeEach(async () => {
    dir = mkdtempSync(path.join(tmpdir(), "bb-n2n5-"));
    file = path.join(dir, "books.db");
    await open(new AccountingRepository(file));
  });
  afterEach(async () => {
    await app.close();
    repo.close();
    rmSync(dir, { recursive: true, force: true });
  });

  const call = async (method: "GET" | "POST" | "PUT" | "PATCH", url: string, payload?: object) => {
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
  /** The audit table is protected by triggers; a test that tampers on purpose has to remove them first. */
  const dropAuditTriggers = () => {
    const triggers = repo.db.prepare("SELECT name FROM sqlite_master WHERE type='trigger' AND tbl_name='audit_events'").all() as Array<{ name: string }>;
    for (const t of triggers) repo.db.exec(`DROP TRIGGER "${t.name}"`);
  };

  describe("N2 stored today", () => {
    it("defaults to the system date, persists across a fresh repository, and clears with null", async () => {
      expect((await call("GET", "/settings/today")).body.source).toBe("system");
      const set = await call("PUT", "/settings/today", { today: "2025-10-15", reason: "catch-up" });
      expect(set.status).toBe(200);
      expect(set.body).toEqual({ today: "2025-10-15", source: "set", setAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/) });
      await app.close();
      repo.close();
      await open(new AccountingRepository(file)); // simulates a restart
      expect((await call("GET", "/settings/today")).body).toEqual({ today: "2025-10-15", source: "set", setAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/) });
      expect(repo.today()).toBe("2025-10-15");
      const cleared = await call("PUT", "/settings/today", { today: null });
      expect(cleared.body.source).toBe("system");
      expect(cleared.body.today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(repo.verifyAuditChain().ok).toBe(true);
    });

    it("rejects bad dates and audit-logs the change with its reason", async () => {
      expect((await call("PUT", "/settings/today", { today: "2025-13-45" })).status).toBe(400);
      expect((await call("PUT", "/settings/today", { today: "2025-02-30" })).status).toBe(400);
      expect((await call("PUT", "/settings/today", { today: "tomorrow" })).status).toBe(400);
      expect((await call("PUT", "/settings/today", {})).status).toBe(400);
      await call("PUT", "/settings/today", { today: "2025-10-15", reason: "year-end catch-up" });
      const events = (await call("GET", "/audit-events?entityId=today_override")).body;
      expect(events.map((e: { action: string }) => e.action)).toEqual(["settings.today_changed"]);
      const row = repo.db.prepare("SELECT reason, after_values FROM audit_events WHERE entity_id = 'today_override'").get() as { reason: string; after_values: string };
      expect(row.reason).toBe("year-end catch-up");
      expect(JSON.parse(row.after_values)).toEqual({ today: "2025-10-15" });
    });

    it("RC-8: moving today backwards needs a reason; forwards does not; a refusal changes nothing", async () => {
      const system = repo.today();
      const back = await call("PUT", "/settings/today", { today: "2025-10-15" });
      expect(back.status).toBe(400);
      expect(back.body.error ?? back.body.message ?? JSON.stringify(back.body)).toContain("Give a reason");
      expect((await call("GET", "/settings/today")).body).toEqual({ today: system, source: "system", setAt: null });
      expect((await call("PUT", "/settings/today", { today: "2025-10-15", reason: "   " })).status).toBe(400); // blank is no reason
      expect((await call("PUT", "/settings/today", { today: "2025-10-15", reason: "Oct catch-up" })).status).toBe(200);
      expect((await call("PUT", "/settings/today", { today: "2025-10-20" })).status).toBe(200); // forwards: no reason needed
      expect((await call("PUT", "/settings/today", { today: "2025-10-20" })).status).toBe(200); // same date: not backwards
      expect((await call("PUT", "/settings/today", { today: null })).status).toBe(200); // back to the real (later) date
      expect(repo.verifyAuditChain().ok).toBe(true);
    });

    it("RC-8: clearing a FUTURE today moves it backwards, so it needs a reason too", async () => {
      expect((await call("PUT", "/settings/today", { today: "2099-01-01" })).status).toBe(200);
      expect((await call("PUT", "/settings/today", { today: null })).status).toBe(400);
      expect((await call("GET", "/settings/today")).body).toEqual({ today: "2099-01-01", source: "set", setAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/) });
      expect((await call("PUT", "/settings/today", { today: null, reason: "set by mistake" })).body.source).toBe("system");
    });

    it("a clock pinned in memory still wins over the stored value", async () => {
      await call("PUT", "/settings/today", { today: "2025-10-15", reason: "catch-up" });
      await app.close();
      repo.close();
      await open(new AccountingRepository(file, { today: todayAt("2025-10-31").today }));
      expect(repo.today()).toBe("2025-10-31");
    });
  });

  describe("N3 audit actor, reason and verify", () => {
    it("verifies a clean chain and fails after a row is tampered with", async () => {
      await world();
      await call("PUT", "/settings/today", { today: "2025-10-15", reason: "catch-up" });
      await call("PUT", "/settings/today", { today: null });
      const clean = (await call("GET", "/audit/verify")).body;
      expect(clean.ok).toBe(true);
      expect(clean.checked).toBeGreaterThanOrEqual(2);
      dropAuditTriggers();
      const target = repo.db.prepare("SELECT id FROM audit_events WHERE action = 'settings.today_changed' ORDER BY id LIMIT 1").get() as { id: number };
      repo.db.prepare("UPDATE audit_events SET reason = 'forged' WHERE id = ?").run(target.id);
      const broken = (await call("GET", "/audit/verify")).body;
      expect(broken.ok).toBe(false);
      expect(broken.firstBrokenId).toBe(target.id);
    });

    it("new events carry the explicit actor and reason, sealed into the hash", () => {
      repo.setTodaySetting("2025-10-15", { actor: "dhruv", reason: "catch-up" });
      const row = repo.db.prepare("SELECT actor_id, reason FROM audit_events ORDER BY id DESC LIMIT 1").get() as { actor_id: string; reason: string };
      expect(row).toEqual({ actor_id: "dhruv", reason: "catch-up" });
      expect(repo.verifyAuditChain().ok).toBe(true);
      dropAuditTriggers();
      repo.db.prepare("UPDATE audit_events SET actor_id = 'someone-else' WHERE id = (SELECT MAX(id) FROM audit_events)").run();
      expect(repo.verifyAuditChain().ok).toBe(false);
    });
  });

  describe("N4 cancel reason on bills and expenses", () => {
    it("stores, returns and audit-logs the reason; no reason stays valid", async () => {
      const { businessId, supplierId } = await world();
      const mkBill = async (number: string) => {
        const bill = (await call("POST", "/purchase-bills", {
          businessId, supplierId, number, paymentAccount: "PAYABLES",
          lines: [{ description: "Atlas", quantity: 1, unitPricePaise: 1000 }],
        })).body;
        await call("POST", `/purchase-bills/${bill.id}/finalize`, {});
        return bill.id as string;
      };
      const b1 = await mkBill("PB-1");
      expect((await call("POST", `/purchase-bills/${b1}/cancel`, { reason: "  entered twice " })).status).toBe(200);
      expect((await call("GET", `/purchase-bills/${b1}`)).body).toMatchObject({ status: "CANCELLED", cancellationReason: "entered twice" });
      const auditRow = repo.db.prepare("SELECT reason FROM audit_events WHERE action = 'purchase_bill.cancelled' AND entity_id = ?").get(b1) as { reason: string };
      expect(auditRow.reason).toBe("entered twice");
      const b2 = await mkBill("PB-2");
      expect((await call("POST", `/purchase-bills/${b2}/cancel`)).status).toBe(200);
      expect((await call("GET", `/purchase-bills/${b2}`)).body.cancellationReason).toBeNull();

      const exp = async (number: string) => {
        const e = (await call("POST", "/expenses", { businessId, number, description: "Tea", amountPaise: 500, paymentAccount: "PAYABLES", supplierId })).body;
        await call("POST", `/expenses/${e.id}/finalize`, {});
        return e.id as string;
      };
      const e1 = await exp("EX-1");
      expect((await call("POST", `/expenses/${e1}/cancel`, { reason: "wrong party" })).status).toBe(200);
      expect((await call("GET", `/expenses/${e1}`)).body).toMatchObject({ status: "CANCELLED", cancellationReason: "wrong party" });
      expect((repo.db.prepare("SELECT reason FROM audit_events WHERE action = 'expense.cancelled' AND entity_id = ?").get(e1) as { reason: string }).reason).toBe("wrong party");
      const e2 = await exp("EX-2");
      expect((await call("POST", `/expenses/${e2}/cancel`, {})).status).toBe(200);
      expect((await call("GET", `/expenses/${e2}`)).body.cancellationReason).toBeNull();
      expect((await call("GET", "/audit/verify")).body.ok).toBe(true);
    });
  });

  describe("N5 projects and payments list", () => {
    it("gets a project, refuses unknown, edits with validation and audit", async () => {
      const { companyId, customerId } = await world();
      const host2 = (await call("POST", "/customers", { companyId, name: "Host Two" })).body.id;
      const projectId = (await call("POST", "/projects", { companyId, customerId: customerId, name: "Project", startsAt: "2026-01-10", endsAt: "2026-01-20" })).body.id;
      expect((await call("GET", `/projects/${projectId}`)).body).toMatchObject({ id: projectId, name: "Project", customerId: customerId, active: true });
      const missing = await call("GET", "/projects/nope");
      expect(missing.status).toBe(400); // the app's convention: a not-found repository refusal answers 400 { error }
      expect(missing.body.error).toMatch(/not found/);

      expect((await call("PATCH", `/projects/${projectId}`, { name: "Project 2", customerId: host2, endsAt: "2026-01-25" })).status).toBe(200);
      expect((await call("GET", `/projects/${projectId}`)).body).toMatchObject({ name: "Project 2", customerId: host2, endsAt: "2026-01-25", startsAt: "2026-01-10" });
      expect((await call("PATCH", `/projects/${projectId}`, { endsAt: "2026-01-05" })).status).toBe(400);
      expect((await call("PATCH", `/projects/${projectId}`, { startsAt: "2026-02-01" })).status).toBe(400);
      expect((await call("PATCH", `/projects/${projectId}`, { name: "" })).status).toBe(400);
      expect((await call("PATCH", `/projects/${projectId}`, { bogus: 1 })).status).toBe(400);
      expect((await call("PATCH", "/projects/nope", { name: "x" })).status).toBe(400);
      expect(repo.db.prepare("SELECT 1 FROM audit_events WHERE entity_id = ? AND action = 'project.updated'").all(projectId)).toHaveLength(1);

      const host3 = (await call("POST", "/customers", { companyId, name: "Host Three" })).body.id;
      await call("POST", `/customers/${host3}/active`, { active: false });
      const refused = await call("PATCH", `/projects/${projectId}`, { customerId: host3 });
      expect(refused.status).toBe(400);
      expect(refused.body.error).toMatch(/inactive/);

      repo.setProjectActive(projectId, false);
      const frozen = await call("PATCH", `/projects/${projectId}`, { name: "Nope" });
      expect(frozen.status).toBe(400);
      expect(frozen.body.error).toBe("Reopen the project to change it.");
      expect((await call("GET", `/projects/${projectId}`)).body.name).toBe("Project 2");
    });

    it("lists payments newest first with cancelled flagged, and supplier payments by kind", async () => {
      const { companyId, businessId, customerId, supplierId } = await world();
      const invoiceId = (await call("POST", "/invoices", {
        businessId, customerId, paymentAccount: "RECEIVABLES", lines: [{ description: "Book", quantity: 1, unitPricePaise: 30000 }],
      })).body.id;
      await call("POST", `/invoices/${invoiceId}/finalize`);
      const p1 = (await call("POST", `/invoices/${invoiceId}/payments`, { amountPaise: 10000, paidOn: "2026-10-01", confirmBackdatedMonth: true })).body.id;
      const p2 = (await call("POST", `/invoices/${invoiceId}/payments`, { amountPaise: 5000, paidOn: "2026-10-05", confirmBackdatedMonth: true })).body.id;
      await call("POST", `/payments/${p1}/cancel`, { reason: "bounced" });

      const list = (await call("GET", `/payments?companyId=${companyId}`)).body as Array<Record<string, unknown>>;
      expect(list.map((p) => p.id)).toEqual([p2, p1]);
      expect(list[0]).toMatchObject({ kind: "customer", documentNumber: expect.any(String), partyName: "Cust", amountPaise: 5000, cancelled: false });
      expect(list[1]).toMatchObject({ amountPaise: 10000, cancelled: true, cancellationReason: "bounced" });
      expect((await call("GET", "/payments?companyId=other")).status).toBe(400); // RC-11: unknown company is an error, not []
      expect((await call("GET", "/payments")).status).toBe(400);
      expect((await call("GET", `/payments?companyId=${companyId}&kind=bogus`)).status).toBe(400);

      const billId = (await call("POST", "/purchase-bills", {
        businessId, supplierId, number: "PB-9", paymentAccount: "PAYABLES", lines: [{ description: "x", quantity: 1, unitPricePaise: 4000 }],
      })).body.id;
      await call("POST", `/purchase-bills/${billId}/finalize`, {});
      const sp = (await call("POST", "/supplier-payments", { billId, amountPaise: 1500, paidOn: "2026-10-02", confirmBackdatedMonth: true })).body.id;
      const sup = (await call("GET", `/payments?companyId=${companyId}&kind=supplier`)).body as Array<Record<string, unknown>>;
      expect(sup).toHaveLength(1);
      expect(sup[0]).toMatchObject({ id: sp, kind: "supplier", documentNumber: "PB-9", partyName: "Supp", amountPaise: 1500, cancelled: false });
    });

    it("RC-11: opening-balance receipts and settlements are in the list, tagged, newest first among the rest", async () => {
      const { companyId, businessId, customerId, supplierId } = await world();
      const invoiceId = (await call("POST", "/invoices", {
        businessId, customerId, paymentAccount: "RECEIVABLES", lines: [{ description: "Book", quantity: 1, unitPricePaise: 30000 }],
      })).body.id;
      await call("POST", `/invoices/${invoiceId}/finalize`);
      const p1 = (await call("POST", `/invoices/${invoiceId}/payments`, { amountPaise: 10000, paidOn: "2026-10-01", confirmBackdatedMonth: true })).body.id;
      const p2 = (await call("POST", `/invoices/${invoiceId}/payments`, { amountPaise: 5000, paidOn: "2026-10-09", confirmBackdatedMonth: true })).body.id;
      repo.saveOpeningCustomerBalance({ id: "ocb", businessId, customerId, asAt: "2026-03-31", amountPaise: 20000, incomePaise: 0, confirmBackdatedMonth: true });
      repo.recordOpeningBalanceReceipt({ id: "ocr", openingCustomerBalanceId: "ocb", amountPaise: 7000, receivedOn: "2026-10-05", confirmBackdatedMonth: true });

      const list = (await call("GET", `/payments?companyId=${companyId}`)).body as Array<Record<string, unknown>>;
      expect(list.map((p) => p.id)).toEqual([p2, "ocr", p1]);
      expect(list.map((p) => p.source)).toEqual(["DOCUMENT", "OPENING_BALANCE", "DOCUMENT"]);
      expect(list[1]).toMatchObject({ kind: "customer", documentId: "ocb", documentNumber: "Opening balance", partyId: customerId, partyName: "Cust", amountPaise: 7000, moneyAccount: "CASH", paidAt: "2026-10-05", cancelled: false });

      repo.saveOpeningSupplierBalance({ id: "osb", businessId, supplierId, asAt: "2026-03-31", amountPaise: 9000, confirmBackdatedMonth: true });
      repo.recordOpeningBalanceSettlement({ id: "oss", openingSupplierBalanceId: "osb", amountPaise: 4000, paidOn: "2026-10-04", confirmBackdatedMonth: true });
      const sup = (await call("GET", `/payments?companyId=${companyId}&kind=supplier`)).body as Array<Record<string, unknown>>;
      expect(sup).toEqual([expect.objectContaining({ id: "oss", kind: "supplier", source: "OPENING_BALANCE", documentId: "osb", partyName: "Supp", amountPaise: 4000, cancelled: false })]);
    });
  });
});

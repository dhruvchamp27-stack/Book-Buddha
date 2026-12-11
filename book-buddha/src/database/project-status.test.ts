import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApi } from "../api/server.js";
import { AccountingRepository } from "./repository.js";
import { todayAt } from "./test-clock.js";

/** Slice 8.0b (P8-Q2): the four project statuses, their rules, and the old active switch as an alias. */
describe("project status rules", () => {
  let repo: AccountingRepository;
  let app: ReturnType<typeof buildApi>;
  let companyId: string;
  let businessId: string;
  let customerId: string;
  let projectId: string;

  const call = async (method: "GET" | "POST" | "PATCH", url: string, payload?: object) => {
    const r = await app.inject({ method, url, ...(payload === undefined ? {} : { payload }) });
    return { status: r.statusCode, body: r.json() as any };
  };
  const auditCount = (action: string): number =>
    (repo.db.prepare("SELECT COUNT(*) AS n FROM audit_events WHERE entity_id = ? AND action = ?").get(projectId, action) as { n: number }).n;

  beforeEach(async () => {
    repo = new AccountingRepository(":memory:", todayAt("2026-10-01"));
    app = buildApi(repo, { __unsafeDisableAuthForTests: true });
    await app.ready();
    companyId = repo.createCompany({ name: "Co" });
    businessId = repo.createBusiness({ companyId, name: "Books" });
    customerId = repo.createCustomer({ companyId, name: "Host" });
    // Open-ended on purpose: no end date, so the old rule would have refused closing it.
    projectId = (await call("POST", "/projects", { companyId, customerId, name: "Fair 1", notes: "first" })).body.id;
  });
  afterEach(async () => {
    await app.close();
    repo.close();
  });

  it("creates with a default status and notes, and returns them on both reads", async () => {
    expect((await call("GET", `/projects/${projectId}`)).body).toMatchObject({ status: "IN_PROGRESS", active: true, notes: "first" });
    const created = await call("POST", "/projects", { companyId, customerId, name: "Later", status: "NOT_STARTED" });
    expect(created.status).toBe(201);
    expect(Object.keys(created.body)).toEqual(["id"]);
    const list = (await call("GET", `/projects?companyId=${companyId}`)).body as Array<Record<string, unknown>>;
    expect(list.find((p) => p.id === created.body.id)).toMatchObject({ status: "NOT_STARTED", active: true, notes: null });
    expect((await call("POST", "/projects", { companyId, customerId, name: "Bad", status: "DONE" })).status).toBe(400);
    const closed = await call("POST", "/projects", { companyId, customerId, name: "Born closed", status: "CANCELED" });
    expect((await call("GET", `/projects/${closed.body.id}`)).body).toMatchObject({ status: "CANCELED", active: false });
  });

  it("activeOnly means NOT_STARTED or IN_PROGRESS", async () => {
    const later = (await call("POST", "/projects", { companyId, customerId, name: "Later", status: "NOT_STARTED" })).body.id;
    const done = (await call("POST", "/projects", { companyId, customerId, name: "Done" })).body.id;
    expect((await call("PATCH", `/projects/${done}`, { status: "COMPLETED" })).status).toBe(200);
    const ids = ((await call("GET", `/projects?companyId=${companyId}&activeOnly=true`)).body as Array<{ id: string }>).map((p) => p.id);
    expect(ids).toContain(projectId);
    expect(ids).toContain(later);
    expect(ids).not.toContain(done);
  });

  it("completes before any end date, refuses with an open draft, and reopens", async () => {
    await call("PATCH", `/projects/${projectId}`, { endsAt: "2027-12-31" });
    repo.saveDraft({
      id: "D1", number: "D1", businessId, customerId, paymentAccount: "RECEIVABLES", status: "DRAFT", projectId,
      lines: [{ description: "Book", quantity: 1, unitPricePaise: 1000 }],
    });
    const refused = await call("PATCH", `/projects/${projectId}`, { status: "COMPLETED" });
    expect(refused.status).toBe(400);
    expect(refused.body.error).toMatch(/cannot be made inactive yet/);
    expect(refused.body.error).not.toMatch(/not ended yet/);
    expect((await call("GET", `/projects/${projectId}`)).body).toMatchObject({ status: "IN_PROGRESS", active: true });

    repo.db.prepare("DELETE FROM invoice_lines WHERE invoice_id = 'D1'").run();
    repo.db.prepare("DELETE FROM invoices WHERE id = 'D1'").run();
    expect((await call("PATCH", `/projects/${projectId}`, { status: "COMPLETED" })).status).toBe(200); // end date is still in the future
    expect((await call("GET", `/projects/${projectId}`)).body).toMatchObject({ status: "COMPLETED", active: false });
    expect((await call("PATCH", `/projects/${projectId}`, { status: "CANCELED" })).status).toBe(200);
    expect((await call("PATCH", `/projects/${projectId}`, { status: "IN_PROGRESS" })).status).toBe(200);
    expect((await call("GET", `/projects/${projectId}`)).body).toMatchObject({ status: "IN_PROGRESS", active: true });
  });

  it("while closed, name, customer and dates are refused with the plain sentence; status and notes are allowed", async () => {
    await call("PATCH", `/projects/${projectId}`, { status: "COMPLETED" });
    for (const patch of [{ name: "New name" }, { customerId }, { startsAt: "2026-01-01" }, { endsAt: null }]) {
      const r = await call("PATCH", `/projects/${projectId}`, patch);
      expect(r.status).toBe(400);
      expect(r.body.error).toBe("Reopen the project to change it.");
    }
    expect((await call("PATCH", `/projects/${projectId}`, { notes: "wrapped up" })).status).toBe(200);
    expect((await call("GET", `/projects/${projectId}`)).body).toMatchObject({ notes: "wrapped up", name: "Fair 1", status: "COMPLETED" });
    expect((await call("PATCH", `/projects/${projectId}`, { notes: null })).status).toBe(200);
    expect((await call("GET", `/projects/${projectId}`)).body.notes).toBeNull();
    // Reopen and edit in one patch is fine.
    expect((await call("PATCH", `/projects/${projectId}`, { status: "IN_PROGRESS", name: "Renamed" })).status).toBe(200);
    expect((await call("GET", `/projects/${projectId}`)).body).toMatchObject({ name: "Renamed", active: true });
  });

  it("keeps POST /projects/:id/active as an alias: false -> COMPLETED, true -> IN_PROGRESS", async () => {
    expect((await call("POST", `/projects/${projectId}/active`, { active: false })).status).toBe(200);
    expect((await call("GET", `/projects/${projectId}`)).body).toMatchObject({ status: "COMPLETED", active: false });
    expect((await call("POST", `/projects/${projectId}/active`, { active: true })).status).toBe(200);
    expect((await call("GET", `/projects/${projectId}`)).body).toMatchObject({ status: "IN_PROGRESS", active: true });
  });

  it("a closed project is still frozen for new documents", async () => {
    await call("PATCH", `/projects/${projectId}`, { status: "CANCELED" });
    expect(() => repo.saveDraft({
      id: "D2", number: "D2", businessId, customerId, paymentAccount: "RECEIVABLES", status: "DRAFT", projectId,
      lines: [{ description: "Book", quantity: 1, unitPricePaise: 1000 }],
    })).toThrow(/inactive/);
  });

  it("writes audit events with before and after for status and notes, and the chain still verifies", async () => {
    await call("PATCH", `/projects/${projectId}`, { notes: "second", status: "COMPLETED" });
    expect(auditCount("project.updated")).toBe(1);
    expect(auditCount("project.status_changed")).toBe(1);
    const events = repo.db.prepare("SELECT action, before_values, after_values FROM audit_events WHERE entity_id = ? AND action IN ('project.updated','project.status_changed') ORDER BY rowid").all(projectId) as Array<{ action: string; before_values: string; after_values: string }>;
    const notesEvent = events.find((e) => e.action === "project.updated")!;
    expect(JSON.parse(notesEvent.before_values)).toMatchObject({ notes: "first" });
    expect(JSON.parse(notesEvent.after_values)).toMatchObject({ notes: "second" });
    const statusEvent = events.find((e) => e.action === "project.status_changed")!;
    expect(JSON.parse(statusEvent.before_values)).toMatchObject({ status: "IN_PROGRESS", active: true });
    expect(JSON.parse(statusEvent.after_values)).toMatchObject({ status: "COMPLETED", active: false });
    expect(((await call("GET", "/audit/verify")).body as { ok: boolean }).ok).toBe(true);
    // Setting the same status again writes nothing.
    await call("PATCH", `/projects/${projectId}`, { status: "COMPLETED" });
    expect(auditCount("project.status_changed")).toBe(1);
  });
});

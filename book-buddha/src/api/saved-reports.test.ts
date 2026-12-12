import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApi } from "./server.js";
import { verifyAuditChain } from "../database/audit-log.js";
import { AccountingRepository } from "../database/repository.js";
import { todayAt } from "../database/test-clock.js";

/** Slice 9.8c: saved (custom) reports. */
describe("saved reports", () => {
  let dir: string;
  let file: string;
  let repo: AccountingRepository;
  let app: ReturnType<typeof buildApi>;
  let companyId: string;

  const open = async (): Promise<void> => {
    repo = new AccountingRepository(file, todayAt("2026-10-15"));
    app = buildApi(repo, { __unsafeDisableAuthForTests: true });
    await app.ready();
  };
  const close = async (): Promise<void> => {
    await app.close();
    repo.close();
  };
  beforeEach(async () => {
    dir = mkdtempSync(path.join(tmpdir(), "bb-saved-"));
    file = path.join(dir, "books.db");
    await open();
    companyId = (await app.inject({ method: "POST", url: "/companies", payload: { name: "Co" } })).json<{ id: string }>().id;
  });
  afterEach(async () => {
    await close();
    rmSync(dir, { recursive: true, force: true });
  });

  const call = async (method: "GET" | "POST" | "PATCH" | "DELETE", url: string, payload?: unknown) => {
    const r = await app.inject({ method, url, ...(payload === undefined ? {} : { payload: payload as object }) });
    return { status: r.statusCode, body: r.body === "" ? null : (r.json() as any) };
  };
  const create = (name: string, choices: unknown = { divideBy1000: true }, reportKey = "profit-and-loss") =>
    call("POST", "/saved-reports", { companyId, name, reportKey, choices });
  const events = (action: string): number =>
    (repo.db.prepare("SELECT COUNT(*) AS n FROM audit_events WHERE action = ?").get(action) as { n: number }).n;

  it("creates, lists (sorted by name), renames, overwrites choices and deletes; each write is audited and the chain stays clean", async () => {
    const made = await create("  Zeta view  ", { negativeStyle: "minus" });
    expect(made.status).toBe(201);
    expect(made.body).toMatchObject({ companyId, name: "Zeta view", reportKey: "profit-and-loss", choices: { negativeStyle: "minus" } });
    const alpha = await create("alpha", { decimals: "whole" }, "balance-sheet");
    expect(alpha.status).toBe(201);

    const list = await call("GET", `/saved-reports?companyId=${companyId}`);
    expect(list.status).toBe(200);
    expect(list.body.reports.map((r: any) => r.name)).toEqual(["alpha", "Zeta view"]);
    expect(Object.keys(list.body.reports[0]).sort()).toEqual(["choices", "createdAt", "id", "name", "reportKey", "updatedAt"]);

    const renamed = await call("PATCH", `/saved-reports/${made.body.id}`, { name: "Beta view" });
    expect(renamed.status).toBe(200);
    expect(renamed.body).toMatchObject({ name: "Beta view", choices: { negativeStyle: "minus" } });
    const updated = await call("PATCH", `/saved-reports/${made.body.id}`, { choices: { negativeStyle: "brackets", sectionTitles: { income: "Revenue" } } });
    expect(updated.body.choices).toEqual({ negativeStyle: "brackets", sectionTitles: { income: "Revenue" } });
    expect((await call("GET", `/saved-reports?companyId=${companyId}`)).body.reports.map((r: any) => r.name)).toEqual(["alpha", "Beta view"]);

    expect((await call("DELETE", `/saved-reports/${alpha.body.id}`)).status).toBe(204);
    expect((await call("GET", `/saved-reports?companyId=${companyId}`)).body.reports).toHaveLength(1);
    expect((await call("DELETE", `/saved-reports/${alpha.body.id}`)).status).toBe(404);

    expect([events("saved_report.created"), events("saved_report.renamed"), events("saved_report.updated"), events("saved_report.deleted")]).toEqual([2, 1, 1, 1]);
    const stamped = repo.db.prepare("SELECT company_id, entity_type FROM audit_events WHERE action = 'saved_report.created'").get();
    expect(stamped).toEqual({ company_id: companyId, entity_type: "saved_report" });
    expect(verifyAuditChain(repo.db).ok).toBe(true);
    const timeline = (await call("GET", "/audit-events?action=saved_report.renamed")).body;
    expect(JSON.stringify(timeline)).toContain("Saved report Beta view renamed");
  });

  it("refuses a duplicate name (any letter case) with 409 and a plain message, also on rename; another company may reuse it", async () => {
    const first = await create("Monthly P&L");
    const dup = await create("monthly p&l");
    expect(dup.status).toBe(409);
    expect(dup.body.error).toBe("A saved report called monthly p&l already exists.");
    const other = await create("Other");
    const clash = await call("PATCH", `/saved-reports/${other.body.id}`, { name: "MONTHLY P&L" });
    expect(clash.status).toBe(409);
    // Renaming to its own name in another case is fine.
    expect((await call("PATCH", `/saved-reports/${first.body.id}`, { name: "MONTHLY P&L" })).status).toBe(200);
    const company2 = (await call("POST", "/companies", { name: "Co2" })).body.id;
    expect((await call("POST", "/saved-reports", { companyId: company2, name: "Monthly P&L", reportKey: "x", choices: {} })).status).toBe(201);
    expect(verifyAuditChain(repo.db).ok).toBe(true);
  });

  it("validates: name 1-80 trimmed, report key, choices an object of at most 16 KB, no unknown keys, known company", async () => {
    const body = (over: object) => ({ companyId, name: "N", reportKey: "profit-and-loss", choices: {}, ...over });
    const bad = [
      body({ name: "   " }), body({ name: "x".repeat(81) }), body({ reportKey: "Profit And Loss" }), body({ reportKey: "" }), body({ reportKey: "a".repeat(65) }),
      body({ choices: [] }), body({ choices: "text" }), body({ choices: { big: "x".repeat(17 * 1024) } }), body({ extra: 1 }), body({ companyId: "nope" }), body({ companyId: "" }),
    ];
    for (const payload of bad) expect((await call("POST", "/saved-reports", payload)).status, JSON.stringify(payload).slice(0, 80)).toBe(400);
    expect((await create("x".repeat(80))).status).toBe(201);
    const made = await create("Patchable");
    for (const payload of [{}, { name: "" }, { choices: [] }, { choices: { big: "x".repeat(17 * 1024) } }, { colour: "red" }]) {
      expect((await call("PATCH", `/saved-reports/${made.body.id}`, payload)).status, JSON.stringify(payload).slice(0, 60)).toBe(400);
    }
    expect((await call("PATCH", "/saved-reports/missing", { name: "Z" })).status).toBe(404);
    expect((await call("GET", "/saved-reports")).status).toBe(400);
    expect((await call("GET", "/saved-reports?companyId=nope")).status).toBe(400);
    expect(await call("GET", `/saved-reports?companyId=${companyId}&x=1`)).toMatchObject({ status: 400 });
  });

  it("a restart-style re-open of the database still lists the saved report with its choices", async () => {
    await create("Kept", { headerAlign: "left", sectionTitles: { assets: "What we own" } }, "balance-sheet");
    await close();
    await open();
    const list = await call("GET", `/saved-reports?companyId=${companyId}`);
    expect(list.body.reports).toHaveLength(1);
    expect(list.body.reports[0]).toMatchObject({ name: "Kept", reportKey: "balance-sheet", choices: { headerAlign: "left", sectionTitles: { assets: "What we own" } } });
    expect(verifyAuditChain(repo.db).ok).toBe(true);
  });
});

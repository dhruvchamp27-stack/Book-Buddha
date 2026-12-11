import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApi } from "./server.js";
import { AccountingRepository } from "../database/repository.js";
import { appendAuditEvent } from "../database/audit-log.js";
import { KNOWN_AUDIT_ACTIONS } from "../database/audit-summaries.js";
import { todayAt } from "../database/test-clock.js";

/** Slice 10.0c: plain sentences for every action, the normalised entity type, the types list, and the small additions. */

const SRC = path.resolve(__dirname, "..");
function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return full.endsWith(".ts") && !full.endsWith(".test.ts") ? [full] : [];
  });
}
/** Every action string the code writes, read from the source itself. */
function actionsInSource(): string[] {
  const found = new Set<string>();
  const looksLikeAction = (text: string): boolean => /^[A-Za-z][A-Za-z_.]*$/.test(text) && (text.includes(".") || /^[A-Z]+(_[A-Z]+)+$/.test(text));
  for (const file of sourceFiles(SRC)) {
    if (file.endsWith("audit-summaries.ts")) continue;
    const text = readFileSync(file, "utf8");
    for (const m of text.matchAll(/\baction: *"([^"]+)"/g)) if (looksLikeAction(m[1] as string)) found.add(m[1] as string);
    for (const m of text.matchAll(/\baction: *\w+ \? "([^"]+)" : "([^"]+)"/g)) { found.add(m[1] as string); found.add(m[2] as string); }
    for (const m of text.matchAll(/\baudit\((?:db, )?"([^"]+)"/g)) found.add(m[1] as string);
  }
  // setMasterActive writes `${kind}.activated` / `${kind}.deactivated` for these three kinds.
  for (const kind of ["customer", "supplier", "item"]) { found.add(`${kind}.activated`); found.add(`${kind}.deactivated`); }
  return [...found].sort();
}

describe("slice 10.0c", () => {
  let dir: string;
  let repo: AccountingRepository;
  let app: ReturnType<typeof buildApi>;

  beforeEach(async () => {
    dir = mkdtempSync(path.join(tmpdir(), "bb-p10c-"));
    repo = new AccountingRepository(path.join(dir, "books.db"), todayAt("2026-10-15"));
    app = buildApi(repo, { __unsafeDisableAuthForTests: true });
    await app.ready();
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
  const write = (action: string, entityType?: string, entityId: string = randomUUID(), extra: object = {}) =>
    appendAuditEvent(repo.db, { action, entityId, occurredAt: new Date().toISOString(), ...(entityType === undefined ? {} : { entityType }), ...extra });

  describe("a plain sentence for every action", () => {
    it("finds the action strings in the source (guards the scan itself)", () => {
      const actions = actionsInSource();
      expect(actions.length).toBeGreaterThan(120);
      expect(actions).toEqual(expect.arrayContaining(["BANK_LINE_UNDONE", "VOUCHER_CANCELLED", "invoice.finalized", "auth.login_succeeded", "OPENING_SUPPLIER_CREDIT_RECEIVED", "supplier.deactivated"]));
    });

    it("has its own sentence for every action the code writes", () => {
      const missing = actionsInSource().filter((a) => !KNOWN_AUDIT_ACTIONS.includes(a));
      expect(missing).toEqual([]);
    });

    it("never shows a UUID or an UPPER_SNAKE code, for known and unknown actions, stored with or without a type", () => {
      const actions = [...actionsInSource(), "WIDGET_SPUN", "gizmo.frobbed"];
      for (const action of actions) {
        write(action);
        write(action, "INVOICE");
        write(action, "bank_statement_line", randomUUID(), { afterValues: { name: "x", today: "2025-10-31", status: "COMPLETED" } });
      }
      const page = repo.listAuditTimeline({ limit: 200, order: "asc" });
      const all = [page.events];
      let cursor = page.nextBefore;
      while (cursor !== null) {
        const next = repo.listAuditTimeline({ limit: 200, order: "asc", before: cursor });
        all.push(next.events);
        cursor = next.nextBefore;
      }
      const events = all.flat();
      expect(events.length).toBe(actions.length * 3);
      for (const event of events) {
        expect(event.summary, `${event.action}`).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
        expect(event.summary, `${event.action}`).not.toMatch(/\b[A-Z]{2,}(?:_[A-Z0-9]+)+\b/);
        expect(event.summary.length).toBeGreaterThan(3);
        expect(event.entityType).toMatch(/^[a-z][a-z0-9_]*$/);
      }
    });

    it("names the record: bank line, voucher, settings, import, sign-in", async () => {
      repo.db.exec("PRAGMA foreign_keys = OFF");
      repo.db.prepare(
        `INSERT INTO bank_statement_lines (id, company_id, account_code, txn_date, description, amount_paise, fingerprint, status, created_at)
         VALUES ('line-1', 'c', 'HDFC', '2025-10-08', 'NEFT CR-RAMAN BOOKS', 2360000, 'f', 'FOR_REVIEW', '2025-10-08')`,
      ).run();
      repo.db.prepare(
        `INSERT INTO vouchers (id, company_id, business_id, kind, number, voucher_date, money_account, total_paise, status, journal_entry_id, created_at)
         VALUES ('v-1', 'c', 'b', 'RECEIPT', 'RV-0007', '2025-10-08', 'HDFC', 100, 'POSTED', 'je', '2025-10-08')`,
      ).run();
      write("BANK_LINE_UNDONE", "bank_statement_line", "line-1");
      write("VOUCHER_CANCELLED", "voucher", "v-1");
      write("settings.today_changed", "app_setting", "today_override", { afterValues: { today: "2025-10-31" } });
      write("import.committed", "import", "customers", { afterValues: { kind: "customers", fileName: "file.csv", created: 12 } });
      write("auth.login_succeeded");
      write("auth.login_failed");
      write("auth.password_changed");
      const summaries = repo.listAuditTimeline({ limit: 50 }).events.map((e) => e.summary);
      expect(summaries).toEqual(expect.arrayContaining([
        "Bank line 08/10/25 NEFT CR-RAMAN BOOKS 23,600.00 undone",
        "Voucher RV-0007 cancelled",
        "Today's date set to 31/10/2025",
        "Imported 12 customers from file.csv",
        "Signed in",
        "Sign-in failed",
        "Password changed",
      ]));
    });

    it("falls back to a plain sentence for an action it does not know", () => {
      write("BANK_LINE_FROBBED", "bank_statement_line");
      expect(repo.listAuditTimeline({ limit: 5 }).events[0]?.summary).toBe("Bank line changed (bank line frobbed)");
    });

    it("reads each kind of record once per page, not once per row", () => {
      repo.db.exec("PRAGMA foreign_keys = OFF");
      for (let i = 0; i < 20; i++) {
        repo.db.prepare("INSERT INTO vouchers (id, company_id, business_id, kind, number, voucher_date, money_account, total_paise, status, journal_entry_id, created_at) VALUES (?, 'c', 'b', 'RECEIPT', ?, '2025-10-08', 'HDFC', 100, 'POSTED', 'je', '2025-10-08')").run(`v-${i}`, `RV-${i}`);
        write("VOUCHER_POSTED", "voucher", `v-${i}`);
      }
      const original = repo.db.prepare.bind(repo.db);
      let voucherReads = 0;
      (repo.db as any).prepare = (sql: string) => { if (/FROM vouchers/.test(sql)) voucherReads++; return original(sql); };
      try {
        const events = repo.listAuditTimeline({ limit: 50 }).events;
        expect(events.filter((e) => /^Voucher RV-\d+ posted$/.test(e.summary))).toHaveLength(20);
      } finally {
        (repo.db as any).prepare = original;
      }
      expect(voucherReads).toBe(1);
    });
  });

  describe("entity types and the What filter", () => {
    it("returns a normalised lower_snake type for every event, derived from the action when none is stored", () => {
      write("credit_note.created");
      write("INVOICE_FINALIZED");
      write("auth.login_succeeded");
      write("invoice.payment_received");
      write("supplier.payment_made");
      write("BANK_LINE_UNDONE");
      write("settings.today_changed");
      write("x", "PURCHASE_BILL");
      write("y", "fair");
      const types = Object.fromEntries(repo.listAuditTimeline({ limit: 50 }).events.map((e) => [e.action, e.entityType]));
      expect(types).toMatchObject({
        "credit_note.created": "credit_note", INVOICE_FINALIZED: "invoice", "auth.login_succeeded": "auth",
        "invoice.payment_received": "payment", "supplier.payment_made": "supplier_payment", BANK_LINE_UNDONE: "bank_line",
        "settings.today_changed": "app_setting", x: "purchase_bill", y: "project",
      });
    });

    it("filters on the normalised type, case-insensitively, including events stored with no type", async () => {
      write("credit_note.created");
      write("credit_note.finalized", "");
      write("invoice.finalized", "INVOICE");
      write("invoice.cancelled", "invoice");
      write("expense.created");
      const ids = async (value: string) => (await call("GET", `/audit-events?entityType=${value}`)).body.events.map((e: any) => e.action).sort();
      expect(await ids("credit_note")).toEqual(["credit_note.created", "credit_note.finalized"]);
      expect(await ids("INVOICE")).toEqual(["invoice.cancelled", "invoice.finalized"]);
      expect(await ids("invoice")).toEqual(await ids("INVOICE"));
      expect(await ids("nothing_like_this")).toEqual([]);
    });

    it("lists the types and actions that exist, with plain labels", async () => {
      write("auth.login_succeeded");
      write("INVOICE_FINALIZED");
      write("credit_note.created");
      const { status, body } = await call("GET", "/audit-events/types");
      expect(status).toBe(200);
      expect(body.entityTypes).toEqual(expect.arrayContaining([
        { value: "auth", label: "Sign-in" }, { value: "credit_note", label: "Credit notes" }, { value: "invoice", label: "Invoices" },
      ]));
      expect(body.actions).toEqual(expect.arrayContaining([
        { value: "auth.login_succeeded", label: "Signed in" }, { value: "credit_note.created", label: "Credit note created" },
      ]));
      expect(body.entityTypes.find((t: any) => t.value === "bank_line")).toBeUndefined();
      expect((await call("GET", "/audit-events/types?bogus=1")).status).toBe(400);
    });
  });

  describe("small additions", () => {
    it("GET /accounts carries cashFlowSection (null until set)", async () => {
      const companyId = (await call("POST", "/companies", { name: "Co" })).body.id;
      const created = await call("POST", "/accounts", { companyId, code: "LOANX", name: "Loan X", type: "LIABILITY" });
      expect(created.status).toBeLessThan(300);
      const before = (await call("GET", `/accounts?companyId=${companyId}`)).body.find((a: any) => a.code === "LOANX");
      expect(before.cashFlowSection).toBeNull();
      expect((await call("PUT", "/chart-accounts/LOANX/cash-flow-section", { section: "FINANCING" })).status).toBe(200);
      const after = (await call("GET", `/accounts?companyId=${companyId}`)).body;
      expect(after.find((a: any) => a.code === "LOANX").cashFlowSection).toBe("FINANCING");
      expect(after.every((a: any) => a.cashFlowSection === null || ["OPERATING", "INVESTING", "FINANCING"].includes(a.cashFlowSection))).toBe(true);
    });

    it("GET /settings/today says when the override was stored", async () => {
      expect((await call("GET", "/settings/today")).body).toMatchObject({ source: "system", setAt: null });
      const put = await call("PUT", "/settings/today", { today: "2026-10-20" });
      expect(put.body.source).toBe("set");
      expect(put.body.setAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
      expect((await call("GET", "/settings/today")).body.setAt).toBe(put.body.setAt);
      await call("PUT", "/settings/today", { today: null });
      expect((await call("GET", "/settings/today")).body.setAt).toBeNull();
    });
  });
});

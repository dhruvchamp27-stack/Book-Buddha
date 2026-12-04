import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AUDIT_TRIGGER_NAMES } from "../database/audit-chain-schema.js";
import {
  AUDIT_FOOTER_BROKEN,
  appendAuditEvent,
  auditFingerprintOf,
  auditFooterLine,
  verifyAuditChain,
} from "../database/audit-log.js";
import { AccountingRepository } from "../database/repository.js";
import { renderReportPdf } from "../import-export/pdf-report.js";
import { BACKUP_DB_FILE, BACKUP_MANIFEST_FILE, createBackup, listBackups } from "./backup.js";

let tmp: string;
let repo: AccountingRepository;

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bb-f1f2-"));
  fs.mkdirSync(path.join(tmp, "live"), { recursive: true });
  repo = new AccountingRepository(path.join(tmp, "live", "book-buddha.db"));
  repo.createCompany({ name: "Co", accountingBasis: "ACCRUAL" });
  appendAuditEvent(repo.db, { action: "test.seed", entityId: "s", occurredAt: "2026-05-01T00:00:00.000Z", actorId: "u" });
});

afterEach(() => {
  try {
    repo.close();
  } catch {
    // already closed
  }
  fs.rmSync(tmp, { recursive: true, force: true });
});

const backupsRoot = (): string => path.join(tmp, "backups");

function headOf(file: string): string {
  const db = new Database(file, { readonly: true, fileMustExist: true });
  try {
    const r = verifyAuditChain(db);
    if (!r.ok) throw new Error("chain broken in test");
    return r.headHash;
  } finally {
    db.close();
  }
}

/** Page text from an uncompressed PDF (same approach as pdf-report.test.ts). */
function pdfPages(pdf: Buffer): string[] {
  const raw = pdf.toString("latin1");
  const hex = (h: string): string => Buffer.from(h, "hex").toString("latin1");
  const pages = raw.split(/\/Type\s*\/Page\b(?!s)/).slice(1);
  const textOf = (chunk: string): string => {
    const runs: string[] = [];
    for (const m of chunk.matchAll(/\[((?:[^\]]*))\]\s*TJ|<([0-9a-fA-F]+)>\s*Tj/g)) {
      if (m[2] !== undefined) runs.push(hex(m[2]));
      else runs.push([...(m[1] ?? "").matchAll(/<([0-9a-fA-F]*)>/g)].map((x) => hex(x[1] ?? "")).join(""));
    }
    return runs.join(" | ");
  };
  return pages.map(textOf);
}

const bigTable = (rows: number) => ({
  columns: ["Name", "Amount"],
  rows: Array.from({ length: rows }, (_, i) => [`Row ${i + 1}`, "10.00"]),
  nonTextColumns: [1],
});

describe("BF-11 backup fingerprint", () => {
  it("manifest headHash equals verifyAuditChain's for that backup file, and lists", async () => {
    const m = await createBackup(repo.db, { backupsRoot: backupsRoot(), scope: "DATABASE_ONLY" });
    const copyHead = headOf(path.join(backupsRoot(), m.id, BACKUP_DB_FILE));
    expect(m.auditFingerprint?.headHash).toBe(copyHead);
    const copy = new Database(path.join(backupsRoot(), m.id, BACKUP_DB_FILE), { readonly: true });
    const count = (copy.prepare("SELECT COUNT(*) AS n FROM audit_events").get() as { n: number }).n;
    copy.close();
    expect(m.auditFingerprint?.eventCount).toBe(count);
    const listed = listBackups(backupsRoot());
    expect(listed[0]?.manifest?.auditFingerprint?.headHash).toBe(copyHead);
  });

  it("an old manifest without the field still lists", async () => {
    const m = await createBackup(repo.db, { backupsRoot: backupsRoot(), scope: "DATABASE_ONLY" });
    const file = path.join(backupsRoot(), m.id, BACKUP_MANIFEST_FILE);
    const json = JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, unknown>;
    delete json["auditFingerprint"];
    fs.writeFileSync(file, JSON.stringify(json, null, 2));
    const listed = listBackups(backupsRoot());
    expect(listed).toHaveLength(1);
    expect(listed[0]?.problem).toBeNull();
    expect(listed[0]?.manifest?.auditFingerprint).toBeUndefined();
  });

  it("the live head moves on after more events, the backup's stays", async () => {
    const m = await createBackup(repo.db, { backupsRoot: backupsRoot(), scope: "DATABASE_ONLY" });
    const before = auditFingerprintOf(repo.db);
    appendAuditEvent(repo.db, { action: "test.more", entityId: "x", occurredAt: "2026-06-01T00:00:00.000Z", actorId: "u" });
    const after = auditFingerprintOf(repo.db);
    expect(after?.headHash).not.toBe(before?.headHash);
    expect(headOf(path.join(backupsRoot(), m.id, BACKUP_DB_FILE))).toBe(m.auditFingerprint?.headHash);
  });

  it("auditFingerprintOf is null for an empty or a broken chain", () => {
    const empty = new Database(":memory:");
    empty.exec("CREATE TABLE audit_events (id INTEGER PRIMARY KEY AUTOINCREMENT, action TEXT, entity_id TEXT, occurred_at TEXT, actor_id TEXT, company_id TEXT, entity_type TEXT, reason TEXT, before_values TEXT, after_values TEXT, prev_hash TEXT, hash TEXT)");
    expect(auditFingerprintOf(empty)).toBeNull();
    empty.close();
    for (const name of AUDIT_TRIGGER_NAMES) repo.db.exec(`DROP TRIGGER IF EXISTS ${name}`);
    repo.db.exec("UPDATE audit_events SET entity_id = 'forged' WHERE id = 1");
    expect(auditFingerprintOf(repo.db)).toBeNull();
  });
});

describe("BF-11 PDF footer", () => {
  it("prints the 16 hex and the count on every page of a 2-page report", async () => {
    const fp = auditFingerprintOf(repo.db);
    if (fp === null) throw new Error("expected events");
    const line = auditFooterLine(repo.db);
    expect(line).toBe(`Audit fingerprint: ${fp.headHash.slice(0, 16)} (${fp.eventCount} ${fp.eventCount === 1 ? "event" : "events"})`);
    const pdf = await renderReportPdf({
      title: "T", companyName: "Co", periodLabel: "As at 2026-06-30", table: bigTable(120), compress: false,
      ...(line === undefined ? {} : { auditFingerprint: line }),
    });
    const pages = pdfPages(pdf);
    expect(pages.length).toBeGreaterThanOrEqual(2);
    for (const text of pages) {
      expect(text).toContain(fp.headHash.slice(0, 16));
      expect(text).toContain(`(${fp.eventCount} ${fp.eventCount === 1 ? "event" : "events"})`);
    }
  });

  it("a broken chain prints the warning instead of a hash", async () => {
    for (const name of AUDIT_TRIGGER_NAMES) repo.db.exec(`DROP TRIGGER IF EXISTS ${name}`);
    repo.db.exec("UPDATE audit_events SET entity_id = 'forged' WHERE id = 1");
    const line = auditFooterLine(repo.db);
    expect(line).toBe(AUDIT_FOOTER_BROKEN);
    const pdf = await renderReportPdf({
      title: "T", companyName: "Co", periodLabel: "x", table: bigTable(3), compress: false, auditFingerprint: line!,
    });
    const text = pdfPages(pdf).join(" ");
    expect(text).toContain("Audit history failed its check");
    expect(text).not.toContain("Audit fingerprint");
  });
});

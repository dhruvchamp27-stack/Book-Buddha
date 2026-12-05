import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { appendAuditEvent, auditActor, auditFingerprintOf, verifyAuditChain } from "../database/audit-log.js";
import { AccountingRepository } from "../database/repository.js";
import { createBackup, runAutomaticBackup } from "./backup.js";

let tmp: string;
let repo: AccountingRepository;

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bb-p9-"));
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

const events = (): Array<{ entity_id: string; actor_id: string | null; entity_type: string | null; after_values: string }> =>
  repo.db.prepare("SELECT entity_id, actor_id, entity_type, after_values FROM audit_events WHERE action = 'backup.created'").all() as never;

describe("P9 taking a backup is audited", () => {
  it("writes one backup.created event, chain verifies, backup fingerprint = live head BEFORE the event", async () => {
    const headBefore = auditFingerprintOf(repo.db);
    const m = await auditActor.run("user-1", () => createBackup(repo.db, { backupsRoot: path.join(tmp, "b"), scope: "DATABASE_ONLY" }));
    const rows = events();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.entity_id).toBe(m.id);
    expect(rows[0]?.actor_id).toBe("user-1");
    expect(rows[0]?.entity_type).toBe("backup");
    const after = JSON.parse(rows[0]?.after_values ?? "{}") as Record<string, unknown>;
    expect(after["kind"]).toBe("MANUAL");
    expect(typeof after["fileName"]).toBe("string");
    expect(after["auditFingerprint"]).toEqual(m.auditFingerprint);
    expect(verifyAuditChain(repo.db).ok).toBe(true);
    expect(m.auditFingerprint).toEqual(headBefore);
    expect(auditFingerprintOf(repo.db)?.headHash).not.toBe(headBefore?.headHash);
  });

  it("an automatic backup records the named actor 'automatic-backup' (never blank)", async () => {
    const r = await runAutomaticBackup(repo.db, { backupsRoot: path.join(tmp, "b") });
    const rows = events();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.entity_id).toBe(r.created?.id);
    expect(rows[0]?.actor_id).toBe("automatic-backup");
  });
});

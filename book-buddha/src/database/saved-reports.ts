/**
 * Slice 9.8c. Saved (custom) reports: a name, the report it belongs to, and the person's display choices kept as
 * opaque JSON. A saved report is a VIEW, not an accounting record, so it may be removed; every create, rename,
 * update and delete is written to the tamper-evident audit log (existing rows are never touched).
 */
import { randomUUID } from "node:crypto";
import { appendAuditEvent } from "./audit-log.js";
import { RepositoryNotFoundError, RepositoryValidationError } from "./errors.js";
import type { AccountingRepository } from "./repository.js";

export interface SavedReport {
  readonly id: string;
  readonly companyId: string;
  readonly name: string;
  readonly reportKey: string;
  readonly choices: Record<string, unknown>;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** A name already used in the company. The API answers 409. */
export class SavedReportConflictError extends Error {
  public readonly statusCode = 409;
  public constructor(message: string) {
    super(message);
    this.name = "SavedReportConflictError";
  }
}

export const SAVED_REPORT_MAX_CHOICES_BYTES = 16 * 1024;

interface Row {
  id: string; company_id: string; name: string; report_key: string; choices_json: string; created_at: string; updated_at: string;
}
const COLUMNS = "id, company_id, name, report_key, choices_json, created_at, updated_at";

const toReport = (row: Row): SavedReport => ({
  id: row.id, companyId: row.company_id, name: row.name, reportKey: row.report_key,
  choices: JSON.parse(row.choices_json) as Record<string, unknown>, createdAt: row.created_at, updatedAt: row.updated_at,
});

function cleanName(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length < 1 || trimmed.length > 80) throw new RepositoryValidationError("A saved report name must be 1 to 80 characters.");
  return trimmed;
}
function cleanKey(key: string): string {
  if (!/^[a-z0-9-]{1,64}$/.test(key)) throw new RepositoryValidationError("The report key must be 1 to 64 characters: lower-case letters, digits and hyphens.");
  return key;
}
function serialiseChoices(choices: unknown): string {
  if (typeof choices !== "object" || choices === null || Array.isArray(choices)) throw new RepositoryValidationError("The choices must be a JSON object.");
  const text = JSON.stringify(choices);
  if (Buffer.byteLength(text, "utf8") > SAVED_REPORT_MAX_CHOICES_BYTES) throw new RepositoryValidationError("The saved choices are too large (16 KB at most).");
  return text;
}

function find(repository: AccountingRepository, id: string): Row {
  const row = repository.db.prepare(`SELECT ${COLUMNS} FROM saved_reports WHERE id = ?`).get(id) as Row | undefined;
  if (row === undefined) throw new RepositoryNotFoundError(`Saved report ${id} was not found.`, id);
  return row;
}

function assertNameFree(repository: AccountingRepository, companyId: string, name: string, exceptId?: string): void {
  const clash = repository.db
    .prepare("SELECT id FROM saved_reports WHERE company_id = ? AND name = ? COLLATE NOCASE AND id <> ?")
    .get(companyId, name, exceptId ?? "") as { id: string } | undefined;
  if (clash !== undefined) throw new SavedReportConflictError(`A saved report called ${name} already exists.`);
}

export function listSavedReports(repository: AccountingRepository, companyId: string): SavedReport[] {
  if (!repository.listCompanies().some((c) => c.id === companyId)) throw new RepositoryValidationError(`Company ${companyId} was not found.`);
  const rows = repository.db
    .prepare(`SELECT ${COLUMNS} FROM saved_reports WHERE company_id = ? ORDER BY name COLLATE NOCASE, id`)
    .all(companyId) as Row[];
  return rows.map(toReport);
}

export function createSavedReport(
  repository: AccountingRepository,
  input: { companyId: string; name: string; reportKey: string; choices: unknown },
): SavedReport {
  if (!repository.listCompanies().some((c) => c.id === input.companyId)) throw new RepositoryValidationError(`Company ${input.companyId} was not found.`);
  const name = cleanName(input.name);
  const reportKey = cleanKey(input.reportKey);
  const choicesJson = serialiseChoices(input.choices);
  const db = repository.db;
  return db.transaction(() => {
    assertNameFree(repository, input.companyId, name);
    const id = randomUUID();
    const now = new Date().toISOString();
    db.prepare(`INSERT INTO saved_reports (${COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?)`).run(id, input.companyId, name, reportKey, choicesJson, now, now);
    appendAuditEvent(db, {
      action: "saved_report.created", entityId: id, entityType: "saved_report", companyId: input.companyId, occurredAt: now,
      afterValues: { name, reportKey },
    });
    return toReport(find(repository, id));
  })();
}

export function updateSavedReport(
  repository: AccountingRepository,
  id: string,
  patch: { name?: string; choices?: unknown },
): SavedReport {
  const before = find(repository, id);
  if (patch.name === undefined && patch.choices === undefined) throw new RepositoryValidationError("Nothing to change: give a name or choices.");
  const name = patch.name === undefined ? before.name : cleanName(patch.name);
  const choicesJson = patch.choices === undefined ? before.choices_json : serialiseChoices(patch.choices);
  const db = repository.db;
  return db.transaction(() => {
    const renamed = name !== before.name;
    const changedChoices = choicesJson !== before.choices_json;
    if (renamed) assertNameFree(repository, before.company_id, name, id);
    if (!renamed && !changedChoices) return toReport(before);
    const now = new Date().toISOString();
    db.prepare("UPDATE saved_reports SET name = ?, choices_json = ?, updated_at = ? WHERE id = ?").run(name, choicesJson, now, id);
    // A rename and a choices overwrite are separate facts; both are written when both happen.
    if (renamed) {
      appendAuditEvent(db, {
        action: "saved_report.renamed", entityId: id, entityType: "saved_report", companyId: before.company_id, occurredAt: now,
        beforeValues: { name: before.name }, afterValues: { name },
      });
    }
    if (changedChoices) {
      appendAuditEvent(db, {
        action: "saved_report.updated", entityId: id, entityType: "saved_report", companyId: before.company_id, occurredAt: now,
        afterValues: { name, reportKey: before.report_key },
      });
    }
    return toReport(find(repository, id));
  })();
}

export function deleteSavedReport(repository: AccountingRepository, id: string): void {
  const before = find(repository, id);
  const db = repository.db;
  db.transaction(() => {
    db.prepare("DELETE FROM saved_reports WHERE id = ?").run(id);
    appendAuditEvent(db, {
      action: "saved_report.deleted", entityId: id, entityType: "saved_report", companyId: before.company_id,
      occurredAt: new Date().toISOString(), beforeValues: { name: before.name, reportKey: before.report_key },
    });
  })();
}

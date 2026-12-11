import type Database from "better-sqlite3";
import { isValidIsoDate } from "../accounting/recurrence.js";
import { RepositoryValidationError } from "./errors.js";

export interface ReportFilter {
  readonly businessId?: string;
  readonly projectId?: string;
  readonly fromDate?: string;
  readonly toDate?: string;
  readonly asAtDate?: string;
}

function assertIsoDate(label: string, value: string): void {
  if (!isValidIsoDate(value)) throw new RepositoryValidationError(`${label} must be a real date written as YYYY-MM-DD.`);
}

/**
 * A report asked for a project that does not exist must say so, not return zero rows (which reads as
 * "no sales at that project"). No project named (undefined) means consolidated and is always fine.
 */
export function assertReportProjectExists(db: Database.Database, projectId: string | undefined): void {
  if (projectId === undefined) return;
  if (typeof projectId !== "string" || projectId.trim() === "") {
    throw new RepositoryValidationError("A project id cannot be empty.");
  }
  if (db.prepare("SELECT 1 FROM projects WHERE id = ?").get(projectId) === undefined) {
    throw new RepositoryValidationError(`Project ${projectId} was not found, so no report can be produced for it.`);
  }
}

/**
 * WHERE clause (alias `je` = journal_entries) for a report filter, with bound parameters.
 * No filter at all yields an empty clause, i.e. consolidated and all dates. Date bounds are inclusive.
 */
export function reportConditions(filter: ReportFilter): { where: string; params: string[] } {
  const conditions: string[] = [];
  const params: string[] = [];
  if (filter.businessId !== undefined) { conditions.push("je.business_id = ?"); params.push(filter.businessId); }
  if (filter.projectId !== undefined) { conditions.push("je.project_id = ?"); params.push(filter.projectId); }
  if (filter.fromDate !== undefined) { assertIsoDate("From date", filter.fromDate); conditions.push("je.entry_date >= ?"); params.push(filter.fromDate); }
  if (filter.toDate !== undefined) { assertIsoDate("To date", filter.toDate); conditions.push("je.entry_date <= ?"); params.push(filter.toDate); }
  if (filter.asAtDate !== undefined) { assertIsoDate("As-at date", filter.asAtDate); conditions.push("je.entry_date <= ?"); params.push(filter.asAtDate); }
  if (filter.fromDate !== undefined && filter.toDate !== undefined && filter.fromDate > filter.toDate) {
    throw new RepositoryValidationError("From date cannot be after the to date.");
  }
  return { where: conditions.length === 0 ? "" : `WHERE ${conditions.join(" AND ")}`, params };
}

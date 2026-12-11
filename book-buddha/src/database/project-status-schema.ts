import type Database from "better-sqlite3";

/**
 * v49 (slice 8.0b, rulings P8-Q2): a project gets a status and a notes field.
 *
 *   status  NOT_STARTED | IN_PROGRESS | COMPLETED | CANCELED   (default IN_PROGRESS)
 *   notes   free text, nullable
 *
 * The old `active` column stays and is kept in step by every writer: active = 1 exactly when the status
 * is NOT_STARTED or IN_PROGRESS. So every existing "inactive project" guard (no new documents on it,
 * hidden from pickers) keeps working unchanged. Backfill: a project that was inactive becomes COMPLETED.
 *
 * ADDITIVE ONLY and IDEMPOTENT: each ALTER is guarded by PRAGMA table_info; the backfill only touches rows
 * in the state the old schema could produce. NOT registered here: `migrations.ts` owns version numbers.
 */
export const PROJECT_STATUSES = ["NOT_STARTED", "IN_PROGRESS", "COMPLETED", "CANCELED"] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export function applyProjectStatusSchema(db: Database.Database): void {
  const cols = db.prepare("PRAGMA table_info(projects)").all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === "status")) {
    db.exec(
      "ALTER TABLE projects ADD COLUMN status TEXT NOT NULL DEFAULT 'IN_PROGRESS' CHECK (status IN ('NOT_STARTED','IN_PROGRESS','COMPLETED','CANCELED'))",
    );
    db.exec("UPDATE projects SET status = 'COMPLETED' WHERE active = 0");
  }
  if (!cols.some((c) => c.name === "notes")) {
    db.exec("ALTER TABLE projects ADD COLUMN notes TEXT");
  }
}

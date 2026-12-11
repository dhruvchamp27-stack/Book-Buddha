import type Database from "better-sqlite3";
import {
  loadAuditLabels, normaliseEntityType, pairsForEntityType, planSummary, renderSummary,
  type AuditEv, type Ref,
} from "./audit-summaries.js";

/**
 * P10-Q1. The audit TIMELINE: a read-only, filtered, paged view of `audit_events` with who / why /
 * before / after and one plain-English sentence per row. It never writes, and it never touches the
 * hash chain: rows are only SELECTed.
 */

export interface AuditTimelineQuery {
  readonly fromDate?: string; // YYYY-MM-DD, inclusive, IST calendar day of occurred_at
  readonly toDate?: string; // YYYY-MM-DD, inclusive
  readonly action?: string; // exact
  readonly entityType?: string;
  readonly entityId?: string;
  readonly companyId?: string;
  readonly order?: "asc" | "desc";
  readonly limit?: number; // 1-200, default 50
  /**
   * Cursor. Newest-first (default): rows with id BELOW this. Oldest-first: rows with id ABOVE it
   * (it is the last id of the previous page either way, so `nextBefore` feeds straight back in).
   */
  readonly before?: number;
}

export interface AuditTimelineEvent {
  readonly id: number;
  readonly occurredAt: string;
  readonly action: string;
  /** Normalised lower_snake_case type, derived from the action when none is stored. Never empty. */
  readonly entityType: string;
  readonly entityId: string;
  readonly actorId: string | null;
  readonly actorName?: string;
  readonly reason: string | null;
  readonly before: Record<string, unknown> | null;
  readonly after: Record<string, unknown> | null;
  readonly summary: string;
}

export interface AuditTimelinePage {
  readonly events: readonly AuditTimelineEvent[];
  readonly nextBefore: number | null;
}

interface Row {
  id: number;
  action: string;
  entity_id: string;
  occurred_at: string;
  actor_id: string | null;
  entity_type: string | null;
  reason: string | null;
  before_values: string | null;
  after_values: string | null;
}

export const DEFAULT_TIMELINE_LIMIT = 50;
export const MAX_TIMELINE_LIMIT = 200;

function parseObject(text: string | null): Record<string, unknown> | null {
  if (text === null) return null;
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function listAuditTimeline(db: Database.Database, query: AuditTimelineQuery): AuditTimelinePage {
  const limit = Math.min(MAX_TIMELINE_LIMIT, Math.max(1, query.limit ?? DEFAULT_TIMELINE_LIMIT));
  const ascending = query.order === "asc";
  const where: string[] = [];
  const params: Array<string | number> = [];
  // The IST calendar day of the stored UTC instant, as every other date in the app is read.
  if (query.fromDate !== undefined) { where.push("date(occurred_at, '+330 minutes') >= ?"); params.push(query.fromDate); }
  if (query.toDate !== undefined) { where.push("date(occurred_at, '+330 minutes') <= ?"); params.push(query.toDate); }
  if (query.action !== undefined) { where.push("action = ?"); params.push(query.action); }
  if (query.entityType !== undefined) {
    // The SAME normalised value the rows carry, case-insensitive, including events stored with no type.
    const wanted = normaliseEntityType("", query.entityType);
    const pairs = pairsForEntityType(db, wanted);
    if (pairs.length === 0) where.push("0 = 1");
    else {
      where.push(`(${pairs.map(() => "(action = ? AND COALESCE(entity_type, '') = ?)").join(" OR ")})`);
      for (const pair of pairs) params.push(pair.action, pair.storedType);
    }
  }
  if (query.entityId !== undefined) { where.push("entity_id = ?"); params.push(query.entityId); }
  if (query.companyId !== undefined) {
    // One company per install (Decision 6, 5 Dec): most writers stamp no company, and the stamp is sealed
    // into the hash chain, so it is never back-filled. An unstamped event belongs to the install's
    // company, but only a company that exists sees it, so an unknown id still gets an empty list.
    where.push("(company_id = ? OR (company_id IS NULL AND EXISTS (SELECT 1 FROM companies WHERE id = ?)))");
    params.push(query.companyId, query.companyId);
  }
  if (query.before !== undefined) { where.push(ascending ? "id > ?" : "id < ?"); params.push(query.before); }

  const rows = db
    .prepare(
      `SELECT id, action, entity_id, occurred_at, actor_id, entity_type, reason, before_values, after_values
         FROM audit_events
         ${where.length === 0 ? "" : `WHERE ${where.join(" AND ")}`}
        ORDER BY id ${ascending ? "ASC" : "DESC"} LIMIT ?`,
    )
    .all(...params, limit + 1) as Row[];
  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;

  // Names: one lookup per kind of record, one for the people, for the whole page.
  const plans = page.map((row) => {
    const ev: AuditEv = {
      action: row.action,
      entityId: row.entity_id,
      entityType: normaliseEntityType(row.action, row.entity_type),
      before: parseObject(row.before_values),
      after: parseObject(row.after_values),
      reason: row.reason,
    };
    return { ev, plan: planSummary(ev) };
  });
  const wanted = new Map<string, Set<string>>();
  for (const { plan } of plans) {
    for (const ref of plan.refs as readonly Ref[]) {
      const ids = wanted.get(ref.source) ?? new Set<string>();
      ids.add(ref.id);
      wanted.set(ref.source, ids);
    }
  }
  const labels = loadAuditLabels(db, wanted);
  const actorIds = [...new Set(page.map((row) => row.actor_id).filter((value): value is string => value !== null))];
  const actorNames = new Map<string, string>();
  if (actorIds.length > 0) {
    try {
      const people = db
        .prepare(`SELECT id, email FROM auth_users WHERE id IN (${actorIds.map(() => "?").join(",")})`)
        .all(...actorIds) as Array<{ id: string; email: string | null }>;
      for (const person of people) if (person.email !== null && person.email !== "") actorNames.set(person.id, person.email);
    } catch {
      // no users table: the stored actor id is all there is.
    }
  }

  const events = page.map((row, index): AuditTimelineEvent => {
    const { ev, plan } = plans[index] as (typeof plans)[number];
    const actorName = row.actor_id === null ? undefined : actorNames.get(row.actor_id);
    return {
      id: row.id,
      occurredAt: row.occurred_at,
      action: row.action,
      entityType: ev.entityType,
      entityId: row.entity_id,
      actorId: row.actor_id,
      ...(actorName === undefined ? {} : { actorName }),
      reason: row.reason,
      before: ev.before,
      after: ev.after,
      summary: renderSummary(plan, labels),
    };
  });
  const last = events[events.length - 1];
  return { events, nextBefore: hasMore && last !== undefined ? last.id : null };
}

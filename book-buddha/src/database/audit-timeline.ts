import type Database from "better-sqlite3";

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
  readonly entityType: string | null;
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

/** What each kind of record is called, and where its number or name lives (one lookup per kind per page). */
const KINDS: Record<string, { label: string; table: string; column: string | readonly string[] }> = {
  invoice: { label: "Invoice", table: "invoices", column: "number" },
  purchase_bill: { label: "Bill", table: "purchase_bills", column: "number" },
  credit_note: { label: "Credit note", table: "credit_notes", column: "number" },
  expense: { label: "Expense", table: "expenses", column: "number" },
  purchase_return: { label: "Purchase return", table: "purchase_returns", column: "number" },
  customer: { label: "Customer", table: "customers", column: "name" },
  supplier: { label: "Supplier", table: "suppliers", column: "name" },
  item: { label: "Item", table: "items", column: "name" },
  project: { label: "Project", table: "projects", column: "name" },
  business: { label: "Business", table: "businesses", column: "name" },
  financial_year: { label: "Financial year", table: "financial_years", column: ["starts_on", "ends_on"] },
  // Kinds with no handy number or name: the label alone reads fine ("Voucher posted").
  voucher: { label: "Voucher", table: "", column: "" },
  internal_transfer: { label: "Transfer", table: "", column: "" },
  quotation: { label: "Quotation", table: "", column: "" },
  recurring_template: { label: "Recurring template", table: "", column: "" },
  payment_mode: { label: "Payment mode", table: "", column: "" },
  bank_account: { label: "Bank account", table: "", column: "" },
  bank_rule: { label: "Bank rule", table: "", column: "" },
  bank_statement: { label: "Bank statement", table: "", column: "" },
  reconciliation: { label: "Reconciliation", table: "", column: "" },
  attachment: { label: "Attachment", table: "", column: "" },
  expense_category: { label: "Expense category", table: "", column: "" },
  account: { label: "Account", table: "", column: "" },
  backup: { label: "Backup", table: "", column: "" },
  import: { label: "Import", table: "", column: "" },
  stock: { label: "Stock", table: "", column: "" },
  auth: { label: "Sign-in", table: "", column: "" },
};

/** entity_type values that differ from the kind key above. */
const ENTITY_TYPE_ALIASES: Record<string, string> = { fair: "project", chart_account: "account", bank_reconciliation: "reconciliation" };

/** Words in an action that read better another way. Anything not listed is just spaced out. */
const VERB_WORDS: Record<string, string> = {
  finalized: "posted",
  finalised: "posted",
  cancelled: "cancelled",
  draft_updated: "draft edited",
  payment_received: "payment received",
  payment_cancelled: "payment cancelled",
  payment_made: "payment made",
  returned_and_refunded: "returned and refunded",
  login_succeeded: "signed in",
  login_failed: "sign-in failed",
  login_blocked_locked: "sign-in blocked (account locked)",
  logout: "signed out",
  password_changed: "password changed",
  password_recovered: "password recovered",
  recovery_code_issued: "recovery code issued",
  account_locked: "account locked",
  admin_created: "administrator created",
};

const KIND_KEYS = Object.keys(KINDS).sort((a, b) => b.length - a.length);
const normalise = (action: string): string => action.toLowerCase().replace(/\./g, "_");

function kindOf(action: string, entityType: string | null): { kind: string; verb: string } | null {
  const a = normalise(action);
  for (const key of KIND_KEYS) {
    if (a === key) return { kind: key, verb: "" };
    if (a.startsWith(`${key}_`)) return { kind: key, verb: a.slice(key.length + 1) };
  }
  // "FAIR_CREATED" and friends are the old name of a project.
  if (a.startsWith("fair_")) return { kind: "project", verb: a.slice(5) };
  const viaType = entityType === null ? undefined : (ENTITY_TYPE_ALIASES[entityType] ?? entityType);
  if (viaType !== undefined && KINDS[viaType] !== undefined) return { kind: viaType, verb: a };
  return null;
}

const sentence = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
const spaced = (text: string): string => text.replace(/_/g, " ").trim();
const titled = (value: unknown): string => (typeof value === "string" ? sentence(spaced(value).toLowerCase()) : "");

function parseObject(text: string | null): Record<string, unknown> | null {
  if (text === null) return null;
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function yearLabel(startsOn: string, endsOn: string): string {
  const startYear = Number(startsOn.slice(0, 4));
  const endYear = Number(endsOn.slice(0, 4));
  if (endYear === startYear + 1 && startsOn.slice(5) !== "01-01") return `${startYear}-${String(endYear).slice(2)}`;
  if (endYear === startYear) return startYear.toString();
  return `${startsOn} to ${endsOn}`;
}

/** One query per kind present on the page. A missing table or column just means no label. */
function loadLabels(db: Database.Database, wanted: Map<string, Set<string>>): Map<string, string> {
  const labels = new Map<string, string>();
  for (const [kind, ids] of wanted) {
    const spec = KINDS[kind];
    if (spec === undefined || spec.table === "" || ids.size === 0) continue;
    const columns = typeof spec.column === "string" ? [spec.column] : [...spec.column];
    const idList = [...ids];
    try {
      const rows = db
        .prepare(`SELECT id, ${columns.join(", ")} FROM ${spec.table} WHERE id IN (${idList.map(() => "?").join(",")})`)
        .all(...idList) as Array<Record<string, unknown>>;
      for (const row of rows) {
        const text = kind === "financial_year"
          ? yearLabel(String(row["starts_on"]), String(row["ends_on"]))
          : String(row[columns[0] as string] ?? "");
        if (text !== "") labels.set(`${kind}:${String(row["id"])}`, text);
      }
    } catch {
      // table or column absent on this database: no label, the sentence still reads.
    }
  }
  return labels;
}

function summarise(
  row: Row,
  after: Record<string, unknown> | null,
  labels: ReadonlyMap<string, string>,
): string {
  const found = kindOf(row.action, row.entity_type);
  if (found === null) return `${spaced(row.entity_type ?? "Record")} ${row.entity_id} — ${row.action}`;
  const { kind, verb } = found;
  if (kind === "auth") return sentence(VERB_WORDS[verb] ?? spaced(verb));
  if (kind === "backup" || kind === "import") return `${KINDS[kind]?.label} ${spaced(verb)}`.trim().replace(/^./, (c) => c.toUpperCase());
  const spec = KINDS[kind] as { label: string };
  const name = labels.get(`${kind}:${row.entity_id}`);
  const subject = name === undefined ? spec.label : `${spec.label} ${name}`;
  if (kind === "project" && verb === "status_changed") {
    const status = titled(after?.["status"]);
    return status === "" ? `${subject} status changed` : `${subject} status changed to ${status}`;
  }
  if (verb === "") return `${subject} changed`;
  const phrase = VERB_WORDS[verb] ?? spaced(verb);
  return `${subject} ${phrase}`;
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
  if (query.entityType !== undefined) { where.push("entity_type = ?"); params.push(query.entityType); }
  if (query.entityId !== undefined) { where.push("entity_id = ?"); params.push(query.entityId); }
  if (query.companyId !== undefined) { where.push("company_id = ?"); params.push(query.companyId); }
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
  const wanted = new Map<string, Set<string>>();
  for (const row of page) {
    const found = kindOf(row.action, row.entity_type);
    if (found === null) continue;
    const ids = wanted.get(found.kind) ?? new Set<string>();
    ids.add(row.entity_id);
    wanted.set(found.kind, ids);
  }
  const labels = loadLabels(db, wanted);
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

  const events = page.map((row): AuditTimelineEvent => {
    const after = parseObject(row.after_values);
    const actorName = row.actor_id === null ? undefined : actorNames.get(row.actor_id);
    return {
      id: row.id,
      occurredAt: row.occurred_at,
      action: row.action,
      entityType: row.entity_type,
      entityId: row.entity_id,
      actorId: row.actor_id,
      ...(actorName === undefined ? {} : { actorName }),
      reason: row.reason,
      before: parseObject(row.before_values),
      after,
      summary: summarise(row, after, labels),
    };
  });
  const last = events[events.length - 1];
  return { events, nextBefore: hasMore && last !== undefined ? last.id : null };
}

import { formatRupees } from "../../../lib/format.js";
import type { BatchItem, MatchSummary, PartyChoice, PartySplitView, QueueEntry } from "./api.js";

/** What the one button in a Pending row does. PAY_PARTY = pay the chosen customer's invoices or supplier's bills (the server picks which). */
export type RowAction = "CHOOSE_BUSINESS" | "MATCH" | "OPEN_MATCHES" | "POST" | "TRANSFER" | "PICK_CATEGORY" | "PAY_PARTY";

/**
 * What the person has decided on one row so far. Lives in page state until the row is posted.
 * `accountCode` holds the category (or, for a rule's TRANSFER, the other money account); it is kept while the row is in
 * match mode so "Categorise instead" and "Use match" can be flipped back and forth without losing either.
 * `party` is a customer or supplier picked in the same picker; it and `accountCode` are never both set. `partyName` is the
 * optional free-text payee for an account posting (a rule fills it; the row panel edits it).
 */
export interface RowDraft {
  mode: "match" | "categorise";
  partyName: string;
  accountCode: string | null;
  party: PartyChoice | null;
}

/**
 * The draft a row starts with. A found match wins over a rule's category (QBO does the same), but the rule's account and
 * payee are still kept in the draft so switching to Categorise shows them. Rules only pre-fill; nothing posts from them.
 */
export function initialDraft(entry: QueueEntry, summary: MatchSummary | undefined): RowDraft {
  const rule = entry.suggestion;
  const hasMatch = summary !== undefined && summary.exactCount > 0 && summary.best !== null;
  return {
    mode: hasMatch ? "match" : "categorise",
    partyName: rule?.partyName ?? "",
    accountCode: rule === null ? null : rule.accountCode,
    party: null,
  };
}

/** The button's job for this row, from what the server knows (entry, summary) and what the person has chosen (draft). */
export function rowAction(entry: QueueEntry, summary: MatchSummary | undefined, draft: RowDraft, businessCount: number): RowAction {
  if (entry.line.businessId === null && businessCount > 1) return "CHOOSE_BUSINESS";
  if (draft.mode === "match" && summary !== undefined && summary.best !== null) {
    if (summary.exactCount > 1) return "OPEN_MATCHES";
    if (summary.exactCount === 1) return "MATCH";
  }
  if (draft.party !== null) return "PAY_PARTY";
  const rule = entry.suggestion;
  if (rule !== null && rule.action === "TRANSFER" && draft.accountCode === rule.accountCode) return "TRANSFER";
  return draft.accountCode === null || draft.accountCode === "" ? "PICK_CATEGORY" : "POST";
}

/**
 * The request a ready row (action MATCH, POST or TRANSFER) sends, as a batch item. The row button and "Post selected" both
 * build their call from this, so they can never disagree. Null when the row is not ready. Only |amount| is taken here.
 * PAY_PARTY is ready only once the server's party split is ok; its documents and amounts are sent exactly as the server gave them.
 */
export function rowItem(entry: QueueEntry, summary: MatchSummary | undefined, draft: RowDraft, action: RowAction, split?: PartySplitView): BatchItem | null {
  const lineId = entry.line.id;
  const best = summary?.best ?? null;
  if (action === "PAY_PARTY") {
    if (split === undefined || split === "loading" || !split.ok) return null;
    return { lineId, kind: "match", documents: split.documents.map((d) => ({ kind: d.kind, id: d.id, amountPaise: d.amountPaise })) };
  }
  if (action === "MATCH" && best !== null) {
    return best.kind === "DOCUMENT"
      ? { lineId, kind: "match", documents: [{ kind: best.document.kind, id: best.document.id, amountPaise: best.document.outstandingPaise }] }
      : { lineId, kind: "match", journalLineIds: [best.posted.journalLineId] };
  }
  if (action === "POST" && draft.accountCode !== null) {
    const party = draft.partyName.trim();
    return { lineId, kind: "add", splits: [{ accountCode: draft.accountCode, amountPaise: Math.abs(entry.line.amountPaise) }], ...(party !== "" ? { partyName: party } : {}) };
  }
  if (action === "TRANSFER" && draft.accountCode !== null) return { lineId, kind: "transfer", otherAccountCode: draft.accountCode };
  return null;
}

/** Why a row cannot be ticked into a batch (null = it can: MATCH, POST, TRANSFER, or PAY_PARTY with an ok split). */
export function tickBlockedReason(action: RowAction, split?: PartySplitView): string | null {
  switch (action) {
    case "PAY_PARTY":
      if (split === undefined || split === "loading") return "Working out the invoices…";
      return split.ok ? null : split.message;
    case "CHOOSE_BUSINESS": return "Choose a business first";
    case "PICK_CATEGORY": return "Pick a category first";
    case "OPEN_MATCHES": return "Pick one of the matches first";
    default: return null;
  }
}

/** "Pays INV-001 (13,600.00), INV-004 (10,000.00)": the server's documents and amounts, only formatted here. "" until the split is ok. */
export function paysText(split: PartySplitView | undefined): string {
  if (split === undefined || split === "loading" || !split.ok) return "";
  return `Pays ${split.documents.map((d) => `${d.number} (${formatRupees(d.amountPaise)})`).join(", ")}`;
}

/** "Match · INV-001 · Raman Books" for a document, "Match · Already in your books" for a posted entry; "" when nothing was found. */
export function matchLabel(summary: MatchSummary | undefined): string {
  const best = summary?.best ?? null;
  if (best === null) return "";
  return best.kind === "DOCUMENT" ? `Match · ${best.document.number} · ${best.document.partyName}` : "Match · Already in your books";
}

export interface CategoryGroup<T> { label: string; items: T[] }
const GROUPS: { type: string; label: string }[] = [
  { type: "EXPENSE", label: "Expenses" },
  { type: "INCOME", label: "Income" },
  { type: "ASSET", label: "Assets" },
  { type: "LIABILITY", label: "Liabilities" },
  { type: "EQUITY", label: "Equity" },
];

/** Category choices grouped by account type. Money out lists Expenses first, money in lists Income first; empty groups are dropped, unknown types go last. */
export function groupByType<T extends { type: string }>(accounts: T[], moneyOut: boolean): CategoryGroup<T>[] {
  const first = moneyOut ? "EXPENSE" : "INCOME";
  const order = [...GROUPS].sort((a, b) => (a.type === first ? -1 : b.type === first ? 1 : 0));
  const known = new Set(order.map((g) => g.type));
  const out: CategoryGroup<T>[] = order.map((g) => ({ label: g.label, items: accounts.filter((a) => a.type === g.type) }));
  out.push({ label: "Other", items: accounts.filter((a) => !known.has(a.type)) });
  return out.filter((g) => g.items.length > 0);
}

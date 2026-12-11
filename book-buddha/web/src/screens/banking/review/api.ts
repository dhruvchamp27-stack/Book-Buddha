import { keepPreviousData, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiGet, apiPatch, apiPost } from "../../../lib/api.js";
import { useDebounced } from "../../invoices/editor/editor-api.js";

export type LineStatus = "FOR_REVIEW" | "ADDED" | "MATCHED" | "TRANSFERRED" | "EXCLUDED";
export type LinkKind = "VOUCHER" | "PAYMENT" | "SUPPLIER_PAYMENT" | "INTERNAL_TRANSFER" | "EXISTING";
export type Tab = "review" | "posted" | "excluded";

/** One imported bank line, as GET /bank-feed/lines sends it. `amountPaise` is + money in, - money out. */
export interface StatementLine {
  id: string;
  companyId: string;
  accountCode: string;
  txnDate: string;
  description: string;
  reference: string | null;
  amountPaise: number;
  businessId: string | null;
  projectId: string | null;
  status: LineStatus;
  createdAt?: string;
  rowNumber?: number | null;
}

export interface LineLink {
  lineId: string;
  journalLineId: number;
  journalEntryId: string;
  linkKind: LinkKind;
  documentId: string | null;
  /** true = the feed posted it (Undo cancels it with a reversal); false = link only (Undo just unlinks). */
  postedByFeed: boolean;
}

/** A bank rule's proposal. Pre-fill only: nothing posts from it. */
export interface Suggestion {
  ruleId: string;
  ruleName: string;
  action: "ADD" | "TRANSFER";
  accountCode: string;
  businessId: string | null;
  projectId: string | null;
  partyName: string | null;
  memo: string | null;
}

export interface QueueEntry {
  line: StatementLine;
  links: LineLink[];
  suggestion: Suggestion | null;
}

export interface WillPostLine {
  account: string;
  accountName: string;
  debitPaise: number;
  creditPaise: number;
}
export interface WillPostEntry {
  description: string;
  entryDate: string;
  lines: WillPostLine[];
}

/** The answer to a `confirm: false` call: what would post, plus (add and match to documents) the server's figures. */
export interface PreviewReply {
  confirmed: false;
  willPost: WillPostEntry[];
  backdated?: boolean;
  message?: string;
  balanced?: boolean;
  bankAmountPaise?: number;
  allocatedPaise?: number;
  /** bank amount minus allocated: above 0 still to split, below 0 too much. */
  differencePaise?: number;
}
export interface ConfirmedReply {
  confirmed: true;
  line: StatementLine;
  links: LineLink[];
}
export type ReviewReply = PreviewReply | ConfirmedReply;

export interface DocumentMatch {
  kind: "INVOICE" | "BILL";
  id: string;
  number: string;
  partyName: string;
  date: string;
  businessId: string;
  businessName: string;
  outstandingPaise: number;
}
export interface PostedMatch {
  journalLineId: number;
  journalEntryId: string;
  entryDate: string;
  description: string;
  sourceType: string;
  businessId: string;
  amountPaise: number;
}
export interface Matches {
  documents: DocumentMatch[];
  postedLines: PostedMatch[];
}

/** One pending line's match picture, from GET /bank-feed/match-summary. `exactCount` = documents or posted entries equal to the line amount. */
export interface MatchSummary {
  lineId: string;
  exactCount: number;
  best: { kind: "DOCUMENT"; document: DocumentMatch } | { kind: "POSTED"; posted: PostedMatch } | null;
}

export interface Split {
  accountCode: string;
  amountPaise: number;
  description?: string;
}
export interface AddBody {
  splits: Split[];
  partyName?: string;
  narration?: string;
}
export interface MatchDocBody {
  documents: { kind: "INVOICE" | "BILL"; id: string; amountPaise: number }[];
}

const LINES = "bank-feed-lines";
const MATCH_SUMMARY = "bank-feed-match-summary";
const LINE_STATUSES: Record<Tab, LineStatus[]> = { review: ["FOR_REVIEW"], posted: ["ADDED", "MATCHED", "TRANSFERRED"], excluded: ["EXCLUDED"] };
/** The last part of the query key. "FOR_REVIEW" is shared with the bank accounts home (same stored shape). */
const TAB_KEY: Record<Tab, string> = { review: "FOR_REVIEW", posted: "POSTED", excluded: "EXCLUDED" };

/** The lines of one tab. Posted = Added + Matched + Transferred, loaded by status and put in date order. The server has no filter or paging. */
export function useReviewLines(companyId: string | null, code: string, tab: Tab, enabled = true) {
  return useQuery({
    queryKey: [LINES, companyId, code, TAB_KEY[tab]],
    queryFn: async (): Promise<{ lines: QueueEntry[] }> => {
      const replies = await Promise.all(
        LINE_STATUSES[tab].map((status) =>
          apiGet<{ lines: QueueEntry[] }>("/bank-feed/lines", { companyId: companyId ?? undefined, accountCode: code, status }),
        ),
      );
      const all = replies.flatMap((r) => (Array.isArray(r?.lines) ? r.lines : []));
      if (replies.length > 1) all.sort((a, b) => a.line.txnDate.localeCompare(b.line.txnDate) || a.line.id.localeCompare(b.line.id));
      return { lines: all };
    },
    select: (d): QueueEntry[] => (Array.isArray(d?.lines) ? d.lines : []),
    enabled: enabled && companyId !== null && code !== "",
  });
}

export function useMatches(lineId: string, enabled: boolean) {
  return useQuery({
    queryKey: ["bank-feed-matches", lineId],
    queryFn: () => apiGet<Matches>(`/bank-feed/lines/${encodeURIComponent(lineId)}/matches`),
    select: (d): Matches => ({
      documents: Array.isArray(d?.documents) ? d.documents : [],
      postedLines: Array.isArray(d?.postedLines) ? d.postedLines : [],
    }),
    enabled,
    retry: false,
    gcTime: 0,
  });
}

/** Match picture for every pending line of one account, in one call (not one call per line). */
export function useMatchSummary(companyId: string | null, code: string, enabled = true) {
  return useQuery({
    queryKey: [MATCH_SUMMARY, companyId, code],
    queryFn: () => apiGet<{ lines: MatchSummary[] }>("/bank-feed/match-summary", { companyId: companyId ?? undefined, accountCode: code }),
    select: (d): MatchSummary[] => (Array.isArray(d?.lines) ? d.lines : []),
    enabled: enabled && companyId !== null && code !== "",
    retry: false,
  });
}

export type PartyKind = "CUSTOMER" | "SUPPLIER";
export interface PartyChoice { kind: PartyKind; id: string }
export interface PartySplitDocument { kind: "INVOICE" | "BILL"; id: string; number: string; date: string; amountPaise: number; outstandingPaise: number }
/** GET /bank-feed/lines/:id/party-split. ok = the server worked out which documents this bank line pays; not ok = why it cannot. */
export type PartySplit =
  | { ok: true; partyName: string; owedPaise: number; documents: PartySplitDocument[] }
  | { ok: false; reason: "OVER_PAYMENT" | "NOTHING_OWED" | "WRONG_DIRECTION" | "CHOOSE_BUSINESS"; partyName: string; owedPaise: number; message: string };
/** What a row knows about its chosen customer or supplier: still loading, or the server's answer. */
export type PartySplitView = "loading" | PartySplit;

const PARTY_SPLIT = "bank-feed-party-split";

/** One party-split query per row that has a customer or supplier chosen, keyed on line + kind + party. The server does all the maths. */
export function usePartySplits(rows: { lineId: string; party: PartyChoice }[]): Map<string, PartySplitView> {
  const results = useQueries({
    queries: rows.map((r) => ({
      queryKey: [PARTY_SPLIT, r.lineId, r.party.kind, r.party.id],
      queryFn: async (): Promise<PartySplit> => {
        try {
          return await apiGet<PartySplit>(`/bank-feed/lines/${encodeURIComponent(r.lineId)}/party-split`, { kind: r.party.kind, partyId: r.party.id });
        } catch {
          return { ok: false, reason: "NOTHING_OWED", partyName: "", owedPaise: 0, message: "Could not work out the invoices just now. Try again, or pick an account." };
        }
      },
      retry: false,
      gcTime: 0,
    })),
  });
  const map = new Map<string, PartySplitView>();
  rows.forEach((r, i) => {
    const data = results[i]?.data;
    map.set(r.lineId, data === undefined ? "loading" : data);
  });
  return map;
}

/** After a post, undo, exclude or business change: the lines, the account cards, the register and reconciliation all refresh. */
export function useRefreshAfterChange(companyId: string | null, code: string): () => Promise<void> {
  const qc = useQueryClient();
  return async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: [LINES, companyId, code] }),
      qc.invalidateQueries({ queryKey: ["bank-accounts", companyId] }),
      qc.invalidateQueries({ queryKey: ["bank-register"] }),
      qc.invalidateQueries({ queryKey: ["reconciliations", companyId, code] }),
      qc.invalidateQueries({ queryKey: ["bank-feed-matches"] }),
      qc.invalidateQueries({ queryKey: [MATCH_SUMMARY, companyId, code] }),
      // Another row's "Pays …" proposal depends on what is still owed, which this change may have moved.
      qc.invalidateQueries({ queryKey: [PARTY_SPLIT] }),
    ]);
  };
}

const lineUrl = (id: string): string => `/bank-feed/lines/${encodeURIComponent(id)}`;

export const patchLine = (id: string, body: { businessId?: string | null; projectId?: string | null }) =>
  apiPatch<{ line: StatementLine }>(lineUrl(id), body);
export const postAdd = (id: string, body: AddBody & { confirm: boolean; confirmBackdatedMonth?: boolean }) =>
  apiPost<ReviewReply>(`${lineUrl(id)}/add`, body);
export const postTransfer = (id: string, body: { otherAccountCode: string; confirm: boolean; confirmBackdatedMonth?: boolean }) =>
  apiPost<ReviewReply>(`${lineUrl(id)}/transfer`, body);
export const postMatch = (
  id: string,
  body: (MatchDocBody | { journalLineIds: number[] }) & { confirm: boolean; confirmBackdatedMonth?: boolean },
) => apiPost<ReviewReply>(`${lineUrl(id)}/match`, body);
export const postExclude = (id: string, body: { reason?: string }) => apiPost<ReviewReply>(`${lineUrl(id)}/exclude`, body);
export const postUndo = (id: string, body: { reason?: string; confirm: boolean }) => apiPost<ReviewReply>(`${lineUrl(id)}/undo`, body);

/** One line of POST /bank-feed/batch. The same shapes the single-line routes take, plus the line's id and kind. */
export type BatchItem =
  | { lineId: string; kind: "add"; splits: Split[]; partyName?: string; narration?: string }
  | { lineId: string; kind: "match"; documents?: { kind: "INVOICE" | "BILL"; id: string; amountPaise: number }[]; journalLineIds?: number[] }
  | { lineId: string; kind: "transfer"; otherAccountCode: string }
  | { lineId: string; kind: "exclude"; reason?: string };

export interface BatchPreviewRow {
  lineId: string;
  willPost: WillPostEntry[];
  backdated?: boolean;
  message?: string;
}
export type BatchReply = { confirmed: false; results: BatchPreviewRow[] } | { confirmed: true; lineIds: string[] };

/** Post or exclude several lines in one all-or-nothing call (at most 200). confirm:false only asks what would post. */
export const postBatch = (body: { items: BatchItem[]; confirm: boolean; confirmBackdatedMonth?: boolean }) =>
  apiPost<BatchReply>("/bank-feed/batch", body);

/**
 * The server's live figures for a split or a match (POST add / match with confirm:false, after a 300 ms pause in typing).
 * Nothing is added up in the browser: `allocatedPaise`, `differencePaise` and `balanced` all come from the reply.
 * `fresh` is true only when the reply is for exactly what is on screen now.
 */
export function useLivePreview(route: "add" | "match", lineId: string, body: object | null) {
  const key = body === null ? null : JSON.stringify(body);
  const debounced = useDebounced(key, 300);
  const q = useQuery({
    queryKey: ["bank-review-preview", route, lineId, debounced],
    queryFn: () => apiPost<ReviewReply>(`${lineUrl(lineId)}/${route}`, { ...(JSON.parse(debounced ?? "{}") as object), confirm: false }),
    enabled: debounced !== null,
    placeholderData: keepPreviousData,
    retry: false,
    gcTime: 0,
  });
  const reply = key !== null && q.data !== undefined && !q.data.confirmed ? q.data : null;
  const fresh = key !== null && key === debounced && !q.isFetching && !q.isPlaceholderData;
  const error = key !== null && key === debounced && q.isError && q.error instanceof Error ? q.error.message : null;
  return { reply, fresh, error, loading: key !== null && !fresh && error === null };
}

export const errorText = (e: unknown): string => (e instanceof Error && e.message !== "" ? e.message : "Something went wrong. Try again.");

/**
 * Voucher and transfer numbers (PV-001, ...), so a Posted row and the Undo sentence can name what was posted.
 * Best effort: if a list cannot be read the screen simply says "voucher" or "transfer".
 */
export function useDocumentNumbers(companyId: string | null, needVouchers: boolean, needTransfers: boolean): Map<string, string> {
  const vouchers = useQuery({
    queryKey: ["vouchers", companyId],
    queryFn: () => apiGet<{ id: string; number: string }[]>("/vouchers", { companyId: companyId ?? undefined }),
    enabled: companyId !== null && needVouchers,
    retry: false,
  });
  const transfers = useQuery({
    queryKey: ["internal-transfers", companyId],
    queryFn: () => apiGet<{ id: string; number: string }[]>("/internal-transfers", { companyId: companyId ?? undefined }),
    enabled: companyId !== null && needTransfers,
    retry: false,
  });
  const map = new Map<string, string>();
  for (const v of Array.isArray(vouchers.data) ? vouchers.data : []) map.set(`VOUCHER:${v.id}`, v.number);
  for (const t of Array.isArray(transfers.data) ? transfers.data : []) map.set(`INTERNAL_TRANSFER:${t.id}`, t.number);
  return map;
}

export interface Result { label: string; to: string | null }

/** What a posted line became: one entry per document, with where to open it (voucher and transfer have view pages). */
export function resultsOf(links: LineLink[], code: string, numbers: Map<string, string>): Result[] {
  const out: Result[] = [];
  const seen = new Set<string>();
  for (const l of links) {
    const key = `${l.linkKind}:${l.documentId ?? l.journalEntryId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const n = l.documentId === null ? undefined : numbers.get(`${l.linkKind}:${l.documentId}`);
    const id = l.documentId === null ? "" : encodeURIComponent(l.documentId);
    switch (l.linkKind) {
      case "VOUCHER":
        out.push({ label: n === undefined ? "Voucher" : `Voucher ${n}`, to: id === "" ? null : `/banking/vouchers/${id}` });
        break;
      case "INTERNAL_TRANSFER":
        out.push({ label: n === undefined ? "Transfer" : `Transfer ${n}`, to: id === "" ? null : `/banking/transfers/${id}` });
        break;
      case "PAYMENT":
        out.push({ label: "Customer payment", to: "/payments" });
        break;
      case "SUPPLIER_PAYMENT":
        out.push({ label: "Supplier payment", to: "/supplier-payments" });
        break;
      default:
        out.push({ label: "Entry already in your books", to: `/banking/${encodeURIComponent(code)}/register` });
    }
  }
  return out;
}

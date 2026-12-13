import { Fragment, useMemo, useRef, useState, type MouseEvent, type ReactElement } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { MoneyText } from "@/components/ui/money-text";
import { usePostingConfirm } from "@/components/ui/posting-confirm";
import { Select } from "@/components/ui/select";
import { FOCUS_RING } from "../../../app/BusinessSwitcher.js";
import { formatDateShort } from "../../../lib/date-entry.js";
import type { PostingFlags } from "../../../lib/posting.js";
import type { ChartAccount } from "../../opening/api.js";
import { useCustomers } from "../../customers/api.js";
import { useSuppliers } from "../../suppliers/api.js";
import { errorText, postAdd, postBatch, postMatch, postTransfer, postUndo, useMatchSummary, usePartySplits, type BatchItem, type BatchPreviewRow, type MatchSummary, type QueueEntry } from "./api.js";
import { BatchBar } from "./BatchBar.js";
import { BatchConfirmDialog, ExcludeConfirmDialog, type BatchLineView } from "./BatchConfirmDialog.js";
import { groupByType, initialDraft, matchLabel, paysText, rowAction, rowItem, tickBlockedReason, type RowAction, type RowDraft } from "./row-draft.js";

/**
 * Column widths (px), table-fixed. Content area = window - 240 sidebar - 2 x 32 padding = 719 at 1024, 959 at 1280.
 *   Tick 36 + Date 72 + Money out 100 + Money in 100 + Action 128 = 436 always.
 *   1280 and up: Picker (customer, supplier or account) 220 -> 656, Bank text gets 959 - 656 = 303.
 *   Below 1280: Picker 176 -> 612, Bank text gets 719 - 612 = 107.
 * There is no Payee column: the picker names the customer or supplier, and a free-text payee for an account is typed in the row panel.
 * Bank text takes whatever is left (no width on its <col>), so the table is never wider than its box: no sideways scroll.
 */
const W = { tick: 36, date: 72, money: 100, action: 128, pickerWide: 220, pickerNarrow: 176 } as const;
/** QBO-style grid: a thin line between columns (the last column has none). */
const CELL_LINE = "border-r border-border";

const UNDO_REASON = "Undone right after posting";
const TOAST_MS = 8000;
const LINK = `rounded-sm text-small text-primary hover:underline ${FOCUS_RING}`;

const WORD: Record<RowAction, (s: MatchSummary | undefined) => string> = {
  CHOOSE_BUSINESS: () => "Choose business",
  MATCH: () => "Match",
  OPEN_MATCHES: (s) => `${s?.exactCount ?? 2} matches`,
  POST: () => "Post",
  TRANSFER: () => "Transfer",
  PICK_CATEGORY: () => "Post",
  PAY_PARTY: () => "Post",
};

/** Do not treat a click on a control inside the row as a click on the row. */
function onControl(ev: MouseEvent): boolean {
  return (ev.target as HTMLElement).closest("button, input, select, a, label, [role='option']") !== null;
}

/**
 * The Pending table: one row per bank line, with the decision in the row (payee, category or match, one button).
 * Clicking the row itself opens the line panel for split, other matches, transfer, exclude, business and rule.
 * The button posts at once (no dialog); a toast offers Undo for 8 seconds. A back-dated month still asks first.
 * Drafts live here, per line, until the line is posted. Money figures come from the server; only |amount| is taken here.
 */
export function ReviewTable(props: {
  entries: QueueEntry[];
  companyId: string | null;
  code: string;
  wide: boolean;
  businessCount: number;
  categories: ChartAccount[];
  nameOf: (code: string) => string;
  openId: string | null;
  onToggle: (lineId: string) => void;
  /** The panel for one row. `opts` carries what the row already decided, so the panel starts from it. */
  renderPanel: (entry: QueueEntry, opts: { initialMode?: "match" | "categorise"; draft: { partyName: string; accountCode: string | null } }) => ReactElement;
  /** After a row posted or was undone: refresh the lists, counts and cards. */
  afterChange: () => Promise<void>;
}): ReactElement {
  const { entries, wide, categories } = props;
  const summaries = useMatchSummary(props.companyId, props.code).data;
  const customers = useCustomers(props.companyId).data;
  const suppliers = useSuppliers(props.companyId).data;
  const flags = usePostingConfirm();
  const [edits, setEdits] = useState<Record<string, Partial<RowDraft>>>({});
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const inFlight = useRef<Set<string>>(new Set());
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [batch, setBatch] = useState<{ items: BatchItem[]; results: BatchPreviewRow[]; lines: BatchLineView[] } | null>(null);
  const [excludeAsk, setExcludeAsk] = useState(false);
  const [batchBusy, setBatchBusy] = useState(false);
  const [batchError, setBatchError] = useState<string | null>(null);
  const [barError, setBarError] = useState<string | null>(null);

  const byLine = useMemo(() => new Map((summaries ?? []).map((s) => [s.lineId, s])), [summaries]);
  const customerOptions = useMemo(
    () => (Array.isArray(customers) ? customers : []).filter((c) => c.active).sort((a, b) => a.name.localeCompare(b.name)),
    [customers],
  );
  const supplierOptions = useMemo(
    () => (Array.isArray(suppliers) ? suppliers : []).filter((s) => s.active).sort((a, b) => a.name.localeCompare(b.name)),
    [suppliers],
  );

  const draftOf = (e: QueueEntry): RowDraft => ({ ...initialDraft(e, byLine.get(e.line.id)), ...edits[e.line.id] });
  // One server question per row that has a customer or supplier chosen: which documents does this bank line pay?
  const splits = usePartySplits(
    entries.flatMap((e) => {
      const party = draftOf(e).party;
      return party === null ? [] : [{ lineId: e.line.id, party }];
    }),
  );
  const edit = (id: string, patch: Partial<RowDraft>): void => setEdits((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));
  const setError = (id: string, message: string | null): void =>
    setErrors((prev) => {
      const next = { ...prev };
      if (message === null) delete next[id];
      else next[id] = message;
      return next;
    });

  const undo = async (id: string): Promise<void> => {
    try {
      await postUndo(id, { confirm: true, reason: UNDO_REASON });
      await props.afterChange();
      toast.success("Line back in Pending");
    } catch (err) {
      toast.error(errorText(err));
    }
  };

  const decide = async (e: QueueEntry, action: RowAction): Promise<void> => {
    const id = e.line.id;
    if (action === "CHOOSE_BUSINESS" || action === "OPEN_MATCHES") {
      if (props.openId !== id) props.onToggle(id);
      return;
    }
    if (inFlight.current.has(id)) return;
    const item = rowItem(e, byLine.get(id), draftOf(e), action, splits.get(id));
    if (item === null) return;
    const backdated = (f: PostingFlags): { confirmBackdatedMonth?: boolean } => (f.confirmBackdatedMonth === true ? { confirmBackdatedMonth: true } : {});
    const send = (f: PostingFlags): Promise<unknown> => {
      switch (item.kind) {
        case "add":
          return postAdd(id, { splits: item.splits, ...(item.partyName !== undefined ? { partyName: item.partyName } : {}), confirm: true, ...backdated(f) });
        case "match":
          return postMatch(id, { ...(item.documents !== undefined ? { documents: item.documents } : { journalLineIds: item.journalLineIds ?? [] }), confirm: true, ...backdated(f) });
        case "transfer":
          return postTransfer(id, { otherAccountCode: item.otherAccountCode, confirm: true, ...backdated(f) });
        default:
          return Promise.resolve();
      }
    };

    inFlight.current.add(id);
    setBusy(new Set(inFlight.current));
    setError(id, null);
    try {
      const reply = await flags.run((f) => send(f));
      if (reply === undefined) return; // the person chose "Go back" on the back-dated question
      setEdits((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      toggleTick(id, false);
      toast.success(item.kind === "match" ? "Matched" : "Posted", { duration: TOAST_MS, action: { label: "Undo", onClick: () => void undo(id) } });
      await props.afterChange();
    } catch (err) {
      setError(id, errorText(err));
    } finally {
      inFlight.current.delete(id);
      setBusy(new Set(inFlight.current));
    }
  };

  // A row is READY (can be ticked into a batch) when its button would Match, Post or Transfer. A row that stops being ready drops out.
  const ready = new Map<string, BatchItem>();
  for (const e of entries) {
    const item = rowItem(e, byLine.get(e.line.id), draftOf(e), rowAction(e, byLine.get(e.line.id), draftOf(e), props.businessCount), splits.get(e.line.id));
    if (item !== null) ready.set(e.line.id, item);
  }
  const selected = entries.filter((e) => ticked.has(e.line.id) && ready.has(e.line.id));
  const allTicked = ready.size > 0 && selected.length === ready.size;
  const toggleTick = (id: string, on: boolean): void =>
    setTicked((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  const clearTicks = (): void => setTicked(new Set());

  const becomes = (e: QueueEntry, item: BatchItem): string => {
    if (item.kind === "add") return props.nameOf(item.splits[0]?.accountCode ?? "");
    if (item.kind === "transfer") return `Transfer to ${props.nameOf(item.otherAccountCode)}`;
    if (item.kind === "match" && draftOf(e).party !== null) return paysText(splits.get(e.line.id));
    return item.kind === "match" ? matchLabel(byLine.get(e.line.id)) : "Exclude";
  };

  const afterBatch = async (ids: string[]): Promise<void> => {
    setEdits((prev) => {
      const next = { ...prev };
      for (const id of ids) delete next[id];
      return next;
    });
    clearTicks();
    await props.afterChange();
  };

  const postSelected = async (): Promise<void> => {
    const items = selected.map((e) => ready.get(e.line.id)).filter((i): i is BatchItem => i !== undefined);
    if (items.length === 0) return;
    setBarError(null);
    setBatchBusy(true);
    try {
      const reply = await postBatch({ items, confirm: false });
      if (reply.confirmed) {
        await afterBatch(reply.lineIds);
        return;
      }
      const lines = selected.map((e, i) => ({ lineId: e.line.id, txnDate: e.line.txnDate, description: e.line.description, becomes: becomes(e, items[i] as BatchItem), amountPaise: e.line.amountPaise }));
      setBatchError(null);
      setBatch({ items, results: reply.results, lines });
    } catch (err) {
      setBarError(errorText(err));
    } finally {
      setBatchBusy(false);
    }
  };

  const confirmBatch = async (): Promise<void> => {
    if (batch === null) return;
    const backdated = batch.results.some((r) => r.backdated === true);
    setBatchBusy(true);
    setBatchError(null);
    try {
      const reply = await postBatch({ items: batch.items, confirm: true, ...(backdated ? { confirmBackdatedMonth: true } : {}) });
      const ids = reply.confirmed ? reply.lineIds : [];
      setBatch(null);
      toast.success(`Posted ${ids.length} ${ids.length === 1 ? "line" : "lines"}`);
      await afterBatch(ids);
    } catch (err) {
      setBatchError(errorText(err));
    } finally {
      setBatchBusy(false);
    }
  };

  const excludeSelected = async (): Promise<void> => {
    const items: BatchItem[] = selected.map((e) => ({ lineId: e.line.id, kind: "exclude" }));
    setBatchBusy(true);
    setBatchError(null);
    try {
      const reply = await postBatch({ items, confirm: true });
      const ids = reply.confirmed ? reply.lineIds : [];
      setExcludeAsk(false);
      toast.success(`Excluded ${ids.length} ${ids.length === 1 ? "line" : "lines"}`);
      await afterBatch(ids);
    } catch (err) {
      setBatchError(errorText(err));
    } finally {
      setBatchBusy(false);
    }
  };

  const pickerW = wide ? W.pickerWide : W.pickerNarrow;
  const cols = 7;

  return (
    <>
      {selected.length > 0 && (
        <BatchBar
          count={selected.length}
          busy={batchBusy}
          onPost={() => void postSelected()}
          onExclude={() => { setBatchError(null); setExcludeAsk(true); }}
          onClear={clearTicks}
        />
      )}
      {barError !== null && <p role="alert" className="border-b border-border px-ds-3 py-ds-2 text-small text-danger">{barError}</p>}
      <table className="w-full table-fixed border-collapse text-body">
        <caption className="sr-only">Bank lines waiting for review, oldest first</caption>
        <colgroup>
          <col style={{ width: W.tick }} />
          <col style={{ width: W.date }} />
          <col />
          <col style={{ width: pickerW }} />
          <col style={{ width: W.money }} />
          <col style={{ width: W.money }} />
          <col style={{ width: W.action }} />
        </colgroup>
        <thead>
          <tr className="h-9 border-b border-border bg-surface-sunken text-left text-small text-text-muted">
            <th scope="col" className={`px-ds-2 font-normal ${CELL_LINE}`}>
              <span className="sr-only">Select</span>
              <Checkbox
                aria-label="Select all ready lines"
                title={ready.size === 0 ? "No line is ready to post yet" : undefined}
                disabled={ready.size === 0}
                checked={allTicked ? true : selected.length > 0 ? "indeterminate" : false}
                onCheckedChange={(on) => setTicked(on === true ? new Set(ready.keys()) : new Set())}
              />
            </th>
            <th scope="col" className={`px-ds-2 font-normal ${CELL_LINE}`}>Date</th>
            <th scope="col" className={`px-ds-2 font-normal ${CELL_LINE}`}>Bank text</th>
            <th scope="col" className={`px-ds-2 font-normal ${CELL_LINE}`}>Supplier/Customer</th>
            <th scope="col" className={`px-ds-2 text-right font-normal ${CELL_LINE}`}>Money out</th>
            <th scope="col" className={`px-ds-2 text-right font-normal ${CELL_LINE}`}>Money in</th>
            <th scope="col" className="px-ds-2 text-right font-normal"><span className="sr-only">Action</span></th>
          </tr>
        </thead>
        <tbody>
          {entries.map((e, rowIndex) => {
            const l = e.line;
            const out = l.amountPaise < 0;
            const isOpen = props.openId === l.id;
            const summary = byLine.get(l.id);
            const draft = draftOf(e);
            const action = rowAction(e, summary, draft, props.businessCount);
            const word = WORD[action](summary);
            const rule = e.suggestion;
            const ruleFilled = rule !== null && draft.accountCode === rule.accountCode;
            const best = summary?.best ?? null;
            const rowBusy = busy.has(l.id);
            const error = errors[l.id];
            const matchMode = draft.mode === "match" && best !== null && (summary?.exactCount ?? 0) > 0;
            const matchText = (summary?.exactCount ?? 0) > 1 ? `${summary?.exactCount} matches` : matchLabel(summary);
            const split = splits.get(l.id);
            const partyValue = draft.party === null ? "" : `${draft.party.kind === "CUSTOMER" ? "cust" : "supp"}:${draft.party.id}`;
            const pickerValue = draft.party !== null ? partyValue : draft.accountCode !== null ? `acct:${draft.accountCode}` : "";
            const partyList = out ? supplierOptions : customerOptions;
            const partyPrefix = out ? "supp" : "cust";
            const onPick = (value: string): void => {
              const colon = value.indexOf(":");
              const tag = value.slice(0, colon);
              const rest = value.slice(colon + 1);
              if (value === "") edit(l.id, { accountCode: null, party: null });
              else if (tag === "acct") edit(l.id, { accountCode: rest, party: null });
              else edit(l.id, { accountCode: null, party: { kind: tag === "cust" ? "CUSTOMER" : "SUPPLIER", id: rest } });
            };
            const transferRule = action === "TRANSFER" && rule !== null;
            // A draft account that is not an allowed category (e.g. a rule's blocked account) still shows, above the groups.
            const extra: { code: string; name: string }[] = [];
            if (!transferRule && draft.accountCode !== null && !categories.some((a) => a.code === draft.accountCode)) {
              extra.push({ code: draft.accountCode, name: props.nameOf(draft.accountCode) });
            }

            return (
              <Fragment key={l.id}>
                <tr
                  className={`border-b border-border hover:bg-surface-sunken ${isOpen ? "bg-surface-sunken" : `cursor-pointer ${rowIndex % 2 === 1 ? "bg-bg" : "bg-surface"}`}`}
                  onClick={(ev) => {
                    if (!onControl(ev)) props.onToggle(l.id);
                  }}
                >
                  <td className={`px-ds-2 py-ds-1 ${CELL_LINE}`}>
                    <Checkbox
                      aria-label={`Select ${l.description}`}
                      title={tickBlockedReason(action, split) ?? undefined}
                      disabled={!ready.has(l.id)}
                      checked={ready.has(l.id) && ticked.has(l.id)}
                      onCheckedChange={(on) => toggleTick(l.id, on === true)}
                    />
                  </td>
                  <td className={`px-ds-2 py-ds-1 tabular-nums ${CELL_LINE}`}>{formatDateShort(l.txnDate)}</td>
                  <td className={`px-ds-2 py-ds-1 ${CELL_LINE}`}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      title={l.description}
                      onClick={() => props.onToggle(l.id)}
                      className={`block w-full truncate rounded-sm text-left ${FOCUS_RING}`}
                    >
                      {l.description}
                    </button>
                  </td>
                  <td className={`px-ds-2 py-ds-1 ${CELL_LINE}`}>
                    {matchMode ? (
                      <div className="flex min-w-0 flex-col">
                        <span className="truncate text-small" title={matchText}>{matchText}</span>
                        <button type="button" className={`w-max ${LINK}`} onClick={() => edit(l.id, { mode: "categorise" })}>
                          Categorise instead
                        </button>
                      </div>
                    ) : transferRule && rule !== null ? (
                      <div className="flex min-w-0 flex-col">
                        <span className="truncate text-small" title={`Transfer · ${props.nameOf(rule.accountCode)}`}>Transfer · {props.nameOf(rule.accountCode)}</span>
                        <span className="truncate text-small text-text-muted">Rule: {rule.ruleName}</span>
                        <button type="button" className={`w-max ${LINK}`} onClick={() => edit(l.id, { accountCode: null })}>
                          Categorise instead
                        </button>
                      </div>
                    ) : (
                      <div className="flex min-w-0 flex-col gap-ds-1">
                        <Select
                          aria-label={`Supplier/Customer for ${l.description}`}
                          value={pickerValue}
                          onChange={(ev) => onPick(ev.target.value)}
                          className="h-8 px-ds-2! text-small!"
                        >
                          <option value="">Choose…</option>
                          {partyList.length > 0 && (
                            <optgroup label={out ? "Suppliers" : "Customers"}>
                              {partyList.map((p) => <option key={p.id} value={`${partyPrefix}:${p.id}`}>{p.name}</option>)}
                            </optgroup>
                          )}
                          {extra.map((o) => <option key={o.code} value={`acct:${o.code}`}>{o.name}</option>)}
                          {groupByType(categories, out).map((g) => (
                            <optgroup key={g.label} label={g.label}>
                              {g.items.map((a) => <option key={a.code} value={`acct:${a.code}`}>{a.name}</option>)}
                            </optgroup>
                          ))}
                        </Select>
                        {draft.party !== null && (
                          split === undefined || split === "loading" ? (
                            <span className="text-small text-text-muted">Working out…</span>
                          ) : split.ok ? (
                            <span className="truncate text-small text-text-muted" title={paysText(split)}>{paysText(split)}</span>
                          ) : (
                            <span className="line-clamp-2 text-small text-danger" title={split.message}>{split.message}</span>
                          )
                        )}
                        {ruleFilled && rule !== null && <span className="truncate text-small text-text-muted">Rule: {rule.ruleName}</span>}
                        {rule !== null && rule.action === "TRANSFER" && draft.accountCode !== rule.accountCode && (
                          <button type="button" className={`w-max ${LINK}`} onClick={() => edit(l.id, { accountCode: rule.accountCode })}>
                            Use rule: transfer
                          </button>
                        )}
                        {best !== null && (
                          <button type="button" className={`w-max ${LINK}`} onClick={() => edit(l.id, { mode: "match" })}>
                            Use match
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                  <td className={`px-ds-2 py-ds-1 text-right ${CELL_LINE}`}>{out && <MoneyText paise={Math.abs(l.amountPaise)} />}</td>
                  <td className={`px-ds-2 py-ds-1 text-right ${CELL_LINE}`}>{!out && <MoneyText paise={l.amountPaise} />}</td>
                  <td className="px-ds-1 py-ds-1">
                    <Button
                      id={`line-verb-${l.id}`}
                      type="button"
                      size="sm"
                      variant={action === "CHOOSE_BUSINESS" || action === "OPEN_MATCHES" ? "outline" : "default"}
                      disabled={action === "PICK_CATEGORY" || (action === "PAY_PARTY" && !ready.has(l.id)) || rowBusy}
                      aria-label={`${word} ${l.description}`}
                      title={rule !== null && action === "POST" ? `Rule: ${rule.ruleName} → ${props.nameOf(rule.accountCode)}` : undefined}
                      className="w-full px-ds-1! text-small!"
                      onClick={() => void decide(e, action)}
                    >
                      {rowBusy ? "Posting…" : word}
                    </Button>
                  </td>
                </tr>
                {error !== undefined && (
                  <tr className="border-b border-border">
                    <td colSpan={cols} className="px-ds-4 py-ds-2">
                      <p role="alert" className="text-small text-danger">{error}</p>
                    </td>
                  </tr>
                )}
                {isOpen && (
                  <tr>
                    <td colSpan={cols} className="p-0">{props.renderPanel(e, { ...(action === "OPEN_MATCHES" ? { initialMode: "match" as const } : {}), draft: { partyName: draft.partyName, accountCode: draft.accountCode } })}</td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
      <BatchConfirmDialog
        open={batch !== null}
        lines={batch?.lines ?? []}
        backdated={batch?.results.some((r) => r.backdated === true) ?? false}
        backdatedMessage={batch?.results.find((r) => r.backdated === true)?.message ?? null}
        busy={batchBusy}
        error={batchError}
        onConfirm={() => void confirmBatch()}
        onCancel={() => setBatch(null)}
      />
      <ExcludeConfirmDialog open={excludeAsk} count={selected.length} busy={batchBusy} error={batchError} onConfirm={() => void excludeSelected()} onCancel={() => setExcludeAsk(false)} />
      {flags.dialog}
    </>
  );
}

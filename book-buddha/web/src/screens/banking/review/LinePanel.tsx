import { useEffect, useRef, useState, type KeyboardEvent, type ReactElement } from "react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { MoneyText } from "@/components/ui/money-text";
import { Select } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FOCUS_RING, type Business } from "../../../app/BusinessSwitcher.js";
import { formatDateShort } from "../../../lib/date-entry.js";
import type { ChartAccount } from "../../opening/api.js";
import {
  errorText, patchLine, postAdd, postExclude, postMatch, postTransfer, useMatches, useRefreshAfterChange,
  type DocumentMatch, type PostedMatch, type QueueEntry,
} from "./api.js";
import { MatchDialog } from "./MatchDialog.js";
import { usePostFlow } from "./post-flow.js";
import { SplitDialog } from "./SplitDialog.js";

export type Mode = "categorise" | "match" | "transfer";
export interface MoneyAccountOption { code: string; name: string }

const FIELD = "flex min-w-[200px] flex-1 flex-col gap-1";
const LABEL = "text-small text-text-muted";

/**
 * The panel that opens directly under a bank line. Categorise | Match | Transfer, with Exclude always on hand.
 * Nothing posts without a confirm that shows what will be recorded. Esc closes it and the row's button gets focus back.
 */
export function LinePanel(props: {
  entry: QueueEntry;
  companyId: string | null;
  code: string;
  businesses: Business[];
  categories: ChartAccount[];
  otherAccounts: MoneyAccountOption[];
  /** Which tab to open on. Default: Transfer when a rule says transfer, else Categorise. */
  initialMode?: Mode;
  /** What the person already chose in the table row; starts the category and payee instead of the rule. */
  draft?: { partyName: string; accountCode: string | null };
  onClose: () => void;
  /** After something posted, matched, transferred or excluded: toast, refresh, close. */
  onChanged: (message: string) => void | Promise<void>;
}): ReactElement {
  const { entry, categories } = props;
  const { line, suggestion } = entry;
  const amount = Math.abs(line.amountPaise);
  const moneyOut = line.amountPaise < 0;
  const ref = useRef<HTMLDivElement>(null);
  const refresh = useRefreshAfterChange(props.companyId, props.code);

  const draft = props.draft;
  // In the row, a rule's TRANSFER keeps the other money account in the draft's accountCode; here it belongs to the Transfer tab.
  const draftIsTransfer = draft !== undefined && suggestion?.action === "TRANSFER" && draft.accountCode === suggestion.accountCode;
  const [mode, setMode] = useState<Mode>(props.initialMode ?? (suggestion?.action === "TRANSFER" ? "transfer" : "categorise"));
  const [account, setAccount] = useState(draft !== undefined ? (draftIsTransfer ? "" : (draft.accountCode ?? "")) : suggestion?.action === "ADD" ? suggestion.accountCode : "");
  const [party, setParty] = useState(draft !== undefined ? draft.partyName : (suggestion?.partyName ?? ""));
  const [memo, setMemo] = useState(suggestion?.memo ?? "");
  const [other, setOther] = useState(suggestion?.action === "TRANSFER" ? suggestion.accountCode : "");
  const [localError, setLocalError] = useState<string | null>(null);
  const [splitOpen, setSplitOpen] = useState(false);
  const [excludeOpen, setExcludeOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const flow = usePostFlow(props.onChanged);

  // Focus moves into the panel when it opens.
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('[role="tab"][data-state="active"]')?.focus();
  }, []);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    // Esc inside a dialog belongs to the dialog (React events also bubble out of portals).
    if (e.key === "Escape" && !e.defaultPrevented && e.currentTarget.contains(e.target as Node)) {
      e.stopPropagation();
      props.onClose();
    }
  };

  const changeBusiness = async (businessId: string): Promise<void> => {
    setLocalError(null);
    try {
      await patchLine(line.id, { businessId: businessId === "" ? null : businessId });
      await refresh();
    } catch (e) {
      setLocalError(errorText(e));
    }
  };

  const post = (): void => {
    setLocalError(null);
    if (account === "") {
      setLocalError("Choose an account for this line.");
      return;
    }
    const body = {
      splits: [{ accountCode: account, amountPaise: amount }],
      ...(party.trim() !== "" ? { partyName: party.trim() } : {}),
      ...(memo.trim() !== "" ? { narration: memo.trim() } : {}),
    };
    void flow.start({
      getPreview: () => postAdd(line.id, { ...body, confirm: false }),
      send: (backdated) => postAdd(line.id, { ...body, confirm: true, ...(backdated ? { confirmBackdatedMonth: true } : {}) }),
      title: "Post this line?",
      confirmLabel: "Post",
      done: "Line posted",
    });
  };

  const transfer = (): void => {
    setLocalError(null);
    if (other === "") {
      setLocalError("Choose the other money account.");
      return;
    }
    void flow.start({
      getPreview: () => postTransfer(line.id, { otherAccountCode: other, confirm: false }),
      send: (backdated) => postTransfer(line.id, { otherAccountCode: other, confirm: true, ...(backdated ? { confirmBackdatedMonth: true } : {}) }),
      title: "Record this transfer?",
      confirmLabel: "Transfer",
      done: "Transfer posted",
    });
  };

  const exclude = async (): Promise<void> => {
    setBusy(true);
    setLocalError(null);
    try {
      await postExclude(line.id, reason.trim() === "" ? {} : { reason: reason.trim() });
      setExcludeOpen(false);
      await props.onChanged("Line excluded");
    } catch (e) {
      setLocalError(errorText(e));
      setExcludeOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const error = localError ?? flow.error;
  const panelName = `Review: ${line.description}`;

  return (
    <div
      ref={ref}
      role="region"
      aria-label={panelName}
      onKeyDown={onKeyDown}
      className="flex flex-col gap-ds-4 border-l-2 border-primary bg-surface-sunken p-ds-4"
    >
      <div className="flex flex-wrap items-end justify-between gap-ds-4">
        <div className={FIELD + " max-w-[320px]"}>
          <label htmlFor={`business-${line.id}`} className={LABEL}>Business</label>
          <Select id={`business-${line.id}`} value={line.businessId ?? ""} onChange={(e) => void changeBusiness(e.target.value)}>
            <option value="">Choose a business</option>
            {props.businesses.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </Select>
        </div>
        <div className="flex flex-col items-end text-right">
          <span className="text-small text-text-muted">{moneyOut ? "Money out" : "Money in"} · {formatDateShort(line.txnDate)}</span>
          <span className="text-h1" data-testid="panel-amount"><MoneyText paise={amount} withSign /></span>
        </div>
      </div>

      <Tabs value={mode} onValueChange={(v) => { setMode(v as Mode); setLocalError(null); flow.clearError(); }}>
        <TabsList aria-label="What is this bank line?">
          <TabsTrigger value="categorise">Categorise</TabsTrigger>
          <TabsTrigger value="match">Match</TabsTrigger>
          <TabsTrigger value="transfer">Transfer</TabsTrigger>
        </TabsList>

        <TabsContent value="categorise" className="flex flex-col gap-ds-3 pt-ds-2">
          <p className="text-small text-text-muted">
            {suggestion?.action === "ADD" ? `Filled in from your rule "${suggestion.ruleName}". Check it, then post.` : "Say where this money belongs. You confirm before anything is posted."}
          </p>
          <div className="flex flex-wrap gap-ds-3">
            <div className={FIELD}>
              <label htmlFor={`account-${line.id}`} className={LABEL}>Account (category)</label>
              <Select id={`account-${line.id}`} value={account} onChange={(e) => setAccount(e.target.value)}>
                <option value="">Choose an account</option>
                {categories.map((a) => <option key={a.code} value={a.code}>{a.name}</option>)}
              </Select>
            </div>
            <div className={FIELD}>
              <label htmlFor={`party-${line.id}`} className={LABEL}>{moneyOut ? "Paid to (optional)" : "Received from (optional)"}</label>
              <Input id={`party-${line.id}`} value={party} onChange={(e) => setParty(e.target.value)} />
            </div>
            <div className={FIELD}>
              <label htmlFor={`memo-${line.id}`} className={LABEL}>Memo (optional)</label>
              <Input id={`memo-${line.id}`} value={memo} onChange={(e) => setMemo(e.target.value)} />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-ds-2">
            <Button type="button" onClick={post} disabled={flow.busy}>Post</Button>
            <Button type="button" variant="outline" onClick={() => setSplitOpen(true)}>Split…</Button>
            <Button asChild variant="ghost">
              <Link to="/banking/rules">Create rule</Link>
            </Button>
          </div>
        </TabsContent>

        <TabsContent value="match" className="pt-ds-2">
          <MatchTab {...props} flow={flow} onError={setLocalError} />
        </TabsContent>

        <TabsContent value="transfer" className="flex flex-col gap-ds-3 pt-ds-2">
          <p className="text-small text-text-muted">
            {moneyOut ? "This money went to" : "This money came from"} another of your own cash or bank accounts, not to or from anyone else.
          </p>
          <div className={FIELD + " max-w-[360px]"}>
            <label htmlFor={`other-${line.id}`} className={LABEL}>{moneyOut ? "Moved to" : "Moved from"}</label>
            <Select id={`other-${line.id}`} value={other} onChange={(e) => setOther(e.target.value)}>
              <option value="">Choose an account</option>
              {props.otherAccounts.map((a) => <option key={a.code} value={a.code}>{a.name}</option>)}
            </Select>
          </div>
          <div>
            <Button type="button" onClick={transfer} disabled={flow.busy}>Transfer</Button>
          </div>
        </TabsContent>
      </Tabs>

      {error !== null && <p role="alert" className="text-body text-danger">{error}</p>}

      <div className="flex items-center justify-between gap-ds-2 border-t border-border pt-ds-3">
        <button type="button" className={`rounded-md px-ds-2 py-1 text-body text-danger hover:bg-surface ${FOCUS_RING}`} onClick={() => { setReason(""); setExcludeOpen(true); }}>
          Exclude
        </button>
        <Button type="button" variant="ghost" onClick={props.onClose}>Close</Button>
      </div>

      <SplitDialog
        open={splitOpen}
        onClose={() => setSplitOpen(false)}
        line={line}
        categories={categories}
        firstAccount={account}
        partyName={party}
        memo={memo}
        onPosted={props.onChanged}
      />

      <Dialog open={excludeOpen} onOpenChange={(o) => { if (!o && !busy) setExcludeOpen(false); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Leave this line out?</DialogTitle>
            <DialogDescription>
              It will not be posted and moves to the Excluded tab, where you can restore it later. Use this for lines that are not for these books, like a duplicate.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1">
            <label htmlFor={`reason-${line.id}`} className={LABEL}>Reason (optional)</label>
            <Input id={`reason-${line.id}`} value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setExcludeOpen(false)} disabled={busy}>Go back</Button>
            <Button type="button" onClick={() => void exclude()} disabled={busy}>{busy ? "Excluding…" : "Exclude line"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {flow.dialog}
    </div>
  );
}

/** The Match tab: what the server found, each with a sentence saying why it is shown. */
function MatchTab(props: {
  entry: QueueEntry;
  flow: ReturnType<typeof usePostFlow>;
  onError: (e: string | null) => void;
  onChanged: (message: string) => void | Promise<void>;
}): ReactElement {
  const { line } = props.entry;
  const amount = Math.abs(line.amountPaise);
  const matches = useMatches(line.id, true);
  const [selected, setSelected] = useState<string | null>(null);
  const [findOpen, setFindOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkBusy, setLinkBusy] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);

  const docs = matches.data?.documents ?? [];
  const posted = matches.data?.postedLines ?? [];
  const chosenDoc: DocumentMatch | undefined = selected?.startsWith("doc:") ? docs.find((d) => `doc:${d.kind}:${d.id}` === selected) : undefined;
  const chosenPosted: PostedMatch | undefined = selected?.startsWith("led:") ? posted.find((p) => `led:${p.journalLineId}` === selected) : undefined;
  // Comparing ONE document's outstanding with the line's amount is a check, not a total.
  const exact = chosenDoc !== undefined && chosenDoc.outstandingPaise === amount;
  const canMatch = exact || chosenPosted !== undefined;

  const matchNow = (): void => {
    props.onError(null);
    if (chosenDoc !== undefined && exact) {
      const body = { documents: [{ kind: chosenDoc.kind, id: chosenDoc.id, amountPaise: amount }] };
      void props.flow.start({
        getPreview: () => postMatch(line.id, { ...body, confirm: false }),
        send: (backdated) => postMatch(line.id, { ...body, confirm: true, ...(backdated ? { confirmBackdatedMonth: true } : {}) }),
        title: "Match this bank line?",
        confirmLabel: "Match",
        done: "Line matched",
      });
    } else if (chosenPosted !== undefined) {
      setLinkError(null);
      setLinkOpen(true);
    }
  };

  const link = async (): Promise<void> => {
    if (chosenPosted === undefined) return;
    setLinkBusy(true);
    setLinkError(null);
    try {
      await postMatch(line.id, { journalLineIds: [chosenPosted.journalLineId], confirm: true });
      setLinkOpen(false);
      await props.onChanged("Line matched");
    } catch (e) {
      setLinkError(errorText(e));
    } finally {
      setLinkBusy(false);
    }
  };

  let list: ReactElement;
  if (matches.isPending) {
    list = <p role="status" className="text-body text-text-muted">Looking for matches…</p>;
  } else if (matches.isError) {
    list = <p role="alert" className="text-body text-danger">{errorText(matches.error)}</p>;
  } else if (docs.length === 0 && posted.length === 0) {
    list = (
      <p className="text-body text-text-muted">
        Nothing found that matches this line. Use Categorise to add it, or Find other matches to look through open {line.amountPaise > 0 ? "invoices" : "bills"}.
      </p>
    );
  } else {
    list = (
      <fieldset className="m-0 flex min-w-0 flex-col gap-ds-2 border-0 p-0">
        <legend className="mb-ds-2 text-small text-text-muted">Pick the one this bank line belongs to</legend>
        {docs.map((d) => {
          const id = `doc:${d.kind}:${d.id}`;
          const same = d.outstandingPaise === amount;
          return (
            <label key={id} htmlFor={`m-${id}`} className="flex cursor-pointer items-start gap-ds-3 rounded-md border border-border bg-surface p-ds-3">
              <input type="radio" name={`match-${line.id}`} id={`m-${id}`} className="mt-1" checked={selected === id} onChange={() => setSelected(id)} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-body-medium">{d.kind === "INVOICE" ? "Invoice" : "Bill"} {d.number} · {d.partyName}</span>
                <span className="text-small text-text-muted">
                  {formatDateShort(d.date)} · {d.businessName} · still due <MoneyText paise={d.outstandingPaise} />
                </span>
                <span className="text-small text-text-muted">
                  {same
                    ? "Shown because the amount still due is exactly this bank amount."
                    : "Shown because it is still open, but the amount differs. Use Find other matches to pay part of it or to match several together."}
                </span>
              </span>
            </label>
          );
        })}
        {posted.map((p) => {
          const id = `led:${p.journalLineId}`;
          return (
            <label key={id} htmlFor={`m-${id}`} className="flex cursor-pointer items-start gap-ds-3 rounded-md border border-border bg-surface p-ds-3">
              <input type="radio" name={`match-${line.id}`} id={`m-${id}`} className="mt-1" checked={selected === id} onChange={() => setSelected(id)} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-body-medium">Already in your books · {p.description}</span>
                <span className="text-small text-text-muted">{formatDateShort(p.entryDate)} · <MoneyText paise={Math.abs(p.amountPaise)} /> {p.amountPaise > 0 ? "in" : "out"}</span>
                <span className="text-small text-text-muted">Shown because an entry for this amount is already posted. Matching only links it; nothing new is posted.</span>
              </span>
            </label>
          );
        })}
      </fieldset>
    );
  }

  return (
    <div className="flex flex-col gap-ds-3">
      {list}
      {chosenDoc !== undefined && !exact && (
        <p className="text-small text-text-muted">This amount does not equal the bank line. Use Find other matches to enter how much goes to it.</p>
      )}
      <div className="flex flex-wrap items-center gap-ds-2">
        <Button type="button" disabled={!canMatch || props.flow.busy} onClick={matchNow}>Match</Button>
        <Button type="button" variant="outline" onClick={() => setFindOpen(true)}>Find other matches…</Button>
      </div>
      <MatchDialog open={findOpen} onClose={() => setFindOpen(false)} line={line} documents={docs} onPosted={props.onChanged} />
      <Dialog open={linkOpen} onOpenChange={(o) => { if (!o && !linkBusy) setLinkOpen(false); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Link to the entry already in your books?</DialogTitle>
            <DialogDescription>
              This bank line will be linked at once to the entry you picked. Nothing new is posted. You can undo it from the Posted tab.
            </DialogDescription>
          </DialogHeader>
          {linkError !== null && <p role="alert" className="text-small text-danger">{linkError}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setLinkOpen(false)} disabled={linkBusy}>Go back</Button>
            <Button type="button" onClick={() => void link()} disabled={linkBusy}>{linkBusy ? "Linking…" : "Link and match"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

import { Fragment, useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import { Link, useParams } from "react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MoneyText } from "@/components/ui/money-text";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FOCUS_RING, useBusinesses, useCurrentBusiness, type Business } from "../../../app/BusinessSwitcher.js";
import { formatDateShort } from "../../../lib/date-entry.js";
import { formatRupees } from "../../../lib/format.js";
import { ChevronLeftIcon, RetryIcon, SearchIcon, WarningIcon } from "../../../ui/icons.js";
import { useChart, type ChartAccount } from "../../opening/api.js";
import { useBankAccountCards } from "../accounts/api.js";
import { resultsOf, useDocumentNumbers, useRefreshAfterChange, useReviewLines, type QueueEntry, type Tab } from "./api.js";
import { LinePanel, type MoneyAccountOption } from "./LinePanel.js";
import { UndoDialog } from "./UndoDialog.js";

/** Accounts a bank line may not be posted to: they have their own flows (the server refuses them too). */
const BLOCKED_ROLES: readonly string[] = ["CASH", "BANK", "RECEIVABLES", "PAYABLES", "CUSTOMER_CREDITS", "INVENTORY", "SUPPLIER_CREDITS"];
const BLOCKED_CODES: readonly string[] = ["SUPPLIER_CREDITS", "UNCATEGORIZED", "UNCATEGORIZED_INCOME", "OPENING_BALANCE_EQUITY"];

/**
 * Column widths (px), table-fixed, content area = window - 240 sidebar - 2 x 32 padding = 719 at 1024, 959 at 1280.
 *   Date 72 + Money out 108 + Money in 108 + Action 88 = 376 always.
 *   The third column (Suggestion / What it became / Result) is 160.
 *   To review: Suggestion shows from 1280 up: 376 + 160 = 536, so Bank text gets 959 - 536 = 423 at 1280.
 *              Below 1280 it is hidden (its words move into the button's tooltip): Bank text gets 719 - 376 = 343 at 1024.
 *   Posted and Excluded keep their third column at both sizes: Bank text gets 719 - 536 = 183 at 1024 (truncated, full text in the tooltip).
 * Bank text takes whatever is left (no width on its <col>), so the table is never wider than its box: no sideways scroll.
 */
const W = { date: 72, money: 108, third: 160, action: 88 } as const;

function useWide(): boolean {
  const query = "(min-width: 1280px)";
  const [wide, setWide] = useState(() => (typeof window === "undefined" || typeof window.matchMedia !== "function" ? true : window.matchMedia(query).matches));
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const m = window.matchMedia(query);
    const on = (): void => setWide(m.matches);
    on();
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return wide;
}

/** /banking/:code/review: bank lines waiting for a decision. Nothing posts until the person confirms. */
export function BankReviewPage(): ReactElement {
  const { code = "" } = useParams();
  const { businessId } = useCurrentBusiness();
  return <Review key={`${code}|${businessId ?? "all"}`} code={code} />;
}

function Review({ code }: { code: string }): ReactElement {
  const { companyId } = useCurrentBusiness();
  const banks = useBankAccountCards(companyId).data;
  const [tab, setTab] = useState<Tab>("review");
  const [find, setFind] = useState("");
  const toReview = useReviewLines(companyId, code, "review");
  const name = banks?.find((b) => b.code === code)?.name ?? code;
  const count = toReview.data?.length;

  const label: Record<Tab, string> = {
    review: count === undefined ? "To review" : `To review (${count})`,
    posted: "Posted",
    excluded: "Excluded",
  };

  return (
    <div className="flex min-w-0 flex-col gap-ds-6">
      <div className="flex flex-col gap-1">
        <Link to="/banking" className={`inline-flex w-max items-center gap-1 rounded-sm text-small text-primary hover:underline ${FOCUS_RING}`}>
          <ChevronLeftIcon size={16} />
          Bank accounts
        </Link>
        <h1 className="truncate text-h1">{name}</h1>
        <p className="text-body text-text-muted">Bank lines from your statements. Decide each one; nothing is posted until you confirm.</p>
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
        <div className="flex flex-wrap items-end justify-between gap-ds-3">
          <TabsList aria-label="Bank lines">
            {(["review", "posted", "excluded"] as Tab[]).map((t) => (
              <TabsTrigger key={t} value={t}>{label[t]}</TabsTrigger>
            ))}
          </TabsList>
          <div className="relative w-[260px] max-w-full">
            <SearchIcon size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-text-muted" />
            <Input aria-label="Find a bank line" placeholder="Find a bank line" value={find} onChange={(e) => setFind(e.target.value)} className="pl-9" />
          </div>
        </div>
        {(["review", "posted", "excluded"] as Tab[]).map((t) => (
          <TabsContent key={t} value={t}>
            <TabBody tab={t} code={code} find={find} clearFind={() => setFind("")} />
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}

function matchesFind(e: QueueEntry, text: string): boolean {
  const q = text.trim().toLowerCase();
  if (q === "") return true;
  const l = e.line;
  return [l.description, l.reference ?? "", formatDateShort(l.txnDate), formatRupees(Math.abs(l.amountPaise))].some((s) => s.toLowerCase().includes(q));
}

function TabBody(props: { tab: Tab; code: string; find: string; clearFind: () => void }): ReactElement {
  const { tab, code } = props;
  const { companyId } = useCurrentBusiness();
  const wide = useWide();
  const query = useReviewLines(companyId, code, tab);
  const businesses: Business[] = useBusinesses(companyId) ?? [];
  const chart = useChart(companyId).data;
  const banks = useBankAccountCards(companyId).data;
  const refresh = useRefreshAfterChange(companyId, code);
  const [openId, setOpenId] = useState<string | null>(null);
  const [undoFor, setUndoFor] = useState<QueueEntry | null>(null);
  const [retried, setRetried] = useState(false);
  const section = useRef<HTMLElement>(null);

  const bankCodes = useMemo(() => new Set((banks ?? []).map((b) => b.code)), [banks]);
  const categories: ChartAccount[] = useMemo(
    () => (chart ?? []).filter((a) => a.active && !(a.role !== null && BLOCKED_ROLES.includes(a.role)) && !BLOCKED_CODES.includes(a.code) && !bankCodes.has(a.code)),
    [chart, bankCodes],
  );
  const otherAccounts: MoneyAccountOption[] = useMemo(() => {
    const out = new Map<string, string>();
    for (const b of banks ?? []) if (b.active && b.code !== code) out.set(b.code, b.name);
    for (const a of chart ?? []) if (a.active && a.role === "CASH" && a.code !== code && !out.has(a.code)) out.set(a.code, a.name);
    return [...out].map(([c, n]) => ({ code: c, name: n }));
  }, [banks, chart, code]);
  const nameOf = (c: string): string => banks?.find((b) => b.code === c)?.name ?? chart?.find((a) => a.code === c)?.name ?? c;

  const entries = query.data;
  const needVouchers = tab === "posted" && (entries ?? []).some((e) => e.links.some((l) => l.linkKind === "VOUCHER"));
  const needTransfers = tab === "posted" && (entries ?? []).some((e) => e.links.some((l) => l.linkKind === "INTERNAL_TRANSFER"));
  const numbers = useDocumentNumbers(companyId, needVouchers, needTransfers);

  const closePanel = (id: string): void => {
    setOpenId(null);
    setTimeout(() => document.getElementById(`line-verb-${id}`)?.focus(), 0);
  };
  const changed = async (message: string): Promise<void> => {
    toast.success(message);
    setOpenId(null);
    setUndoFor(null);
    await refresh();
    section.current?.focus();
  };

  const showThird = tab !== "review" || wide;
  const cols = showThird ? 6 : 5;
  const thirdHead = tab === "review" ? "Suggestion" : tab === "posted" ? "What it became" : "Result";
  const verbWord = tab === "posted" ? "Undo" : tab === "excluded" ? "Restore" : null;

  let body: ReactElement;
  if (query.isPending) {
    body = (
      <div>
        <span role="status" className="sr-only">Loading bank lines</span>
        <div aria-hidden="true" className="flex flex-col gap-1 p-ds-3">
          {[0, 1, 2, 3].map((i) => <div key={i} className="h-9 rounded-sm bg-surface-sunken motion-safe:animate-pulse" />)}
        </div>
      </div>
    );
  } else if (entries === undefined) {
    body = (
      <div role="alert" className="mx-auto flex max-w-[520px] flex-col items-center gap-ds-4 px-ds-4 py-ds-8 text-center">
        <div className="flex size-14 items-center justify-center rounded-full bg-danger-tint text-danger">
          <WarningIcon size={20} className="size-7" />
        </div>
        <h2 className="text-h2">Couldn't load these bank lines</h2>
        <p className="text-body text-text-muted">Nothing was changed. Book Buddha couldn't read the lines just now. Check that the app is still running on this computer, then try again.</p>
        {retried && <p className="text-small text-danger">Still not working. If this keeps happening, restart Book Buddha. Nothing you saved will be lost.</p>}
        <Button type="button" variant="outline" onClick={() => { setRetried(true); void query.refetch(); }}>
          <RetryIcon size={16} />
          Try again
        </Button>
      </div>
    );
  } else if (entries.length === 0) {
    body = (
      <div className="flex min-h-[180px] flex-col items-center justify-center gap-ds-3 px-ds-4 py-ds-6 text-center text-body text-text-muted">
        {tab === "review" && (
          <>
            <p>Nothing to review. Import a statement to bring lines in.</p>
            <Button asChild variant="outline"><Link to={`/banking/${encodeURIComponent(code)}/import`}>Import a statement</Link></Button>
          </>
        )}
        {tab === "posted" && <p>Nothing posted yet. Lines you post, match or transfer will be listed here, each with an Undo.</p>}
        {tab === "excluded" && <p>No excluded lines. A line you leave out is kept here, and you can restore it.</p>}
      </div>
    );
  } else {
    const shown = entries.filter((e) => matchesFind(e, props.find));
    if (shown.length === 0) {
      body = (
        <div className="flex min-h-[140px] flex-col items-center justify-center gap-ds-2 px-ds-4 text-center text-body text-text-muted">
          <p>No bank lines match "{props.find.trim()}".</p>
          <Button type="button" variant="ghost" size="sm" onClick={props.clearFind}>Clear the search</Button>
        </div>
      );
    } else {
      body = (
        <table className="w-full table-fixed border-collapse text-body">
          <caption className="sr-only">
            {tab === "review" ? "Bank lines waiting for review" : tab === "posted" ? "Bank lines already posted" : "Bank lines left out"}, oldest first
          </caption>
          <colgroup>
            <col style={{ width: W.date }} />
            <col />
            <col style={{ width: W.money }} />
            <col style={{ width: W.money }} />
            {showThird && <col style={{ width: W.third }} />}
            <col style={{ width: W.action }} />
          </colgroup>
          <thead>
            <tr className="h-9 border-b border-border bg-surface-sunken text-left text-small text-text-muted">
              <th scope="col" className="px-2 font-normal">Date</th>
              <th scope="col" className="px-2 font-normal">Bank text</th>
              <th scope="col" className="px-2 text-right font-normal">Money out</th>
              <th scope="col" className="px-2 text-right font-normal">Money in</th>
              {showThird && <th scope="col" className="px-2 font-normal">{thirdHead}</th>}
              <th scope="col" className="px-2 text-right font-normal"><span className="sr-only">Action</span></th>
            </tr>
          </thead>
          <tbody>
            {shown.map((e) => {
              const l = e.line;
              const out = l.amountPaise < 0;
              const isOpen = tab === "review" && openId === l.id;
              const sug = e.suggestion;
              const sugText = sug === null ? null : `Rule: ${sug.ruleName} → ${nameOf(sug.accountCode)}`;
              const verb = verbWord ?? (sug !== null ? "Post" : "Review");
              const results = tab === "review" ? [] : resultsOf(e.links, code, numbers);
              const act = (): void => {
                if (tab === "review") setOpenId(isOpen ? null : l.id);
                else setUndoFor(e);
              };
              return (
                <Fragment key={l.id}>
                  <tr
                    className={`h-9 border-b border-border ${tab === "review" ? "cursor-pointer hover:bg-surface-sunken" : ""} ${isOpen ? "bg-surface-sunken" : ""}`}
                    onClick={tab === "review" ? act : undefined}
                  >
                    <td className="px-2 tabular-nums">{formatDateShort(l.txnDate)}</td>
                    <td className="truncate px-2" title={l.description}>{l.description}</td>
                    <td className="px-2 text-right">{out && <MoneyText paise={Math.abs(l.amountPaise)} />}</td>
                    <td className="px-2 text-right">{!out && <MoneyText paise={l.amountPaise} />}</td>
                    {showThird && (
                      <td className="truncate px-2 text-small text-text-muted" title={tab === "review" ? (sugText ?? "") : results.map((r) => r.label).join(", ")}>
                        {tab === "review" && (sugText ?? "—")}
                        {tab === "posted" && (results[0]?.to != null ? (
                          <>
                            <Link to={results[0].to} className={`rounded-sm text-primary hover:underline ${FOCUS_RING}`}>{results[0].label}</Link>
                            {results.length > 1 && ` +${results.length - 1} more`}
                          </>
                        ) : (results[0]?.label ?? "—"))}
                        {tab === "excluded" && "Left out of the books"}
                      </td>
                    )}
                    <td className="px-2 text-right">
                      <Button
                        id={`line-verb-${l.id}`}
                        type="button"
                        size="sm"
                        variant={verb === "Post" ? "default" : "outline"}
                        aria-expanded={tab === "review" ? isOpen : undefined}
                        aria-label={`${verb} ${l.description}`}
                        title={!showThird && sugText !== null ? sugText : undefined}
                        onClick={(ev) => {
                          ev.stopPropagation();
                          act();
                        }}
                      >
                        {verb}
                      </Button>
                    </td>
                  </tr>
                  {isOpen && (
                    <tr>
                      <td colSpan={cols} className="p-0">
                        <LinePanel
                          entry={e}
                          companyId={companyId}
                          code={code}
                          businesses={businesses}
                          categories={categories}
                          otherAccounts={otherAccounts}
                          onClose={() => closePanel(l.id)}
                          onChanged={changed}
                        />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      );
    }
  }

  return (
    <section ref={section} tabIndex={-1} aria-label={tab === "review" ? "To review" : tab === "posted" ? "Posted" : "Excluded"} aria-busy={query.isPending} className={`overflow-hidden rounded-md border border-border bg-surface shadow-md outline-none`}>
      {body}
      {undoFor !== null && (
        <UndoDialog
          entry={undoFor}
          code={code}
          numbers={numbers}
          restore={tab === "excluded"}
          onClose={() => {
            const id = undoFor.line.id;
            setUndoFor(null);
            setTimeout(() => document.getElementById(`line-verb-${id}`)?.focus(), 0);
          }}
          onDone={changed}
        />
      )}
    </section>
  );
}

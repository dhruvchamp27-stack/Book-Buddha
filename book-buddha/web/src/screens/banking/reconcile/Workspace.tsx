import { useMemo, useRef, useState, type ReactElement } from "react";
import { useNavigate } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MoneyText } from "@/components/ui/money-text";
import { FOCUS_RING, useCurrentBusiness } from "../../../app/BusinessSwitcher.js";
import { formatDateShort } from "../../../lib/date-entry.js";
import { CheckIcon, RetryIcon, SearchIcon } from "../../../ui/icons.js";
import { useAppToday } from "../../invoices/api.js";
import { discardRec, errorText, finishRec, tickRec, useRecDetail, useRefreshAfterRec, type RecDetail, type RecLine } from "./api.js";
import { DiscardDialog, EditInfoSheet, FinishRefusedDialog } from "./Dialogs.js";
import { LineCells, lineAmount, ROW, rupeesLabel, TH, W } from "./parts.js";

type Filter = "all" | "out" | "in";

function matchesFind(l: RecLine, text: string): boolean {
  const q = text.trim().toLowerCase();
  if (q === "") return true;
  return [l.description, l.sourceType.replace(/_/g, " "), formatDateShort(l.entryDate), rupeesLabel(lineAmount(l))].some((s) => s.toLowerCase().includes(q));
}

/** The live pass over one in-progress reconciliation. Every figure in the header is from the server's last reply. */
export function Workspace(props: {
  id: string;
  code: string;
  accountName: string;
  onSaved: () => void;
  onDiscarded: () => void;
}): ReactElement {
  const { id, code } = props;
  const { companyId } = useCurrentBusiness();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const today = useAppToday() ?? "";
  const query = useRecDetail(id);
  const refresh = useRefreshAfterRec(companyId, code);
  const [filter, setFilter] = useState<Filter>("all");
  const [find, setFind] = useState("");
  const [pending, setPending] = useState<Map<number, boolean>>(new Map());
  const [tickError, setTickError] = useState<string | null>(null);
  const chain = useRef<Promise<unknown>>(Promise.resolve());
  const [editing, setEditing] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [discardBusy, setDiscardBusy] = useState(false);
  const [discardError, setDiscardError] = useState<string | null>(null);
  const [finishBusy, setFinishBusy] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  const detail = query.data;
  const shown = useMemo(() => {
    const rows = detail?.candidates ?? [];
    return rows.filter((l) => (filter === "out" ? l.outPaise > 0 : filter === "in" ? l.inPaise > 0 : true) && matchesFind(l, find));
  }, [detail, filter, find]);

  const isTicked = (l: RecLine): boolean => pending.get(l.journalLineId) ?? l.ticked;

  /** One tick = one server call; calls go one after another so the last reply is always the newest figures. */
  const tick = (ids: number[], ticked: boolean): void => {
    setTickError(null);
    setPending((m) => {
      const next = new Map(m);
      for (const i of ids) next.set(i, ticked);
      return next;
    });
    const settle = (): void =>
      setPending((m) => {
        const next = new Map(m);
        for (const i of ids) if (next.get(i) === ticked) next.delete(i);
        return next;
      });
    chain.current = chain.current
      .then(() => tickRec(id, ids, ticked))
      .then(
        (reply) => {
          qc.setQueryData<RecDetail>(["reconciliation", id], reply);
          settle();
        },
        (e: unknown) => {
          setTickError(errorText(e));
          settle();
        },
      );
  };

  if (query.isPending) return <p className="text-body text-text-muted" role="status">Loading the reconciliation…</p>;
  if (detail === undefined) {
    return (
      <div className="flex flex-col items-start gap-ds-2" role="alert">
        <p className="text-body text-danger">{errorText(query.error)}</p>
        <Button type="button" variant="outline" size="sm" onClick={() => void query.refetch()}>
          <RetryIcon size={16} />
          Try again
        </Button>
      </div>
    );
  }

  const { header } = detail;
  const ticked = detail.candidates.filter((l) => l.ticked);
  const outCount = ticked.filter((l) => l.outPaise > 0).length;
  const inCount = ticked.filter((l) => l.inPaise > 0).length;
  const zero = detail.differencePaise === 0;
  const allShownTicked = shown.length > 0 && shown.every(isTicked);

  const finish = async (): Promise<void> => {
    setFinishBusy(true);
    try {
      await finishRec(id);
      toast.success(`Reconciled up to ${formatDateShort(header.statementEndDate)}`);
      navigate(`/banking/reconciliations/${encodeURIComponent(id)}`);
      void refresh();
    } catch (e) {
      setRefusal(errorText(e));
      void qc.invalidateQueries({ queryKey: ["reconciliation", id] });
    } finally {
      setFinishBusy(false);
    }
  };

  const discard = async (): Promise<void> => {
    setDiscardBusy(true);
    setDiscardError(null);
    try {
      await discardRec(id);
      toast.success("Reconciliation closed. Nothing in your books changed.");
      props.onDiscarded();
      void refresh();
    } catch (e) {
      setDiscardError(errorText(e));
    } finally {
      setDiscardBusy(false);
    }
  };

  const seg = (value: Filter, label: string): ReactElement => (
    <button
      type="button"
      aria-pressed={filter === value}
      onClick={() => setFilter(value)}
      className={`h-8 px-ds-3 text-small first:rounded-l-md last:rounded-r-md ${FOCUS_RING} ${
        filter === value ? "bg-primary text-primary-foreground" : "bg-surface text-text hover:bg-surface-sunken"
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="flex min-w-0 flex-col gap-ds-4">
      <div className="flex flex-wrap items-end gap-ds-3">
        <div className="flex min-w-0 flex-[1_1_240px] flex-col">
          <h1 className="truncate text-h1">Reconcile {props.accountName}</h1>
          <p className="text-body text-text-muted">Statement ending {formatDateShort(header.statementEndDate)}. Tick each line you can see on your statement.</p>
        </div>
        <div className="flex flex-wrap items-center gap-ds-2">
          <Button ref={editButton} type="button" variant="outline" size="sm" onClick={() => setEditing(true)}>Edit info</Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              toast.success("Saved. Pick up where you left off any time.");
              props.onSaved();
            }}
          >
            Save for later
          </Button>
          <Button ref={closeButton} type="button" variant="outline" size="sm" onClick={() => setDiscarding(true)}>Close without saving</Button>
        </div>
      </div>

      {/* Sticky: the top bar above is about 64 px tall. Kept to two lines so it never hides much of the list on a 768 px window. */}
      <section
        aria-label="Reconciliation figures"
        className="sticky top-16 z-10 flex flex-wrap items-center justify-between gap-x-ds-6 gap-y-ds-2 rounded-md border border-border bg-surface px-ds-4 py-ds-3 shadow-md"
      >
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-end gap-x-ds-3 gap-y-1">
            <div className="flex flex-col">
              <span className="text-small text-text-muted">Statement ending balance</span>
              <span className="text-body-medium" data-testid="statement-ending"><MoneyText paise={header.statementEndingBalancePaise} withSign /></span>
            </div>
            <span aria-hidden="true" className="pb-[1px] text-body-medium text-text-muted">−</span>
            <div className="flex flex-col">
              <span className="text-small text-text-muted">Cleared balance</span>
              <span className="text-body-medium" data-testid="cleared-balance"><MoneyText paise={detail.clearedBalancePaise} withSign /></span>
            </div>
          </div>
          <p className="m-0 flex flex-wrap items-baseline gap-x-ds-2 text-small text-text-muted" data-testid="cleared-sum">
            <span>Cleared is</span>
            <span>Beginning <span className="text-text" data-testid="beginning"><MoneyText paise={header.beginningBalancePaise} withSign /></span></span>
            <span aria-hidden="true">−</span>
            <span><span data-testid="out-count">{outCount}</span> money out <span className="text-text" data-testid="cleared-out"><MoneyText paise={detail.clearedOutPaise} withSign /></span></span>
            <span aria-hidden="true">+</span>
            <span><span data-testid="in-count">{inCount}</span> money in <span className="text-text" data-testid="cleared-in"><MoneyText paise={detail.clearedInPaise} withSign /></span></span>
          </p>
        </div>
        <div className="flex items-center gap-ds-4">
          <div className="flex flex-col items-end text-right" aria-live="polite">
            <span className="text-small text-text-muted">Difference</span>
            <span className={`text-h1 ${zero ? "text-success" : "text-warning"}`} data-testid="difference">
              <MoneyText paise={detail.differencePaise} withSign />
            </span>
            <span className={`text-small ${zero ? "text-success" : "text-warning"}`} data-testid="difference-words">
              {zero ? "Matches your statement" : "Not zero yet"}
            </span>
          </div>
          <Button type="button" onClick={() => void finish()} disabled={!zero || finishBusy}>
            {finishBusy ? "Finishing…" : "Finish"}
          </Button>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-ds-3">
        <div role="group" aria-label="Show" className="inline-flex divide-x divide-border overflow-hidden rounded-md border border-border-strong">
          {seg("out", "Money out")}
          {seg("in", "Money in")}
          {seg("all", "All")}
        </div>
        <div className="relative w-[260px] max-w-full">
          <SearchIcon size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-text-muted" />
          <Input aria-label="Find a line" placeholder="Find a line" value={find} onChange={(e) => setFind(e.target.value)} className="pl-9" />
        </div>
      </div>

      {tickError !== null && <p role="alert" className="text-small text-danger">{tickError}</p>}

      <section aria-label="Lines to tick" className="overflow-hidden rounded-md border border-border bg-surface shadow-md">
        {detail.candidates.length === 0 ? (
          <p className="px-ds-4 py-ds-6 text-center text-body text-text-muted">
            Nothing in this account up to {formatDateShort(header.statementEndDate)} is waiting to be reconciled.
          </p>
        ) : shown.length === 0 ? (
          <p className="px-ds-4 py-ds-6 text-center text-body text-text-muted">No lines match what you are showing.</p>
        ) : (
          <table className="w-full table-fixed border-collapse">
            <caption className="sr-only">Lines to tick against your statement</caption>
            <colgroup>
              <col style={{ width: W.date }} />
              <col />
              <col style={{ width: W.money }} />
              <col style={{ width: W.money }} />
              <col style={{ width: W.tick }} />
            </colgroup>
            <thead className="bg-surface-sunken">
              <tr>
                <th scope="col" className={TH}>Date</th>
                <th scope="col" className={TH}>What it was</th>
                <th scope="col" className={`${TH} text-right`}>Money out</th>
                <th scope="col" className={`${TH} text-right`}>Money in</th>
                <th scope="col" className="px-0 py-ds-2 text-center">
                  <button
                    type="button"
                    aria-pressed={allShownTicked}
                    aria-label="Tick all shown lines"
                    title="Tick all shown lines"
                    onClick={() => tick(shown.filter((l) => (allShownTicked ? isTicked(l) : !isTicked(l))).map((l) => l.journalLineId), !allShownTicked)}
                    className={`inline-flex size-6 items-center justify-center rounded-full border-2 ${FOCUS_RING} ${
                      allShownTicked ? "border-success bg-success text-white" : "border-border-strong bg-surface text-transparent"
                    }`}
                  >
                    <CheckIcon size={16} />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((l) => {
                const on = isTicked(l);
                return (
                  <tr key={l.journalLineId} className={`${ROW} border-t border-border ${on ? "bg-success-tint" : ""}`}>
                    <LineCells line={l} />
                    <td className="px-0 text-center">
                      <button
                        type="button"
                        aria-pressed={on}
                        aria-label={`Tick ${formatDateShort(l.entryDate)} ${l.description} ${rupeesLabel(lineAmount(l))}`}
                        onClick={() => tick([l.journalLineId], !on)}
                        className={`inline-flex size-6 items-center justify-center rounded-full border-2 ${FOCUS_RING} ${
                          on ? "border-success bg-success text-white" : "border-border-strong bg-surface text-transparent hover:text-text-muted"
                        }`}
                      >
                        <CheckIcon size={16} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      {editing && (
        <EditInfoSheet
          header={header}
          accountName={props.accountName}
          today={today}
          onClose={() => {
            setEditing(false);
            setTimeout(() => editButton.current?.focus(), 0);
          }}
          onSaved={(d) => {
            qc.setQueryData<RecDetail>(["reconciliation", id], d);
            void qc.invalidateQueries({ queryKey: ["reconciliations", companyId, code] });
            toast.success("Statement info saved");
            setEditing(false);
            setTimeout(() => editButton.current?.focus(), 0);
          }}
        />
      )}
      {discarding && (
        <DiscardDialog
          busy={discardBusy}
          error={discardError}
          onClose={() => {
            setDiscarding(false);
            setDiscardError(null);
            setTimeout(() => closeButton.current?.focus(), 0);
          }}
          onConfirm={() => void discard()}
        />
      )}
      {refusal !== null && <FinishRefusedDialog message={refusal} code={code} onClose={() => setRefusal(null)} />}
    </div>
  );
}

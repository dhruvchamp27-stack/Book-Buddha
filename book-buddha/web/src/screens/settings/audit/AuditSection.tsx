import { useMemo, useState, type ReactElement } from "react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useCurrentBusiness } from "../../../app/BusinessSwitcher.js";
import { CheckIcon, ChevronRightIcon, RetryIcon, WarningIcon } from "../../../ui/icons.js";
import { useTodaySetting } from "../api.js";
import { useAuditTimeline, useAuditTypes, useAuditVerify, type AuditEvent } from "./api.js";
import { changesOf, dayHeading, istDay, istTime, recordPath } from "./helpers.js";

export const NOTHING_RECORDED = "Nothing recorded for these filters";

/** Settings: the audit log as a timeline, newest first, grouped by day (India time). */
export function AuditSection(): ReactElement {
  const { companyId } = useCurrentBusiness();
  const today = useTodaySetting().data?.today ?? "";
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [entityType, setEntityType] = useState("");
  const [action, setAction] = useState("");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<ReadonlySet<number>>(new Set());

  const query = useAuditTimeline({ companyId, fromDate, toDate, entityType, action });
  const types = useAuditTypes().data;
  const events = useMemo(() => (query.data?.pages ?? []).flatMap((p) => p.events), [query.data]);
  const needle = search.trim().toLowerCase();
  const shown = needle === "" ? events : events.filter((e) => `${e.summary} ${e.actorName ?? ""} ${e.reason ?? ""}`.toLowerCase().includes(needle));
  const groups = useMemo(() => {
    const out: { day: string; items: AuditEvent[] }[] = [];
    for (const e of shown) {
      const day = istDay(e.occurredAt);
      const last = out[out.length - 1];
      if (last?.day === day) last.items.push(e);
      else out.push({ day, items: [e] });
    }
    return out;
  }, [shown]);

  function toggle(id: number): void {
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="flex min-w-0 flex-col gap-ds-4">
      <div className="flex flex-wrap items-center justify-between gap-ds-3">
        <h1 className="text-h1">Audit log</h1>
        <VerifyBadge />
      </div>
      <div className="flex flex-wrap items-end gap-ds-4" role="group" aria-label="Filters">
        <DateInput id="audit-from" label="Date from" value={fromDate} today={today} onChange={setFromDate} />
        <DateInput id="audit-to" label="Date to" value={toDate} today={today} onChange={setToDate} />
        <div className="flex w-[180px] flex-col gap-1">
          <label htmlFor="audit-what" className="text-small text-text-muted">What</label>
          <Select id="audit-what" value={entityType} onChange={(e) => setEntityType(e.target.value)}>
            <option value="">Everything</option>
            {(types?.entityTypes ?? []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </Select>
        </div>
        <div className="flex w-[200px] flex-col gap-1">
          <label htmlFor="audit-action" className="text-small text-text-muted">Action</label>
          <Select id="audit-action" value={action} onChange={(e) => setAction(e.target.value)}>
            <option value="">Any action</option>
            {(types?.actions ?? []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </Select>
        </div>
        <div className="flex min-w-[200px] flex-[1_1_200px] flex-col gap-1">
          <label htmlFor="audit-search" className="text-small text-text-muted">Search what is shown</label>
          <Input id="audit-search" value={search} onChange={(e) => setSearch(e.target.value)} autoComplete="off" />
        </div>
      </div>

      {query.isError ? (
        <div role="alert" className="flex flex-col items-start gap-ds-3 rounded-md border border-border bg-surface p-ds-4">
          <p className="text-body text-danger">Couldn't load the audit log.</p>
          <Button type="button" variant="outline" onClick={() => void query.refetch()}>
            <RetryIcon size={16} />
            Retry
          </Button>
        </div>
      ) : query.isPending ? (
        <ul aria-busy="true" aria-label="Loading" className="m-0 flex list-none flex-col gap-ds-3 p-0">
          {[0, 1, 2, 3, 4].map((i) => <li key={i} className="h-ds-8 animate-pulse rounded-md bg-surface-sunken" />)}
        </ul>
      ) : groups.length === 0 ? (
        <p className="rounded-md border border-border bg-surface p-ds-6 text-center text-body text-text-muted">{NOTHING_RECORDED}</p>
      ) : (
        <div className="flex flex-col gap-ds-4">
          {groups.map((g) => (
            <section key={g.day} aria-label={dayHeading(g.day)} className="flex flex-col">
              <h2 className="sticky top-0 z-10 m-0 bg-surface py-ds-2 text-small font-semibold text-text-muted">{dayHeading(g.day)}</h2>
              <ol className="m-0 ml-ds-2 flex list-none flex-col border-l border-border p-0">
                {g.items.map((e) => (
                  <EntryRow key={e.id} event={e} expanded={open.has(e.id)} onToggle={() => toggle(e.id)} />
                ))}
              </ol>
            </section>
          ))}
          {query.hasNextPage && (
            <div>
              <Button type="button" variant="outline" disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
                Show older
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function VerifyBadge(): ReactElement | null {
  const verify = useAuditVerify();
  const v = verify.data;
  if (v === undefined) return null;
  if (v.ok) {
    return (
      <p className="m-0 inline-flex items-center gap-ds-2 rounded-md bg-success-tint px-ds-3 py-ds-1 text-small text-success">
        <CheckIcon size={16} />
        Change history verified · {v.checked} {v.checked === 1 ? "entry" : "entries"}
      </p>
    );
  }
  return (
    <p role="alert" className="m-0 inline-flex items-center gap-ds-2 rounded-md bg-danger-tint px-ds-3 py-ds-1 text-small text-danger">
      <WarningIcon size={16} />
      The change history does not match at entry #{v.firstBrokenId}. Someone may have altered it.
    </p>
  );
}

function EntryRow({ event, expanded, onToggle }: { event: AuditEvent; expanded: boolean; onToggle: () => void }): ReactElement {
  const panelId = `audit-entry-${event.id}`;
  const changes = changesOf(event.before, event.after);
  const path = recordPath(event);
  return (
    <li className="relative pl-ds-4">
      <span aria-hidden="true" className="absolute left-0 top-ds-4 size-ds-2 -translate-x-1/2 rounded-full bg-primary" />
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={panelId}
        onClick={onToggle}
        className="flex w-full min-w-0 items-start gap-ds-3 rounded-md px-ds-2 py-ds-2 text-left outline-none hover:bg-surface-sunken focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        <span className="w-[44px] shrink-0 text-small tabular-nums text-text-muted">{istTime(event.occurredAt)}</span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-body font-medium">{event.summary}</span>
          <span className="text-small text-text-muted">
            {event.actorName ?? "System"}
            {event.reason !== null && event.reason !== "" && ` · ${event.reason}`}
          </span>
        </span>
        <ChevronRightIcon size={16} className={`mt-ds-1 shrink-0 text-text-muted transition-transform ${expanded ? "rotate-90" : ""}`} />
      </button>
      {expanded && (
        <div id={panelId} className="mb-ds-2 ml-ds-2 flex flex-col gap-ds-2 rounded-md border border-border bg-surface p-ds-3">
          <h3 className="m-0 text-small font-semibold">What changed</h3>
          {changes.length === 0 ? (
            <p className="m-0 text-small text-text-muted">No field details were recorded for this entry.</p>
          ) : (
            <dl className="m-0 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)] gap-x-ds-4 gap-y-ds-1 text-small">
              <dt className="text-caption text-text-muted">Field</dt>
              <dd className="m-0 text-caption text-text-muted">Before</dd>
              <dd className="m-0 text-caption text-text-muted">After</dd>
              {changes.map((c) => (
                <ChangeLine key={c.key} label={c.label} before={c.before} after={c.after} />
              ))}
            </dl>
          )}
          {path !== undefined && (
            <Link to={path} className="text-small text-primary underline-offset-4 hover:underline">Open record</Link>
          )}
        </div>
      )}
    </li>
  );
}

function ChangeLine({ label, before, after }: { label: string; before: string; after: string }): ReactElement {
  return (
    <>
      <dt className="font-medium">{label}</dt>
      <dd className="m-0 break-words text-text-muted">{before}</dd>
      <dd className="m-0 break-words">{after}</dd>
    </>
  );
}

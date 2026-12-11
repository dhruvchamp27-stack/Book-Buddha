import { DropdownMenu } from "radix-ui";
import { useMemo, useState, type ReactElement } from "react";
import { useNavigate, Link } from "react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { MoneyText } from "@/components/ui/money-text";
import { Select } from "@/components/ui/select";
import { StatusDot, type StatusTone } from "@/components/ui/status-dot";
import { FOCUS_RING, useCurrentBusiness } from "../../../app/BusinessSwitcher.js";
import { formatDateShort } from "../../../lib/date-entry.js";
import { MoreIcon, PlusIcon, RetryIcon, SearchIcon } from "../../../ui/icons.js";
import { useCustomers } from "../../customers/api.js";
import {
  PROJECT_STATUSES,
  STATUS_WORDS,
  marginWords,
  useProjectList,
  useProjectSummary,
  useUpdateProject,
  type ProjectRecord,
  type ProjectStatus,
  type ProjectSummaryRow,
} from "../api.js";
import { ProjectFormPanel } from "../form/ProjectFormPanel.js";

const TH = "h-9 border-b border-border bg-surface-sunken px-ds-2 text-left text-caption font-semibold text-text-muted";
const TD = "h-9 border-b border-border px-ds-2 text-body";
const bar = "rounded-sm bg-surface-sunken motion-safe:animate-pulse";

type StatusFilter = ProjectStatus | "ALL";

const TONES: Record<ProjectStatus, { tone: StatusTone; hollow?: boolean }> = {
  NOT_STARTED: { tone: "neutral", hollow: true },
  IN_PROGRESS: { tone: "info" },
  COMPLETED: { tone: "success" },
  CANCELED: { tone: "neutral" },
};

/** A project's status as a dot and its plain word. */
export function ProjectStatusChip({ status }: { status: ProjectStatus }): ReactElement {
  const t = TONES[status];
  return <StatusDot tone={t.tone} hollow={t.hollow}>{STATUS_WORDS[status]}</StatusDot>;
}

/** /projects: filters, one row per project with its income, costs and margin from the server. */
export function ProjectListPage(): ReactElement {
  const { companyId } = useCurrentBusiness();
  const projects = useProjectList(companyId);
  const summary = useProjectSummary(companyId);
  const customers = useCustomers(companyId);
  const navigate = useNavigate();
  const [status, setStatus] = useState<StatusFilter>("IN_PROGRESS");
  const [customerId, setCustomerId] = useState("");
  const [search, setSearch] = useState("");
  const [panel, setPanel] = useState<{ project?: ProjectRecord } | null>(null);
  const [notice, setNotice] = useState<string | undefined>(undefined);

  const rows = Array.isArray(projects.data) ? projects.data : undefined;
  const customerNames = useMemo(() => new Map((customers.data ?? []).map((c) => [c.id, c.name] as const)), [customers.data]);
  const figures = useMemo(() => new Map((Array.isArray(summary.data) ? summary.data : []).map((s) => [s.projectId, s] as const)), [summary.data]);
  const customerOptions = useMemo(() => {
    const ids = [...new Set((rows ?? []).map((p) => p.customerId))];
    return ids
      .map((id) => ({ id, name: customerNames.get(id) ?? "Unknown customer" }))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
  }, [rows, customerNames]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (rows ?? [])
      .filter((p) => (status === "ALL" || p.status === status) && (customerId === "" || p.customerId === customerId) && (q === "" || p.name.toLowerCase().includes(q)))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
  }, [rows, status, customerId, search]);

  const filtered = status !== "IN_PROGRESS" || customerId !== "" || search !== "";
  const clearFilters = (): void => { setStatus("IN_PROGRESS"); setCustomerId(""); setSearch(""); };

  const newButton = (
    <Button type="button" onClick={() => setPanel({})}>
      <PlusIcon size={16} />
      New project
    </Button>
  );

  let body: ReactElement;
  if (projects.isPending) {
    body = (
      <div>
        <span role="status" className="sr-only">Loading projects</span>
        <div aria-hidden="true" className="flex flex-col gap-ds-2 p-ds-4">
          {Array.from({ length: 8 }, (_, i) => <div key={i} className={`h-9 ${bar}`} />)}
        </div>
      </div>
    );
  } else if (rows === undefined) {
    body = (
      <div role="alert" className="mx-auto flex max-w-[520px] flex-col items-center gap-ds-4 px-ds-4 py-ds-8 text-center">
        <h2 className="text-h2">Couldn't load your projects</h2>
        <p className="text-body text-text-muted">Your projects are safe. Book Buddha couldn't read them just now. Check that the app is still running on this computer, then try again.</p>
        <Button type="button" variant="outline" onClick={() => void projects.refetch()}>
          <RetryIcon size={16} />
          Try again
        </Button>
      </div>
    );
  } else if (rows.length === 0) {
    body = (
      <div className="mx-auto flex max-w-[520px] flex-col items-center gap-ds-4 px-ds-4 py-ds-8 text-center">
        <h2 className="text-h2">No projects yet</h2>
        <p className="text-body text-text-muted">A project follows the money of one job for one customer, such as a book fair, from first invoice to final cost.</p>
        {newButton}
      </div>
    );
  } else {
    body = (
      <>
        <div className="flex flex-wrap items-end gap-ds-4 border-b border-border p-ds-4">
          <div className="flex w-[180px] flex-col gap-1">
            <label htmlFor="project-status-filter" className="text-small text-text-muted">Status</label>
            <Select id="project-status-filter" value={status} onChange={(e) => setStatus(e.target.value as StatusFilter)}>
              <option value="ALL">All</option>
              {PROJECT_STATUSES.map((s) => <option key={s} value={s}>{STATUS_WORDS[s]}</option>)}
            </Select>
          </div>
          <div className="flex w-[220px] flex-col gap-1">
            <label htmlFor="project-customer-filter" className="text-small text-text-muted">Customer</label>
            <Select id="project-customer-filter" value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
              <option value="">All customers</option>
              {customerOptions.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </div>
          <label className="flex h-9 w-[280px] items-center gap-2 rounded-md border border-border-strong bg-surface px-3 text-text-muted shadow-sm focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary">
            <SearchIcon size={16} />
            <input
              type="search" aria-label="Search projects" value={search} onChange={(e) => setSearch(e.target.value)}
              placeholder="Project name"
              className="min-w-0 flex-1 bg-transparent text-body text-text outline-none placeholder:text-text-muted"
            />
          </label>
        </div>
        {notice !== undefined && (
          <p role="alert" className="mx-ds-4 mt-ds-4 rounded-md border border-danger bg-danger-tint px-ds-3 py-ds-2 text-small text-danger">{notice}</p>
        )}
        <div className="overflow-x-auto">
          {shown.length === 0 ? (
            <div className="flex h-[160px] flex-col items-center justify-center gap-ds-2 text-body text-text-muted">
              <p>No projects match these filters.</p>
              {filtered && (
                <button type="button" onClick={clearFilters} className={`inline-flex h-7 items-center rounded-md px-ds-3 text-body-medium text-primary hover:bg-primary-tint ${FOCUS_RING}`}>
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            <table className="w-full min-w-[880px] border-collapse">
              <caption className="sr-only">Projects</caption>
              <thead>
                <tr>
                  <th scope="col" className={TH}>Project</th>
                  <th scope="col" className={`${TH} w-[160px]`}>Customer</th>
                  <th scope="col" className={`${TH} w-[200px]`}>Income vs costs</th>
                  <th scope="col" className={`${TH} w-[100px] text-right`}>Profit margin</th>
                  <th scope="col" className={`${TH} w-[84px]`}>Start</th>
                  <th scope="col" className={`${TH} w-[84px]`}>End</th>
                  <th scope="col" className={`${TH} w-[110px]`}>Status</th>
                  <th scope="col" className={`${TH} w-[48px]`}><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {shown.map((p) => (
                  <Row
                    key={p.id}
                    project={p}
                    customerName={customerNames.get(p.customerId) ?? "—"}
                    figures={figures.get(p.id)}
                    onOpen={() => void navigate(`/projects/${encodeURIComponent(p.id)}`)}
                    onEdit={() => setPanel({ project: p })}
                    onNotice={setNotice}
                  />
                ))}
              </tbody>
            </table>
          )}
        </div>
      </>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-ds-6">
      <div className="flex flex-wrap items-end gap-ds-4">
        <h1 className="min-w-0 flex-[1_1_240px] text-h1">Projects</h1>
        {rows !== undefined && rows.length > 0 && newButton}
      </div>
      <section aria-label="Project list" aria-busy={projects.isPending} className="overflow-hidden rounded-md border border-border bg-surface shadow-md">
        {body}
      </section>
      {companyId !== null && panel !== null && (
        <ProjectFormPanel
          open
          companyId={companyId}
          {...(panel.project !== undefined ? { project: panel.project } : {})}
          onClose={() => setPanel(null)}
          onSaved={() => { setPanel(null); setNotice(undefined); }}
        />
      )}
    </div>
  );
}

function Row({ project, customerName, figures, onOpen, onEdit, onNotice }: {
  project: ProjectRecord;
  customerName: string;
  figures: ProjectSummaryRow | undefined;
  onOpen: () => void;
  onEdit: () => void;
  onNotice: (message: string | undefined) => void;
}): ReactElement {
  // Only for the width of the thin bars; every figure shown is the server's.
  const widest = figures === undefined ? 0 : Math.max(figures.incomePaise, figures.costsPaise);
  const pct = (paise: number): string => (widest <= 0 ? "0%" : `${Math.max(0, Math.min(100, (paise / widest) * 100))}%`);
  return (
    <tr className="cursor-pointer hover:bg-surface-sunken" onClick={onOpen}>
      <td className={`${TD} max-w-0 truncate`} title={project.name}>
        <Link to={`/projects/${encodeURIComponent(project.id)}`} onClick={(e) => e.stopPropagation()} className={`text-primary underline ${FOCUS_RING}`}>{project.name}</Link>
      </td>
      <td className={`${TD} truncate`}>{customerName}</td>
      <td className={TD}>
        {figures === undefined ? <span className="text-text-muted">—</span> : (
          <div className="flex flex-col gap-1 py-1">
            <div className="flex items-center gap-ds-2">
              <span aria-hidden="true" className="h-1.5 flex-1 rounded-pill bg-surface-sunken"><span className="block h-full rounded-pill bg-success" style={{ width: pct(figures.incomePaise) }} /></span>
              <span className="w-[84px] text-right text-small"><span className="sr-only">Income </span><MoneyText paise={figures.incomePaise} /></span>
            </div>
            <div className="flex items-center gap-ds-2">
              <span aria-hidden="true" className="h-1.5 flex-1 rounded-pill bg-surface-sunken"><span className="block h-full rounded-pill bg-neutral" style={{ width: pct(figures.costsPaise) }} /></span>
              <span className="w-[84px] text-right text-small"><span className="sr-only">Costs </span><MoneyText paise={figures.costsPaise} /></span>
            </div>
          </div>
        )}
      </td>
      <td className={`${TD} text-right tabular-nums`}>{figures === undefined ? "—" : marginWords(figures.marginBasisPoints)}</td>
      <td className={`${TD} tabular-nums`}>{formatDateShort(project.startsAt) || "—"}</td>
      <td className={`${TD} tabular-nums`}>{formatDateShort(project.endsAt) || "—"}</td>
      <td className={TD}><ProjectStatusChip status={project.status} /></td>
      <td className={`${TD} text-right`} onClick={(e) => e.stopPropagation()}>
        <RowMenu project={project} onEdit={onEdit} onNotice={onNotice} />
      </td>
    </tr>
  );
}

const itemClass =
  "flex min-h-9 cursor-pointer select-none items-center gap-2 rounded-sm px-3 text-body outline-none " +
  "data-[highlighted]:bg-surface-sunken data-[highlighted]:outline-2 data-[highlighted]:-outline-offset-2 data-[highlighted]:outline-primary";

function RowMenu({ project, onEdit, onNotice }: { project: ProjectRecord; onEdit: () => void; onNotice: (message: string | undefined) => void }): ReactElement {
  const update = useUpdateProject(project.id);
  const change = (next: ProjectStatus): void => {
    onNotice(undefined);
    // mutateAsync, not mutate's callbacks: the row may leave the list (filtered out) before the answer arrives.
    update.mutateAsync({ status: next }).then(
      () => { toast.success(`${project.name} is now ${STATUS_WORDS[next].toLowerCase()}.`); },
      (error: unknown) => { onNotice(error instanceof Error ? error.message : "Something went wrong. Try again."); },
    );
  };
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        aria-label={`More actions for ${project.name}`}
        disabled={update.isPending}
        className={`inline-flex size-7 items-center justify-center rounded-md text-text-muted hover:bg-surface-sunken hover:text-text ${FOCUS_RING}`}
      >
        <MoreIcon size={16} />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={4} className="z-50 min-w-[200px] rounded-md border border-border bg-surface p-1 shadow-lg">
          <DropdownMenu.Item className={itemClass} onSelect={onEdit}>Edit</DropdownMenu.Item>
          <DropdownMenu.Separator className="my-1 h-px bg-border" />
          {PROJECT_STATUSES.filter((s) => s !== project.status).map((s) => (
            <DropdownMenu.Item key={s} className={itemClass} onSelect={() => change(s)}>Mark as {STATUS_WORDS[s]}</DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

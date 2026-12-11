import { useState, type ReactElement } from "react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { StatusDot, type StatusTone } from "@/components/ui/status-dot";
import { useCurrentBusiness } from "../../../app/BusinessSwitcher.js";
import { ApiError } from "../../../lib/api.js";
import { formatDate } from "../../../lib/format.js";
import { ChevronDownIcon } from "../../../ui/icons.js";
import { useCustomerNames } from "../../invoices/api.js";
import { ReceivePaymentPanel } from "../../payments/receive/ReceivePaymentPanel.js";
import { WhichInvoiceDialog } from "../../payments/receive/WhichInvoiceDialog.js";
import { PROJECT_STATUSES, STATUS_WORDS, useUpdateProject, type ProjectRecord, type ProjectStatus } from "../api.js";

const TONE: Record<ProjectStatus, StatusTone> = { NOT_STARTED: "neutral", IN_PROGRESS: "info", COMPLETED: "success", CANCELED: "neutral" };

/**
 * The new-document paths the "Add to project" menu opens (router.tsx). Receive payment is not a path: it opens the same
 * "which invoice" step and Receive payment panel the customer page uses, for the project's customer.
 */
export function addToProjectLinks(project: Pick<ProjectRecord, "id">): ReadonlyArray<{ label: string; to: string }> {
  const id = encodeURIComponent(project.id);
  return [
    { label: "Invoice", to: `/invoices/new?projectId=${id}` },
    { label: "Expense", to: `/expenses/new?projectId=${id}` },
    { label: "Bill", to: `/bills/new?projectId=${id}` },
  ];
}

const CLOSED_REASON = "This project is closed. Reopen it to add new documents.";

const dateWords = (project: ProjectRecord): string => {
  if (project.startsAt && project.endsAt) return `${formatDate(project.startsAt)} to ${formatDate(project.endsAt)}`;
  if (project.startsAt) return `From ${formatDate(project.startsAt)}`;
  if (project.endsAt) return `Until ${formatDate(project.endsAt)}`;
  return "No dates set";
};

export function ProjectHeader({ project, onEdit }: { project: ProjectRecord; onEdit?: (project: ProjectRecord) => void }): ReactElement {
  const { companyId } = useCurrentBusiness();
  const customers = useCustomerNames(companyId);
  const update = useUpdateProject(project.id);
  const [problem, setProblem] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [receiveFor, setReceiveFor] = useState<string | null>(null);
  const closed = project.status === "COMPLETED" || project.status === "CANCELED";
  const customerName = customers.get(project.customerId);

  function pick(status: ProjectStatus): void {
    if (status === project.status) return;
    setProblem(null);
    update.mutate(
      { status },
      { onError: (e) => setProblem(e instanceof ApiError && e.status < 500 ? e.message : "The status could not be changed. Try again.") },
    );
  }

  return (
    <header className="flex flex-col gap-ds-2">
      <Link to="/projects" className="text-small text-text-muted hover:text-text">
        All projects
      </Link>
      <div className="flex flex-wrap items-center gap-ds-4">
        <h1 className="m-0 text-h1">{project.name}</h1>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="outline" size="sm" aria-label={`Status: ${STATUS_WORDS[project.status]}. Change status`} disabled={update.isPending}>
              <StatusDot tone={TONE[project.status]}>{STATUS_WORDS[project.status]}</StatusDot>
              <ChevronDownIcon />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            {PROJECT_STATUSES.map((s) => (
              <DropdownMenuItem key={s} onSelect={() => pick(s)}>
                {STATUS_WORDS[s]}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <div className="ml-auto flex items-center gap-ds-2">
          <Button type="button" variant="outline" onClick={() => onEdit?.(project)} disabled={onEdit === undefined}>
            Edit
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button">
                Add to project
                <ChevronDownIcon />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {addToProjectLinks(project).map((item) =>
                closed ? (
                  <DropdownMenuItem key={item.label} disabled>
                    {item.label}
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem key={item.label} asChild>
                    <Link to={item.to}>{item.label}</Link>
                  </DropdownMenuItem>
                ),
              )}
              <DropdownMenuItem onSelect={() => setChoosing(true)}>Receive payment</DropdownMenuItem>
              {closed && <p className="m-0 max-w-[240px] px-ds-3 py-ds-2 text-small text-text-muted">{CLOSED_REASON}</p>}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      <p className="m-0 flex flex-wrap items-center gap-ds-2 text-body text-text-muted">
        <Link to={`/customers/${encodeURIComponent(project.customerId)}/statement`} className="text-primary underline">
          {customerName ?? "Customer"}
        </Link>
        <span aria-hidden="true">·</span>
        <span>{dateWords(project)}</span>
      </p>
      <WhichInvoiceDialog
        customerId={project.customerId}
        customerName={customerName ?? "this customer"}
        open={choosing}
        onOpenChange={setChoosing}
        onPick={(invoiceId) => {
          setChoosing(false);
          setReceiveFor(invoiceId);
        }}
      />
      <ReceivePaymentPanel invoiceId={receiveFor ?? ""} open={receiveFor !== null} onOpenChange={(open) => !open && setReceiveFor(null)} />
      {problem !== null && (
        <p role="alert" className="m-0 text-small text-danger">
          {problem}
        </p>
      )}
    </header>
  );
}

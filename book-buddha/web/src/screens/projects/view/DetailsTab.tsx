import type { ReactElement } from "react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { useCurrentBusiness } from "../../../app/BusinessSwitcher.js";
import { formatDate } from "../../../lib/format.js";
import { useCustomerNames } from "../../invoices/api.js";
import { STATUS_WORDS, type ProjectRecord } from "../api.js";

/** Read-only facts of the project. Changing them is the Edit panel's job. */
export function DetailsTab({ project, onEdit }: { project: ProjectRecord; onEdit?: (project: ProjectRecord) => void }): ReactElement {
  const { companyId } = useCurrentBusiness();
  const customers = useCustomerNames(companyId);
  const items: Array<[string, ReactElement | string]> = [
    ["Name", project.name],
    [
      "Customer",
      <Link key="c" to={`/customers/${encodeURIComponent(project.customerId)}/statement`} className="text-primary underline">
        {customers.get(project.customerId) ?? "Customer"}
      </Link>,
    ],
    ["Start", formatDate(project.startsAt)],
    ["End", formatDate(project.endsAt)],
    ["Status", STATUS_WORDS[project.status]],
    ["Notes", project.notes && project.notes.trim() !== "" ? project.notes : "—"],
  ];
  return (
    <section aria-label="Project details" className="flex max-w-[640px] flex-col gap-ds-4 rounded-md border border-border bg-surface p-ds-4">
      <div className="flex items-center justify-between gap-ds-4">
        <h2 className="m-0 text-h3">Details</h2>
        <Button type="button" variant="outline" size="sm" onClick={() => onEdit?.(project)} disabled={onEdit === undefined}>
          Edit
        </Button>
      </div>
      <dl className="m-0 grid grid-cols-[120px_1fr] gap-x-ds-4 gap-y-ds-3">
        {items.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-small text-text-muted">{label}</dt>
            <dd className="m-0 whitespace-pre-wrap text-body">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

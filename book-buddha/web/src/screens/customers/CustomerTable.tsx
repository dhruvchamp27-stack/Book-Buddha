import { DropdownMenu } from "radix-ui";
import type { KeyboardEvent, MouseEvent, ReactElement } from "react";
import { Link, useNavigate } from "react-router";
import { Tip } from "@/components/ui/tooltip";
import { FOCUS_RING } from "../../app/BusinessSwitcher.js";
import { MoreIcon } from "../../ui/icons.js";
import type { CustomerRow } from "./api.js";

const dash = "—";

export function CustomerStatusChip({ active }: { active: boolean }): ReactElement {
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-pill px-2 py-0.5 text-caption shadow-sm ${
        active ? "bg-success-tint text-success" : "bg-neutral-tint text-neutral"
      }`}
    >
      <span aria-hidden="true" className={`size-1.5 rounded-full ${active ? "bg-current" : "border-[1.5px] border-current"}`} />
      {active ? "Active" : "Inactive"}
    </span>
  );
}

const itemClass =
  "flex min-h-9 cursor-pointer select-none items-center gap-2 rounded-sm px-3 text-body outline-none " +
  "data-[highlighted]:bg-surface-sunken data-[highlighted]:outline-2 data-[highlighted]:-outline-offset-2 data-[highlighted]:outline-primary";

function RowMenu({
  row,
  onEdit,
  onToggleActive,
  onDelete,
}: {
  row: CustomerRow;
  onEdit: (row: CustomerRow) => void;
  onToggleActive: (row: CustomerRow) => void;
  onDelete: (row: CustomerRow) => void;
}): ReactElement {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        aria-label={`More actions for ${row.name}`}
        className={`inline-flex size-7 items-center justify-center rounded-md text-text-muted hover:bg-surface-sunken hover:text-text ${FOCUS_RING}`}
      >
        <MoreIcon size={16} />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={4} className="z-50 min-w-[200px] rounded-md border border-border bg-surface p-1 shadow-lg">
          <DropdownMenu.Item className={itemClass} onSelect={() => onEdit(row)}>
            Edit
          </DropdownMenu.Item>
          <DropdownMenu.Item className={itemClass} onSelect={() => onToggleActive(row)}>
            {row.active ? "Mark inactive" : "Mark active"}
          </DropdownMenu.Item>
          <DropdownMenu.Separator className="my-1 h-px bg-border" />
          <DropdownMenu.Item className={`${itemClass} text-danger`} onSelect={() => onDelete(row)}>
            Delete
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

const cell = "overflow-hidden whitespace-nowrap border-b border-border px-ds-2 text-body";
const head = "sticky top-0 z-10 whitespace-nowrap border-b border-border bg-surface-sunken px-ds-2 py-ds-2 text-left text-caption text-text-muted";

/**
 * The customer table. A row opens the edit form (click, or Enter on the row). The name is a real link so a
 * keyboard or screen-reader user can reach it, and the "…" menu holds Edit, Mark inactive/active and Delete.
 */
export function CustomerTable({
  rows,
  direction,
  onToggleSort,
  onToggleActive,
  onDelete,
}: {
  rows: readonly CustomerRow[];
  direction: "asc" | "desc";
  onToggleSort: () => void;
  onToggleActive: (row: CustomerRow) => void;
  onDelete: (row: CustomerRow) => void;
}): ReactElement {
  const navigate = useNavigate();
  const open = (row: CustomerRow): void => void navigate(`/customers/${encodeURIComponent(row.id)}/edit`);

  const onRowClick = (e: MouseEvent<HTMLTableRowElement>, row: CustomerRow): void => {
    if ((e.target as HTMLElement).closest("a, button")) return;
    open(row);
  };
  const onRowKey = (e: KeyboardEvent<HTMLTableRowElement>, row: CustomerRow): void => {
    if (e.key === "Enter" && e.target === e.currentTarget) open(row);
  };

  return (
    <div className="max-h-[560px] overflow-auto" style={{ ["--row-h" as string]: "40px" }}>
      <table className="w-full min-w-[860px] table-fixed border-collapse">
        <colgroup>
          <col style={{ width: 120 }} />
          <col />
          <col style={{ width: 130 }} />
          <col style={{ width: 140 }} />
          <col style={{ width: 220 }} />
          <col style={{ width: 110 }} />
          <col style={{ width: 48 }} />
        </colgroup>
        <thead>
          <tr>
            <th scope="col" className={head}>Customer No.</th>
            <th scope="col" className={head} aria-sort={direction === "asc" ? "ascending" : "descending"}>
              <button type="button" onClick={onToggleSort} className={`inline-flex items-center gap-1 rounded-sm ${FOCUS_RING}`}>
                {`Name ${direction === "asc" ? "▲" : "▼"}`}
              </button>
            </th>
            <th scope="col" className={head}>Classification</th>
            <th scope="col" className={head}>Phone</th>
            <th scope="col" className={head}>Email</th>
            <th scope="col" className={head}>Status</th>
            <th scope="col" className={head}>
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.id}
              tabIndex={0}
              onClick={(e) => onRowClick(e, row)}
              onKeyDown={(e) => onRowKey(e, row)}
              className={`cursor-pointer hover:bg-primary-tint focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary ${row.active ? "" : "text-text-muted"}`}
            >
              <td className={cell} style={{ height: "var(--row-h)" }}>
                <Tip whenTruncated label={row.customerNumber ?? undefined}><span className="block truncate">{row.customerNumber ?? dash}</span></Tip>
              </td>
              <td className={cell} style={{ height: "var(--row-h)" }}>
                <Tip whenTruncated label={row.name}>
                <Link
                  to={`/customers/${encodeURIComponent(row.id)}/edit`}
                  className={`block truncate rounded-sm text-body-medium text-primary hover:underline ${FOCUS_RING}`}
                >
                  {row.name}
                </Link>
                </Tip>
              </td>
              <td className={cell} style={{ height: "var(--row-h)" }}>{row.classification ?? dash}</td>
              <td className={cell} style={{ height: "var(--row-h)" }}>{row.phone ?? dash}</td>
              <td className={cell} style={{ height: "var(--row-h)" }}>
                <Tip whenTruncated label={row.email ?? undefined}><span className="block truncate">{row.email ?? dash}</span></Tip>
              </td>
              <td className={cell} style={{ height: "var(--row-h)" }}>
                <CustomerStatusChip active={row.active} />
              </td>
              <td
                className={`${cell} !px-1 text-right`}
                style={{ height: "var(--row-h)" }}
                // The menu opens in a portal but its events still bubble here: keep them off the row.
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => e.stopPropagation()}
              >
                <RowMenu row={row} onEdit={open} onToggleActive={onToggleActive} onDelete={onDelete} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

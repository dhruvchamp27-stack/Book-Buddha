import { createColumnHelper, tableFeatures, useTable } from "@tanstack/react-table";
import { useEffect, useMemo, useRef, type ReactElement, type ReactNode } from "react";
import { FOCUS_RING } from "../../app/BusinessSwitcher.js";
import { formatDate, formatRupees } from "../../lib/format.js";
import { ChevronLeftIcon, ChevronRightIcon } from "../../ui/icons.js";
import { dayDiff, effectiveStatus, overdueDays, sumGiven, type InvoiceRow } from "./api.js";
import { RowMenu } from "./RowMenu.js";
import { StatusChip } from "./StatusChip.js";

const features = tableFeatures({});
const col = createColumnHelper<typeof features, InvoiceRow>();

export type Density = "comfortable" | "compact";

export interface InvoiceTableProps {
  /** The rows of this page. */
  rows: readonly InvoiceRow[];
  /** Every shown row (all pages): the totals row adds these up. */
  allRows: readonly InvoiceRow[];
  customers: ReadonlyMap<string, string>;
  fairs: ReadonlyMap<string, string>;
  /** The app's date (GET /settings/today); undefined while unknown. */
  today: string | undefined;
  selected: ReadonlySet<string>;
  onToggle: (id: string) => void;
  onToggleAll: (ids: string[], on: boolean) => void;
  /** An action button or menu item that needs a screen that does not exist yet. */
  onAction: (label: string, row: InvoiceRow) => void;
  density?: Density;
}

const ROW_ACTION: Record<string, string> = { DRAFT: "Continue", ISSUED: "Receive payment", PARTLY_PAID: "Receive payment" };

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

const buttonGhost = `inline-flex h-7 items-center rounded-md px-ds-3 text-small font-bold text-primary hover:bg-primary-tint ${FOCUS_RING}`;
/**
 * Call a column's header/cell renderer directly. TanStack's flexRender would mount each renderer as a component,
 * and these renderers are rebuilt whenever the selection changes, which would remount the DOM and drop keyboard focus.
 */
function renderDef<C>(def: unknown, context: C): ReactNode {
  return typeof def === "function" ? (def as (c: C) => ReactNode)(context) : (def as ReactNode);
}

const num = "text-right [font-variant-numeric:tabular-nums_lining-nums] whitespace-nowrap";

function DueCell({ row, today }: { row: InvoiceRow; today: string | undefined }): ReactElement {
  if (!row.dueDate) return <span className="text-text-muted">No due date</span>;
  const status = effectiveStatus(row);
  const open = status === "ISSUED" || status === "PARTLY_PAID";
  const late = open ? overdueDays(row, today) : null;
  let note: ReactElement | null = null;
  if (late !== null) {
    note = <span className="text-caption text-danger">{`Overdue · ${plural(late, "day", "days")}`}</span>;
  } else if (open && today) {
    const left = dayDiff(today, row.dueDate);
    if (left >= 0) {
      note = <span className="text-caption text-text-muted">{left === 0 ? "Due today" : `Due in ${plural(left, "day", "days")}`}</span>;
    }
  }
  return (
    <span className="flex flex-col leading-4">
      <span>{formatDate(row.dueDate)}</span>
      {note}
    </span>
  );
}

export function InvoiceTable({
  rows,
  allRows,
  customers,
  fairs,
  today,
  selected,
  onToggle,
  onToggleAll,
  onAction,
  density = "comfortable",
}: InvoiceTableProps): ReactElement {
  const pageIds = useMemo(() => rows.map((r) => r.id), [rows]);
  const selectedHere = pageIds.filter((id) => selected.has(id)).length;
  const allOn = pageIds.length > 0 && selectedHere === pageIds.length;
  const headerBox = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (headerBox.current) headerBox.current.indeterminate = selectedHere > 0 && !allOn;
  }, [selectedHere, allOn]);

  const columns = useMemo(
    () => [
      col.display({
        id: "select",
        header: () => (
          <input
            ref={headerBox}
            type="checkbox"
            aria-label="Select all shown invoices"
            checked={allOn}
            onChange={() => onToggleAll(pageIds, !allOn)}
            className="size-4 cursor-pointer accent-primary"
          />
        ),
        cell: ({ row }) => (
          <input
            type="checkbox"
            aria-label={`Select ${row.original.number}`}
            checked={selected.has(row.original.id)}
            onChange={() => onToggle(row.original.id)}
            className="size-4 cursor-pointer accent-primary"
          />
        ),
      }),
      col.display({ id: "date", header: "Date", cell: ({ row }) => formatDate(row.original.invoiceDate) }),
      col.display({
        id: "number",
        header: "Number",
        cell: ({ row }) => {
          const cancelled = effectiveStatus(row.original) === "CANCELLED";
          return (
            <button
              type="button"
              onClick={() => onAction("View", row.original)}
              className={`rounded-sm font-bold text-primary hover:underline ${FOCUS_RING} ${cancelled ? "line-through" : ""}`}
            >
              {row.original.number}
            </button>
          );
        },
      }),
      col.display({
        id: "customer",
        header: "Customer",
        cell: ({ row }) => customers.get(row.original.customerId) ?? "—",
      }),
      col.display({
        id: "fair",
        header: "Fair",
        cell: ({ row }) => (row.original.fairId ? (fairs.get(row.original.fairId) ?? "—") : "—"),
      }),
      col.display({ id: "due", header: "Due", cell: ({ row }) => <DueCell row={row.original} today={today} /> }),
      col.display({ id: "amount", header: "Amount (₹)", cell: ({ row }) => formatRupees(row.original.totalPaise) }),
      col.display({
        id: "balance",
        header: "Balance due (₹)",
        cell: ({ row }) => {
          const r = row.original;
          if (effectiveStatus(r) === "CANCELLED") return "—";
          return <span className={(r.balanceDuePaise ?? 0) > 0 ? "font-bold" : ""}>{formatRupees(r.balanceDuePaise)}</span>;
        },
      }),
      col.display({ id: "status", header: "Status", cell: ({ row }) => <StatusChip status={effectiveStatus(row.original)} /> }),
      col.display({
        id: "action",
        header: "Action",
        cell: ({ row }) => {
          const r = row.original;
          const label = ROW_ACTION[effectiveStatus(r)] ?? "View";
          return (
            <span className="inline-flex items-center justify-end gap-1">
              <button type="button" onClick={() => onAction(label, r)} className={buttonGhost}>
                {label}
              </button>
              <RowMenu row={r} onAction={onAction} />
            </span>
          );
        },
      }),
    ],
    [allOn, pageIds, selected, customers, fairs, today, onToggle, onToggleAll, onAction],
  );

  const table = useTable({ features, columns, data: rows as InvoiceRow[], getRowId: (r) => r.id });

  const totalAmount = sumGiven(allRows, (r) => r.totalPaise);
  const totalBalance = sumGiven(allRows, (r) => r.balanceDuePaise);
  const rightAligned = new Set(["amount", "balance"]);

  return (
    <div className="max-h-[560px] overflow-auto" style={{ ["--row-h" as string]: density === "compact" ? "32px" : "40px" }}>
      <table className="w-full min-w-[1040px] border-collapse">
        <thead>
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id}>
              {group.headers.map((header) => (
                <th
                  key={header.id}
                  scope="col"
                  className={`sticky top-0 z-10 whitespace-nowrap border-b border-border bg-surface-sunken px-ds-3 py-ds-2 text-caption text-text-muted ${
                    rightAligned.has(header.column.id) ? "text-right" : header.column.id === "action" ? "text-right" : "text-left"
                  } ${header.column.id === "select" ? "w-10" : ""}`}
                >
                  {header.isPlaceholder ? null : renderDef(header.column.columnDef.header, header.getContext())}
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.map((row) => {
            const r = row.original;
            const cancelled = effectiveStatus(r) === "CANCELLED";
            return (
              <tr
                key={row.id}
                className={`hover:bg-primary-tint ${selected.has(r.id) ? "bg-primary-tint" : ""} ${cancelled ? "text-text-muted" : ""}`}
              >
                {row.getAllCells().map((cell) => (
                  <td
                    key={cell.id}
                    style={{ height: "var(--row-h)" }}
                    className={`max-w-[240px] truncate whitespace-nowrap border-b border-border px-ds-3 text-body ${
                      rightAligned.has(cell.column.id) ? num : cell.column.id === "action" ? "text-right" : ""
                    } ${cell.column.id === "fair" ? "text-text-muted" : ""}`}
                  >
                    {renderDef(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="bg-surface-sunken font-bold">
            <td className="px-ds-3 py-ds-2" />
            <td colSpan={5} className="px-ds-3 py-ds-2">{`Total · ${plural(allRows.length, "invoice", "invoices")} shown`}</td>
            <td className={`px-ds-3 py-ds-2 ${num}`}>{formatRupees(totalAmount)}</td>
            <td className={`px-ds-3 py-ds-2 ${num}`}>{formatRupees(totalBalance)}</td>
            <td colSpan={2} />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

const pageButton = `inline-flex size-7 items-center justify-center rounded-md text-text-muted hover:bg-surface-sunken disabled:opacity-50 disabled:hover:bg-transparent ${FOCUS_RING}`;

/** "Showing 1–25 of 61" with previous / next. Rows per page is fixed at 25 here. */
export function Pager({
  page,
  pageSize,
  total,
  onPage,
}: {
  /** 1-based */
  page: number;
  pageSize: number;
  total: number;
  onPage: (page: number) => void;
}): ReactElement {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <div className="flex flex-wrap items-center gap-ds-4 border-t border-border px-ds-4 py-ds-3 text-small text-text-muted">
      <span>{`Showing ${from}–${to} of ${total}`}</span>
      <span className="ml-auto inline-flex items-center gap-1">
        <button type="button" aria-label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)} className={pageButton}>
          <ChevronLeftIcon size={16} />
        </button>
        <span aria-current="page" className="inline-flex h-7 min-w-7 items-center justify-center rounded-md bg-primary-tint px-1 font-bold text-primary">
          {page}
        </span>
        <button type="button" aria-label="Next page" disabled={page >= pages} onClick={() => onPage(page + 1)} className={pageButton}>
          <ChevronRightIcon size={16} />
        </button>
      </span>
    </div>
  );
}

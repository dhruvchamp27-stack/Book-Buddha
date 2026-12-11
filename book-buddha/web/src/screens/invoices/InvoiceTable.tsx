import { createColumnHelper, tableFeatures, useTable } from "@tanstack/react-table";
import { useEffect, useMemo, useRef, type ReactElement, type ReactNode } from "react";
import { FOCUS_RING } from "../../app/BusinessSwitcher.js";
import { formatDate, formatRupees } from "../../lib/format.js";
import { Tip } from "@/components/ui/tooltip";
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
  projects: ReadonlyMap<string, string>;
  /**
   * Business names by id. Passed ONLY while "All businesses" is chosen: its presence adds the Business column
   * (after Customer); undefined = one business chosen = no such column. An id missing from the map shows "—".
   */
  businesses?: ReadonlyMap<string, string> | undefined;
  /** The app's date (GET /settings/today); undefined while unknown. */
  today: string | undefined;
  selected: ReadonlySet<string>;
  onToggle: (id: string) => void;
  onToggleAll: (ids: string[], on: boolean) => void;
  /** A row action: "Open" (number link or row click), "View", "Continue editing", "Receive payment", "See payments", "Print", "Cancel invoice…". */
  onAction: (label: string, row: InvoiceRow) => void;
  density?: Density;
}

const ROW_ACTION: Record<string, string> = { DRAFT: "Continue editing", ISSUED: "Receive payment", PARTLY_PAID: "Receive payment" };

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

const buttonGhost = `inline-flex h-7 items-center whitespace-nowrap rounded-md px-2 text-body-medium text-primary hover:bg-primary-tint ${FOCUS_RING}`;
/**
 * Call a column's header/cell renderer directly. TanStack's flexRender would mount each renderer as a component,
 * and these renderers are rebuilt whenever the selection changes, which would remount the DOM and drop keyboard focus.
 */
function renderDef<C>(def: unknown, context: C): ReactNode {
  return typeof def === "function" ? (def as (c: C) => ReactNode)(context) : (def as ReactNode);
}

/**
 * Column widths (px, fixed layout; Customer takes what is left) and when each column shows. The table answers to its own
 * card's width (container query), not the window's, so it fits whether the menu is open or a rail.
 * Arithmetic (Dhruv, 5 Dec: Customer never under 160, Due folded into Status). Card widths are measured with the
 * page's vertical scrollbar showing (15px), e.g. window 1280 + menu open = card 959; window 1440 = card 1119.
 *   always shown: select 36 + date 96 + number 120 + amount 108 + balance 124 + status 144 + action 162 = 790
 *   with Project (160):                                                                                      = 950
 *   TABLE_MIN_WIDTH = shown columns + 160 for Customer: 950 without Project, 1110 with Project.
 *   Card 959 (window 1280, menu open): 790 fixed, Customer = 169. Project is hidden (959 < 1110).
 *   Card 1119 (window 1440, menu open): Project shown (>= 1110), 950 fixed, Customer = 169.
 *   Under 950 of card the table scrolls inside its card; the page never does.
 *   Measured (Segoe UI fallback): number text <= 96, Action buttons 154 + 8 cell padding = 162, status content 128.
 * Change a width here and the two min-w values and the Project breakpoint below must be redone from this sum.
 * "All businesses" adds the Business column (120, always shown, S36-5): everything above moves up by 120, so
 *   the table's own minimum is 1070 (1230 with Project) and Project shows from 1230 of card, so Customer still gets 160.
 */
const PROJECT_COL = ["project", 160, "hidden @min-[1110px]:table-column"] as const;
const PROJECT_COL_WITH_BUSINESS = ["project", 160, "hidden @min-[1230px]:table-column"] as const;
function columnWidths(withBusiness: boolean): ReadonlyArray<readonly [id: string, width: number | undefined, show: string]> {
  return [
    ["select", 36, ""],
    ["date", 96, ""],
    ["number", 120, ""],
    ["customer", undefined, ""],
    ...(withBusiness ? ([["business", 120, ""]] as const) : []),
    withBusiness ? PROJECT_COL_WITH_BUSINESS : PROJECT_COL,
    ["amount", 108, ""],
    ["balance", 124, ""],
    ["status", 144, ""],
    ["action", 162, ""],
  ];
}
const PROJECT_CELL = "hidden @min-[1110px]:table-cell";
const PROJECT_CELL_WITH_BUSINESS = "hidden @min-[1230px]:table-cell";

const num = "text-right [font-variant-numeric:tabular-nums_lining-nums] whitespace-nowrap";

/** The status chip, with the due note under it (QuickBooks-style): overdue days, due in N days, or the due date itself. */
function StatusCell({ row, today }: { row: InvoiceRow; today: string | undefined }): ReactElement {
  const status = effectiveStatus(row);
  const chip = <StatusChip status={status} />;
  // Paid and cancelled invoices are settled: the chip says it all, no due note under it.
  if (status === "PAID" || status === "CANCELLED") return chip;
  if (!row.dueDate) {
    return (
      <span className="flex flex-col items-start gap-0.5 leading-4">
        {chip}
        <span className="text-caption text-text-muted">No due date</span>
      </span>
    );
  }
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
    <span className="flex flex-col items-start gap-0.5 leading-4">
      {chip}
      {note ?? <span className="text-caption text-text-muted">{`Due ${formatDate(row.dueDate)}`}</span>}
    </span>
  );
}

export function InvoiceTable({
  rows,
  allRows,
  customers,
  projects,
  businesses,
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

  const withBusiness = businesses !== undefined;
  const HIDE: Record<string, string> = { project: withBusiness ? PROJECT_CELL_WITH_BUSINESS : PROJECT_CELL };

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
        // No strikethrough anywhere in the app (Dhruv, 5 Dec): a cancelled row says so in its status chip.
        cell: ({ row }) => {
          return (
            <Tip whenTruncated label={row.original.number}>
              <button
                type="button"
                onClick={() => onAction("Open", row.original)}
                className={`block max-w-full truncate rounded-sm text-body-medium hover:underline ${FOCUS_RING} ${
                  effectiveStatus(row.original) === "CANCELLED" ? "text-text-muted" : "text-primary"
                }`}
              >
                {row.original.number}
              </button>
            </Tip>
          );
        },
      }),
      col.display({
        id: "customer",
        header: "Customer",
        cell: ({ row }) => {
          const name = customers.get(row.original.customerId) ?? "—";
          return <Tip whenTruncated label={name}><span className="block truncate">{name}</span></Tip>;
        },
      }),
      ...(businesses
        ? [
            col.display({
              id: "business",
              header: "Business",
              cell: ({ row }) => {
                const name = businesses.get(row.original.businessId) ?? "—";
                return <Tip whenTruncated label={name}><span className="block truncate">{name}</span></Tip>;
              },
            }),
          ]
        : []),
      col.display({
        id: "project",
        header: "Project",
        cell: ({ row }) => {
          const name = row.original.projectId ? (projects.get(row.original.projectId) ?? "—") : "—";
          return <Tip whenTruncated label={name}><span className="block truncate">{name}</span></Tip>;
        },
      }),
      col.display({ id: "amount", header: "Amount (₹)", cell: ({ row }) => formatRupees(row.original.totalPaise) }),
      col.display({
        id: "balance",
        header: "Balance due (₹)",
        cell: ({ row }) => {
          const r = row.original;
          // A cancelled invoice owes nothing: the balance cell is left blank.
          if (effectiveStatus(r) === "CANCELLED") return null;
          return <span className={(r.balanceDuePaise ?? 0) > 0 ? "text-text" : "text-text-muted"}>{formatRupees(r.balanceDuePaise)}</span>;
        },
      }),
      col.display({ id: "status", header: "Status", cell: ({ row }) => <StatusCell row={row.original} today={today} /> }),
      col.display({
        id: "action",
        header: "Action",
        cell: ({ row }) => {
          const r = row.original;
          const label = ROW_ACTION[effectiveStatus(r)] ?? "View";
          return (
            <span className="inline-flex items-center justify-end gap-0.5">
              <button type="button" onClick={() => onAction(label, r)} className={buttonGhost}>
                {label}
              </button>
              <RowMenu row={r} onAction={onAction} />
            </span>
          );
        },
      }),
    ],
    [allOn, pageIds, selected, customers, projects, businesses, today, onToggle, onToggleAll, onAction],
  );

  const table = useTable({ features, columns, data: rows as InvoiceRow[], getRowId: (r) => r.id });

  const totalAmount = sumGiven(allRows, (r) => r.totalPaise);
  const totalBalance = sumGiven(allRows, (r) => r.balanceDuePaise);
  const totalLabel = `Total · ${plural(allRows.length, "invoice", "invoices")} shown`;
  const rightAligned = new Set(["amount", "balance"]);

  return (
    <div className="@container">
    <div className="max-h-[560px] overflow-auto" style={{ ["--row-h" as string]: density === "compact" ? "32px" : "40px" }}>
      <table
        className={`w-full table-fixed border-collapse ${
          withBusiness ? "min-w-[1070px] @min-[1230px]:min-w-[1230px]" : "min-w-[950px] @min-[1110px]:min-w-[1110px]"
        }`}
      >
        <colgroup>
          {columnWidths(withBusiness).map(([id, width, show]) => (
            <col key={id} style={width ? { width } : undefined} className={show} />
          ))}
        </colgroup>
        <thead>
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id}>
              {group.headers.map((header) => (
                <th
                  key={header.id}
                  scope="col"
                  className={`sticky top-0 z-10 truncate whitespace-nowrap border-b border-border bg-surface-sunken px-ds-2 py-ds-2 text-caption text-text-muted ${
                    rightAligned.has(header.column.id) ? "text-right" : header.column.id === "action" ? "text-right" : "text-left"
                  } ${header.column.id === "action" ? "!px-1" : ""} ${HIDE[header.column.id] ?? ""}`}
                >
                  {header.isPlaceholder ? null : typeof header.column.columnDef.header === "string" ? (
                    <Tip whenTruncated label={header.column.columnDef.header}>
                      <span className="block truncate">{renderDef(header.column.columnDef.header, header.getContext())}</span>
                    </Tip>
                  ) : (
                    renderDef(header.column.columnDef.header, header.getContext())
                  )}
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
                onClick={(e) => {
                  // A click on the row itself opens it; clicks on its buttons, boxes and menus do their own thing.
                  if ((e.target as HTMLElement).closest("button,input,a,label,[role=menu],[role=menuitem]")) return;
                  onAction("Open", r);
                }}
                className={`cursor-pointer hover:bg-primary-tint ${selected.has(r.id) ? "bg-primary-tint" : ""} ${cancelled ? "text-text-muted" : ""}`}
                data-cancelled={cancelled ? "true" : undefined}
              >
                {row.getAllCells().map((cell) => (
                  <td
                    key={cell.id}
                    style={{ height: "var(--row-h)" }}
                    className={`overflow-hidden whitespace-nowrap border-b border-border px-ds-2 text-body ${
                      rightAligned.has(cell.column.id) ? num : cell.column.id === "action" ? "text-right" : ""
                    } ${cell.column.id === "project" ? "text-text-muted" : ""} ${cell.column.id === "action" ? "!px-1" : ""} ${HIDE[cell.column.id] ?? ""}`}
                  >
                    {renderDef(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="bg-surface-sunken">
            <td className="px-ds-2 py-ds-2" />
            <Tip whenTruncated label={totalLabel}>
              <td colSpan={3} className="overflow-hidden truncate whitespace-nowrap px-ds-2 py-ds-2 text-body-medium">
                {totalLabel}
              </td>
            </Tip>
            {withBusiness && <td className="px-ds-2 py-ds-2" />}
            <td className={`px-ds-2 py-ds-2 ${HIDE.project}`} />
            <td className={`px-ds-2 py-ds-2 text-body-strong ${num}`}>{formatRupees(totalAmount)}</td>
            <td className={`px-ds-2 py-ds-2 text-body-strong ${num}`}>{formatRupees(totalBalance)}</td>
            <td colSpan={2} />
          </tr>
        </tfoot>
      </table>
    </div>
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
        <span aria-current="page" className="inline-flex h-7 min-w-7 items-center justify-center rounded-md bg-primary-tint px-1 font-semibold text-primary">
          {page}
        </span>
        <button type="button" aria-label="Next page" disabled={page >= pages} onClick={() => onPage(page + 1)} className={pageButton}>
          <ChevronRightIcon size={16} />
        </button>
      </span>
    </div>
  );
}

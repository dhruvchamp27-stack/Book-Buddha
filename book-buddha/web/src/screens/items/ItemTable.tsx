import { DropdownMenu } from "radix-ui";
import type { KeyboardEvent, MouseEvent, ReactElement } from "react";
import { Link, useNavigate } from "react-router";
import { Tip } from "@/components/ui/tooltip";
import { FOCUS_RING } from "../../app/BusinessSwitcher.js";
import { formatRupees } from "../../lib/format.js";
import { MoreIcon } from "../../ui/icons.js";
import { CustomerStatusChip } from "../customers/CustomerTable.js";
import type { ItemRow, StockRow } from "./api.js";

const dash = "—";

const itemClass =
  "flex min-h-9 cursor-pointer select-none items-center gap-2 rounded-sm px-3 text-body outline-none " +
  "data-[highlighted]:bg-surface-sunken data-[highlighted]:outline-2 data-[highlighted]:-outline-offset-2 data-[highlighted]:outline-primary";

export function LowStockChip(): ReactElement {
  return (
    <span className="inline-flex items-center whitespace-nowrap rounded-pill bg-warning-tint px-2 py-0.5 text-caption text-warning shadow-sm">
      Low stock
    </span>
  );
}

function RowMenu({
  row,
  onEdit,
  onToggleActive,
}: {
  row: ItemRow;
  onEdit: (row: ItemRow) => void;
  onToggleActive: (row: ItemRow) => void;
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
            {row.active ? "Make inactive" : "Make active"}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

const cell = "overflow-hidden whitespace-nowrap border-b border-border px-ds-2 text-body";
const num = `${cell} text-right tabular-nums`;
const head = "sticky top-0 z-10 whitespace-nowrap border-b border-border bg-surface-sunken px-ds-2 py-ds-2 text-left text-caption text-text-muted";
const headNum = `${head} !text-right`;

/**
 * The item table. Quantity and value come from the server's stock figures (GET /inventory/stock) and are blank for items that do
 * not track stock. The low-stock chip comes from the server's low-stock list. Nothing is added up here. Items are never deleted.
 */
export function ItemTable({
  rows,
  stock,
  lowStockIds,
  stockLoaded,
  direction,
  onToggleSort,
  onToggleActive,
}: {
  rows: readonly ItemRow[];
  stock: ReadonlyMap<string, StockRow>;
  lowStockIds: ReadonlySet<string>;
  /** False while the stock figures are loading or failed: tracked items then show a dash, not a guess. */
  stockLoaded: boolean;
  direction: "asc" | "desc";
  onToggleSort: () => void;
  onToggleActive: (row: ItemRow) => void;
}): ReactElement {
  const navigate = useNavigate();
  const href = (row: ItemRow): string => `/items/${encodeURIComponent(row.id)}`;
  const open = (row: ItemRow): void => void navigate(href(row));

  const onRowClick = (e: MouseEvent<HTMLTableRowElement>, row: ItemRow): void => {
    if ((e.target as HTMLElement).closest("a, button")) return;
    open(row);
  };
  const onRowKey = (e: KeyboardEvent<HTMLTableRowElement>, row: ItemRow): void => {
    if (e.key === "Enter" && e.target === e.currentTarget) open(row);
  };

  return (
    <div className="max-h-[560px] overflow-auto" style={{ ["--row-h" as string]: "40px" }}>
      <table className="w-full min-w-[980px] table-fixed border-collapse">
        <colgroup>
          <col />
          <col style={{ width: 90 }} />
          <col style={{ width: 130 }} />
          <col style={{ width: 120 }} />
          <col style={{ width: 100 }} />
          <col style={{ width: 130 }} />
          <col style={{ width: 110 }} />
          <col style={{ width: 100 }} />
          <col style={{ width: 48 }} />
        </colgroup>
        <thead>
          <tr>
            <th scope="col" className={head} aria-sort={direction === "asc" ? "ascending" : "descending"}>
              <button type="button" onClick={onToggleSort} className={`inline-flex items-center gap-1 rounded-sm ${FOCUS_RING}`}>
                {`Name ${direction === "asc" ? "▲" : "▼"}`}
              </button>
            </th>
            <th scope="col" className={head}>Unit</th>
            <th scope="col" className={headNum}>Selling price</th>
            <th scope="col" className={headNum}>MRP</th>
            <th scope="col" className={headNum}>Stock qty</th>
            <th scope="col" className={headNum}>Stock value</th>
            <th scope="col" className={head}>Low stock</th>
            <th scope="col" className={head}>Status</th>
            <th scope="col" className={head}>
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const figures = row.trackStock && stockLoaded ? stock.get(row.id) : undefined;
            const h = { height: "var(--row-h)" };
            return (
              <tr
                key={row.id}
                tabIndex={0}
                onClick={(e) => onRowClick(e, row)}
                onKeyDown={(e) => onRowKey(e, row)}
                className={`cursor-pointer hover:bg-primary-tint focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary ${row.active ? "" : "text-text-muted"}`}
              >
                <td className={cell} style={h}>
                  <Tip whenTruncated label={row.name}>
                    <Link
                      to={href(row)}
                      className={`block truncate rounded-sm text-body-medium text-primary hover:underline ${FOCUS_RING}`}
                    >
                      {row.name}
                    </Link>
                  </Tip>
                </td>
                <td className={cell} style={h}>{row.unit}</td>
                <td className={num} style={h}>{formatRupees(row.sellingPricePaise)}</td>
                <td className={num} style={h}>{formatRupees(row.mrpPaise)}</td>
                <td className={num} style={h}>
                  {!row.trackStock ? "" : figures !== undefined ? figures.quantity.toLocaleString("en-IN") : dash}
                </td>
                <td className={num} style={h}>
                  {!row.trackStock ? "" : figures !== undefined ? formatRupees(figures.valuePaise) : dash}
                </td>
                <td className={cell} style={h}>{row.trackStock && lowStockIds.has(row.id) ? <LowStockChip /> : null}</td>
                <td className={cell} style={h}>
                  <CustomerStatusChip active={row.active} />
                </td>
                <td
                  className={`${cell} !px-1 text-right`}
                  style={h}
                  // The menu opens in a portal but its events still bubble here: keep them off the row.
                  onClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => e.stopPropagation()}
                >
                  <RowMenu row={row} onEdit={open} onToggleActive={onToggleActive} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

import { DropdownMenu } from "radix-ui";
import { Fragment, type ReactElement } from "react";
import { FOCUS_RING } from "../../app/BusinessSwitcher.js";
import { MoreIcon } from "../../ui/icons.js";
import { effectiveStatus, type InvoiceRow, type ListStatus } from "./api.js";

/** next = opens "This screen comes next"; soon = greyed with a "Coming soon" tag, not clickable. */
interface Item {
  label: string;
  kind: "next" | "soon";
  danger?: boolean;
}

const FILES: Item[] = [
  { label: "Print", kind: "soon" },
  { label: "Download PDF", kind: "soon" },
  { label: "Download Excel", kind: "soon" },
  { label: "Send by email", kind: "soon" },
];

/**
 * Groups of menu items per status, from the Menus board. Left out on purpose (fixed rules):
 * no "Edit" on an issued invoice and no "Delete draft…". A cancelled invoice keeps View, Print and Download only.
 */
export function menuFor(status: ListStatus): Item[][] {
  switch (status) {
    case "DRAFT":
      return [[
        { label: "Continue editing", kind: "next" },
        { label: "Duplicate", kind: "soon" },
        { label: "Preview print", kind: "soon" },
      ]];
    case "ISSUED":
    case "PARTLY_PAID":
      return [
        [
          { label: "View", kind: "next" },
          { label: "Duplicate", kind: "soon" },
          { label: "Receive payment", kind: "next" },
        ],
        FILES,
        [{ label: "Cancel invoice…", kind: "soon", danger: true }],
      ];
    case "PAID":
      return [
        [
          { label: "View", kind: "next" },
          { label: "Duplicate", kind: "soon" },
          { label: "See payments", kind: "soon" },
        ],
        FILES,
      ];
    case "CANCELLED":
    case "QUOTATION":
      return [[{ label: "View", kind: "next" }], FILES.slice(0, 3)];
  }
}

const itemClass =
  "flex min-h-9 cursor-pointer select-none items-center gap-2 rounded-sm px-3 text-body outline-none " +
  "data-[highlighted]:bg-surface-sunken data-[highlighted]:outline-2 data-[highlighted]:-outline-offset-2 data-[highlighted]:outline-primary " +
  "data-[disabled]:cursor-not-allowed data-[disabled]:text-text-muted";

export function RowMenu({
  row,
  onAction,
}: {
  row: InvoiceRow;
  onAction: (label: string, row: InvoiceRow) => void;
}): ReactElement {
  const groups = menuFor(effectiveStatus(row));
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        aria-label={`More actions for ${row.number}`}
        className={`inline-flex size-7 items-center justify-center rounded-md text-text-muted hover:bg-surface-sunken hover:text-text ${FOCUS_RING}`}
      >
        <MoreIcon size={16} />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={4}
          className="z-50 min-w-[260px] rounded-md border border-border bg-surface p-1 shadow-lg"
        >
          {groups.map((group, gi) => (
            <Fragment key={gi}>
              {gi > 0 && <DropdownMenu.Separator className="my-1 h-px bg-border" />}
              {group.map((item) =>
                item.kind === "soon" ? (
                  <DropdownMenu.Item key={item.label} disabled className={`${itemClass} ${item.danger ? "text-danger" : ""}`}>
                    <span className="flex-1">{item.label}</span>
                    <span className="rounded-pill bg-neutral-tint px-2 text-caption text-neutral">Coming soon</span>
                  </DropdownMenu.Item>
                ) : (
                  <DropdownMenu.Item key={item.label} className={itemClass} onSelect={() => onAction(item.label, row)}>
                    {item.label}
                  </DropdownMenu.Item>
                ),
              )}
            </Fragment>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

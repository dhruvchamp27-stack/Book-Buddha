import type { ReactElement } from "react";
import { Link, useNavigate } from "react-router";
import { MoneyText } from "@/components/ui/money-text";
import { Tip } from "@/components/ui/tooltip";
import { FOCUS_RING } from "../../../app/BusinessSwitcher.js";
import { formatDateShort } from "../../../lib/date-entry.js";
import { CheckIcon } from "../../../ui/icons.js";
import type { RegisterRow } from "./api.js";
import { documentPath, typeLabel } from "./labels.js";

const TH = "sticky top-0 z-10 truncate whitespace-nowrap border-b border-border bg-surface-sunken px-ds-2 py-ds-2 text-caption text-text-muted";
const TD = "h-9 overflow-hidden whitespace-nowrap border-b border-border px-ds-2 text-body";
const NUM = "text-right [font-variant-numeric:tabular-nums_lining-nums]";
/**
 * Party and Memo give way below 1280 px so the table never scrolls sideways beside the 240 px menu.
 * Below 1280 (content about 719 px): 76 + 128 + 124 + 100 + 100 + 64 + 112 = 704 px (Type fits "Opening balance").
 * From 1280 (content about 959 px): 704 + 140 Party = 844 px, so Memo gets the other 115 px.
 */
const MEMO_CELL = "hidden min-[1280px]:table-cell";
const MEMO_COL = "hidden min-[1280px]:table-column";

const COLUMNS: ReadonlyArray<{ name: string; width: number | undefined; right: boolean; wide?: boolean; center?: boolean }> = [
  { name: "Date", width: 76, right: false },
  { name: "Type", width: 128, right: false },
  { name: "No.", width: 124, right: false },
  { name: "Party", width: 140, right: false, wide: true },
  { name: "Memo", width: undefined, right: false, wide: true },
  { name: "Money out (₹)", width: 100, right: true },
  { name: "Money in (₹)", width: 100, right: true },
  { name: "Cleared", width: 64, right: false, center: true },
  { name: "Balance (₹)", width: 112, right: true },
];

/**
 * The register: one 36 px row per entry, oldest first, read-only. Every figure is the server's, including the running
 * balance. A row opens its source document where a screen for it exists; there is no edit and no delete here
 * (a wrong entry is cancelled from its own document, which posts a reversal).
 */
export function RegisterTable({
  rows,
  opening,
  showOpening,
  accountName,
}: {
  rows: readonly RegisterRow[];
  opening: number;
  showOpening: boolean;
  accountName: string;
}): ReactElement {
  const navigate = useNavigate();
  return (
    <div className="max-h-[560px] overflow-auto">
      <table className="w-full min-w-[704px] table-fixed border-collapse min-[1280px]:min-w-[844px]">
        <caption className="sr-only">{`Entries in ${accountName}, oldest first`}</caption>
        <colgroup>
          {COLUMNS.map((c) => (
            <col key={c.name} className={c.wide ? MEMO_COL : undefined} style={c.width ? { width: c.width } : undefined} />
          ))}
        </colgroup>
        <thead>
          <tr>
            {COLUMNS.map((c) => (
              <th key={c.name} scope="col" className={`${TH} ${c.right ? "text-right" : c.center ? "text-center" : "text-left"} ${c.wide ? MEMO_CELL : ""}`}>
                {c.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {showOpening && (
            <tr data-row="opening">
              <td className={`${TD} text-text-muted`} colSpan={3}>
                Opening balance
              </td>
              <td className={`${TD} ${MEMO_CELL}`} />
              <td className={`${TD} ${MEMO_CELL}`} />
              <td className={TD} />
              <td className={TD} />
              <td className={TD} />
              <td className={`${TD} ${NUM} text-text-muted`}>
                <MoneyText paise={opening} />
              </td>
            </tr>
          )}
          {rows.map((row) => {
            const doc = row.document;
            const path = documentPath(doc);
            const no = doc?.number ?? "";
            const party = doc?.partyName ?? "";
            const type = typeLabel(row);
            return (
              <tr
                key={row.journalLineId}
                data-row="entry"
                onClick={
                  path === null
                    ? undefined
                    : (e) => {
                        if ((e.target as HTMLElement).closest("a,button")) return;
                        void navigate(path);
                      }
                }
                className={`${path === null ? "" : "cursor-pointer hover:bg-primary-tint"} ${row.isReversal ? "text-text-muted" : ""}`}
              >
                <td className={`${TD} tabular-nums`}>{formatDateShort(row.entryDate) || "—"}</td>
                <td className={TD}>
                  <Tip whenTruncated label={type}>
                    <span className="block max-w-full truncate rounded-pill bg-surface-sunken px-2 py-0.5 text-caption">{type}</span>
                  </Tip>
                </td>
                <td className={TD}>
                  {path !== null ? (
                    <Link
                      to={path}
                      aria-label={no === "" ? `Open ${type}` : `Open ${type} ${no}`}
                      className={`block max-w-full truncate rounded-sm text-body-medium text-primary hover:underline ${FOCUS_RING}`}
                    >
                      {no === "" ? "Open" : no}
                    </Link>
                  ) : (
                    <span className="block truncate">{no === "" ? "—" : no}</span>
                  )}
                </td>
                <td className={`${TD} ${MEMO_CELL}`}>
                  {party === "" ? (
                    <span className="text-text-muted">—</span>
                  ) : (
                    <Tip whenTruncated label={party}>
                      <span className="block truncate">{party}</span>
                    </Tip>
                  )}
                </td>
                <td className={`${TD} ${MEMO_CELL}`}>
                  <Tip whenTruncated label={row.description}>
                    <span className="block truncate text-text-muted">{row.description}</span>
                  </Tip>
                </td>
                <td className={`${TD} ${NUM}`}>{row.outPaise > 0 ? <MoneyText paise={row.outPaise} /> : null}</td>
                <td className={`${TD} ${NUM}`}>{row.inPaise > 0 ? <MoneyText paise={row.inPaise} /> : null}</td>
                <td className={`${TD} text-center`}>
                  {row.reconciliationStatus === "R" ? (
                    <span className="inline-flex text-success" role="img" aria-label="Reconciled">
                      <CheckIcon size={16} />
                    </span>
                  ) : row.reconciliationStatus === "C" ? (
                    <span className="inline-flex text-text-muted" role="img" aria-label="Ticked, reconciliation not finished">
                      <CheckIcon size={16} />
                    </span>
                  ) : null}
                </td>
                <td className={`${TD} ${NUM}`}>
                  <MoneyText paise={row.runningBalancePaise} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

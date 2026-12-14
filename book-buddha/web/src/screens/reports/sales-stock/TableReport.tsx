import type { ReactElement } from "react";
import { Link } from "react-router";
import { ReportMoney } from "../viewer/customize/ReportMoney.js";
import { formatDate } from "../../../lib/format.js";
import { emptyCellText } from "../viewer/customize/format.js";
import { useRegisterSections, useReportFormat } from "../viewer/customize/ReportFormatContext.js";

/** One cell. Money is integer paise straight from the server; nothing here adds figures up. */
export interface Cell {
  kind: "text" | "money" | "qty" | "count" | "date" | "percent";
  value: string | number | null;
  /** Makes the cell a link to an existing screen. */
  to?: string;
  /** Force right alignment for a text cell that holds a figure. */
  right?: boolean;
}

export interface Column {
  label: string;
  align?: "left" | "right";
}

/** One table: header, server rows and, only when the server sent totals, a totals row. */
export interface TableSection {
  id: string;
  title?: string;
  columns: Column[];
  rows: Cell[][];
  totals?: Cell[];
}

export interface TableModel {
  sections: TableSection[];
  /** Plain sentences the server sent with the report. */
  notes?: string[];
  /** Many columns: the table scrolls sideways inside its own box. */
  wide?: boolean;
}

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

const qtyFormat = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 3 });

/** Quantities are whole numbers; a part-quantity (never expected) is shown as it is rather than rounded away. */
export function formatQty(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—";
  return qtyFormat.format(value);
}

function CellContent({ cell }: { cell: Cell }): ReactElement {
  const dash = emptyCellText(useReportFormat().format);
  let inner: ReactElement;
  switch (cell.kind) {
    case "money":
      inner = <ReportMoney paise={typeof cell.value === "number" ? cell.value : null} />;
      break;
    case "qty":
    case "count":
      inner = <span className="tabular-nums">{typeof cell.value === "number" ? formatQty(cell.value) : dash}</span>;
      break;
    case "percent":
      inner = <span className="tabular-nums">{typeof cell.value === "number" ? `${cell.value.toFixed(2)}%` : dash}</span>;
      break;
    case "date":
      inner = <>{formatDate(typeof cell.value === "string" ? cell.value : null)}</>;
      break;
    default:
      inner = <>{cell.value === null || cell.value === "" ? dash : String(cell.value)}</>;
  }
  if (cell.to === undefined) return inner;
  return (
    <Link to={cell.to} className={`rounded-sm text-primary hover:underline ${FOCUS}`}>
      {inner}
    </Link>
  );
}

const isRight = (cell: Cell): boolean => cell.right === true || (cell.kind !== "text" && cell.kind !== "date");

/** A row is "zero" when it has money figures and every one of them is 0 or empty. */
function isZeroRow(row: Cell[]): boolean {
  const money = row.filter((c) => c.kind === "money");
  return money.length > 0 && money.every((c) => c.value === null || c.value === 0);
}

function Section({ section, wide }: { section: TableSection; wide: boolean }): ReactElement {
  const { sectionTitle, hideRow } = useReportFormat();
  const rows = section.rows.filter((row) => !hideRow(undefined, isZeroRow(row)));
  return (
    <section className="flex flex-col gap-ds-2">
      {section.title !== undefined && <h2 className="m-0 text-h2">{sectionTitle(section.id, section.title)}</h2>}
      <div className={wide ? "overflow-x-auto p-ds-1" : undefined}>
      <table className="w-full border-collapse text-body">
        <thead>
          <tr className="border-b border-border-strong">
            {section.columns.map((c, i) => (
              <th key={`${c.label}-${i}`} scope="col" className={`py-ds-2 pr-ds-4 text-body-strong ${c.align === "right" ? "text-right" : "text-left"}`}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => (
            <tr key={r} className="border-b border-border">
              {row.map((cell, c) => (
                <td key={c} className={`py-ds-2 pr-ds-4 ${isRight(cell) ? "text-right" : "text-left"}`}>
                  <CellContent cell={cell} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {section.totals !== undefined && (
          <tfoot>
            <tr className="border-t-2 border-border-strong">
              {section.totals.map((cell, c) => (
                <th key={c} scope={c === 0 ? "row" : undefined} className={`py-ds-2 pr-ds-4 text-body-strong ${isRight(cell) ? "text-right" : "text-left"}`}>
                  {cell.value === null && cell.kind === "text" ? null : <CellContent cell={cell} />}
                </th>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
      </div>
    </section>
  );
}

/** Generic table body for the sales and stock reports. Shows what it is given; never computes money. */
export function TableReport({ model }: { model: TableModel }): ReactElement {
  useRegisterSections(model.sections.flatMap((s) => (s.title === undefined ? [] : [{ id: s.id, title: s.title }])));
  return (
    <div className="flex flex-col gap-ds-6">
      {model.sections.map((s) => (
        <Section key={s.id} section={s} wide={model.wide === true} />
      ))}
      {model.notes !== undefined && model.notes.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-ds-1 p-0 text-body text-text-muted">
          {model.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

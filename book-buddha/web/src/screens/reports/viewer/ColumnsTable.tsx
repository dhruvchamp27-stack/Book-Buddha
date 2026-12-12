import { ChevronDown, ChevronRight } from "lucide-react";
import { useEffect, useState, type ReactElement, type ReactNode } from "react";
import { useRegisterSections, useReportFormat } from "./customize/ReportFormatContext.js";
import { ReportMoney } from "./customize/ReportMoney.js";
import { ReportPercent } from "./ReportPercent.js";
import type { ExpandSignal } from "./types.js";

/**
 * The multi-column statement table (slice 9.8b), shared by the Profit and Loss, Balance Sheet and Trial Balance.
 * It only lays out what the server sent: every figure and percentage arrives ready-made, nothing is added here.
 *
 * Layout: the first column (account names) stays put while the figure columns scroll sideways inside the sheet,
 * so the page itself never scrolls sideways.
 */
export interface SubColumn {
  id: string;
  /** Second header line, e.g. "Amount", "% of income", "Debit". */
  head: string;
  /** money: a figure · side: a debit/credit figure (0 shows as a dash) · percent: basis points. */
  type: "money" | "side" | "percent";
  /** Dates the figure opens in the entries page. Missing = no click. */
  drill?: { from: string; to: string };
}

export interface FigureGroup {
  key: string;
  label: string;
  subs: SubColumn[];
}

export interface ColsRow {
  id: string;
  code?: string;
  label: string;
  /** subColumn id -> the server's figure (paise, or basis points for a percent column). */
  cells: Record<string, number | null | undefined>;
  /** Every figure on the row is 0: lets "Non-zero" hide it. */
  zero: boolean;
}

export interface ColsSection {
  id: string;
  /** "" = no header row (a single flat list). */
  title: string;
  rows: ColsRow[];
  total?: { label: string; cells: Record<string, number | null | undefined> };
  /** A bottom-line row (Net profit, Total): bold, with a rule above. */
  emphasis?: "result";
  /** A full-width note per figure group under the section (e.g. the Trial Balance "balanced" mark). */
  marks?: { label: string; byGroup: Record<string, ReactNode> };
}

interface Props {
  firstHead: string;
  groups: FigureGroup[];
  sections: ColsSection[];
  hideZero: boolean;
  expandSignal?: ExpandSignal;
  onFigureClick?: (code: string, drill: { from: string; to: string }) => void;
}

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";
const STICKY = "sticky left-0 z-[1] bg-surface";
const CELL = "whitespace-nowrap px-ds-3 py-ds-1 text-right";

function Figure({ sub, value, strong }: { sub: SubColumn; value: number | null | undefined; strong: boolean }): ReactElement {
  if (sub.type === "percent") return <ReportPercent bp={value} />;
  if (sub.type === "side") return value === 0 ? <ReportMoney paise={0} zeroAsEmpty className="text-text-muted" /> : <ReportMoney paise={value} />;
  return <ReportMoney paise={value} withSign={strong} />;
}

export function ColumnsTable({ firstHead, groups, sections, hideZero, expandSignal, onFigureClick }: Props): ReactElement {
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const { hideRow, sectionTitle } = useReportFormat();
  useRegisterSections(sections.filter((s) => s.title !== "").map((s) => ({ id: s.id, title: s.title })));

  useEffect(() => {
    if (expandSignal === undefined || expandSignal.n === 0) return;
    setClosed(expandSignal.mode === "collapse" ? new Set(sections.filter((s) => s.title !== "" && s.rows.length > 0).map((s) => s.id)) : new Set());
    // Only a new click re-applies; the sections change on every refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expandSignal?.n]);

  const toggle = (id: string): void =>
    setClosed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const multiLine = groups.some((g) => g.subs.length > 1);
  const span = 1 + groups.reduce((n, g) => n + g.subs.length, 0);

  const totalCells = (cells: Record<string, number | null | undefined>, strong: boolean, border: string): ReactElement[] =>
    groups.flatMap((g) =>
      g.subs.map((sub) => (
        <td key={`${g.key}-${sub.id}`} className={`${CELL} ${strong ? "text-body-strong" : ""} ${border}`}>
          <Figure sub={sub} value={cells[sub.id]} strong />
        </td>
      )),
    );

  return (
    <div data-testid="columns-scroll" className="report-scroll max-w-full overflow-x-auto">
      <table className="w-max min-w-full border-collapse text-body">
        <thead>
          <tr className="border-b border-border-strong">
            <th scope="col" rowSpan={multiLine ? 2 : 1} className={`${STICKY} min-w-[12rem] py-ds-2 pr-ds-4 text-left text-body-strong`}>
              {firstHead}
            </th>
            {groups.map((g) => (
              <th key={g.key} scope="colgroup" colSpan={g.subs.length} rowSpan={multiLine && g.subs.length === 1 ? 2 : 1} className="whitespace-nowrap px-ds-3 py-ds-2 text-right text-body-strong">
                {g.label}
              </th>
            ))}
          </tr>
          {multiLine && (
            <tr className="border-b border-border-strong">
              {groups
                .filter((g) => g.subs.length > 1)
                .flatMap((g) =>
                  g.subs.map((sub) => (
                    <th key={`${g.key}-${sub.id}`} scope="col" className="whitespace-nowrap px-ds-3 pb-ds-2 text-right text-small font-normal text-text-muted">
                      <span className="sr-only">{g.label} </span>
                      {sub.head}
                    </th>
                  )),
                )}
            </tr>
          )}
        </thead>
        <tbody>
          {sections.map((section) => {
            const title = section.title === "" ? "" : sectionTitle(section.id, section.title);
            const rows = section.rows.filter((r) => !(hideZero && r.zero) && !hideRow(r.code, r.zero));
            if (section.emphasis === "result" && section.total !== undefined) {
              return (
                <tr key={section.id} className="border-t-2 border-border-strong">
                  <th scope="row" className={`${STICKY} py-ds-2 pr-ds-4 text-left text-body-strong`}>
                    {title === "" || title === section.title ? section.total.label : title}
                  </th>
                  {totalCells(section.total.cells, true, "py-ds-2")}
                </tr>
              );
            }
            const collapsible = title !== "" && section.rows.length > 0;
            const isClosed = collapsible && closed.has(section.id);
            const totalLabel = section.total === undefined ? "" : title === section.title || title === "" ? section.total.label : `Total for ${title}`;
            return (
              <SectionRows
                key={section.id}
                section={section}
                title={title}
                totalLabel={totalLabel}
                rows={rows}
                groups={groups}
                span={span}
                isClosed={isClosed}
                collapsible={collapsible}
                onToggle={() => toggle(section.id)}
                onFigureClick={onFigureClick}
                totalCells={totalCells}
              />
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function SectionRows(props: {
  section: ColsSection;
  title: string;
  totalLabel: string;
  rows: ColsRow[];
  groups: FigureGroup[];
  span: number;
  isClosed: boolean;
  collapsible: boolean;
  onToggle: () => void;
  onFigureClick: Props["onFigureClick"];
  totalCells: (cells: Record<string, number | null | undefined>, strong: boolean, border: string) => ReactElement[];
}): ReactElement {
  const { section, title, totalLabel, rows, groups, span, isClosed, collapsible, onToggle, onFigureClick, totalCells } = props;
  const flat = title === "";
  return (
    <>
      {!flat && (
        <tr>
          <th scope="row" colSpan={isClosed && section.total !== undefined ? 1 : span} className={`${isClosed && section.total !== undefined ? STICKY : ""} pt-ds-4 pb-ds-1 text-left text-body-strong`}>
            {collapsible ? (
              <button type="button" aria-expanded={!isClosed} onClick={onToggle} className={`inline-flex items-center gap-ds-1 rounded-sm bg-transparent p-0 text-body-strong text-text ${FOCUS}`}>
                {isClosed ? <ChevronRight size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
                {title}
              </button>
            ) : (
              title
            )}
          </th>
          {isClosed && section.total !== undefined && totalCells(section.total.cells, true, "pt-ds-4 pb-ds-1")}
        </tr>
      )}
      {!isClosed &&
        rows.map((row) => (
          <tr key={row.id}>
            <td className={`${STICKY} min-w-[12rem] py-ds-1 pr-ds-4 ${flat ? "" : "pl-ds-6"}`}>{row.label}</td>
            {groups.flatMap((g) =>
              g.subs.map((sub) => {
                const drill = sub.drill;
                const clickable = onFigureClick !== undefined && row.code !== undefined && drill !== undefined && sub.type === "money";
                return (
                  <td key={`${g.key}-${sub.id}`} className={CELL}>
                    {clickable ? (
                      <button
                        type="button"
                        aria-label={`See the entries behind ${row.label}, ${g.label}`}
                        onClick={() => onFigureClick(row.code as string, drill)}
                        className={`rounded-sm bg-transparent p-0 text-primary hover:underline ${FOCUS}`}
                      >
                        <Figure sub={sub} value={row.cells[sub.id]} strong={false} />
                      </button>
                    ) : (
                      <Figure sub={sub} value={row.cells[sub.id]} strong={false} />
                    )}
                  </td>
                );
              }),
            )}
          </tr>
        ))}
      {!isClosed && section.total !== undefined && (
        <tr className="border-t border-border">
          <th scope="row" className={`${STICKY} py-ds-1 pr-ds-4 text-left text-body-strong`}>
            {totalLabel}
          </th>
          {totalCells(section.total.cells, true, "")}
        </tr>
      )}
      {!isClosed && section.marks !== undefined && (
        <tr>
          <th scope="row" className={`${STICKY} py-ds-1 pr-ds-4 text-left text-small font-normal text-text-muted`}>
            {section.marks.label}
          </th>
          {groups.map((g) => (
            <td key={g.key} colSpan={g.subs.length} className="whitespace-nowrap px-ds-3 py-ds-1 text-right text-small">
              {section.marks?.byGroup[g.key] ?? null}
            </td>
          ))}
        </tr>
      )}
    </>
  );
}

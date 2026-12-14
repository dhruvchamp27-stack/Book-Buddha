import { useState, type ReactElement } from "react";
import { DateInput } from "../../../components/ui/date-input.js";
import { Select } from "../../../components/ui/select.js";
import type { ReportDef } from "../catalogue.js";
import type { ColumnsBy, CompareTo, PercentMode } from "./choices.js";
import { PRESETS, type PresetId } from "./periods.js";
import type { Basis, SubscriptionStatus } from "./types.js";

export interface ControlState {
  preset: PresetId;
  customFrom: string;
  customTo: string;
  asAt: string;
  businessId: string | null;
  projectId: string | null;
  customerId: string | null;
  supplierId: string | null;
  itemId: string | null;
  basis: Basis;
  status: SubscriptionStatus;
  /** 9.8b, statements only. */
  columnsBy: ColumnsBy;
  compare: CompareTo;
  percent: PercentMode;
  account: string[];
  accountType: string[];
}

const COLUMNS_BY_OPTIONS: ReadonlyArray<{ value: ColumnsBy; label: string }> = [
  { value: "total", label: "Total" },
  { value: "month", label: "Month" },
  { value: "quarter", label: "Quarter" },
  { value: "year", label: "Year" },
  { value: "business", label: "Business" },
  { value: "project", label: "Project" },
];
const COMPARE_OPTIONS: ReadonlyArray<{ value: CompareTo; label: string }> = [
  { value: "none", label: "None" },
  { value: "previous-period", label: "Previous period" },
  { value: "previous-year", label: "Previous year" },
  { value: "ytd", label: "Year to date" },
  { value: "previous-ytd", label: "Previous year to date" },
];

export interface Named {
  id: string;
  name: string;
}

interface Props {
  def: ReportDef;
  state: ControlState;
  onChange: (patch: Partial<ControlState>) => void;
  today: string;
  businesses: Named[];
  projects: Named[];
  customers?: Named[];
  suppliers?: Named[];
  items?: Named[];
}

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

function Field({ id, label, children }: { id: string; label: string; children: ReactElement }): ReactElement {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className="text-small text-text-muted">
        {label}
      </label>
      {children}
    </div>
  );
}

/** "All ..." or one named record. */
function PickField({ id, label, all, value, options, onPick }: { id: string; label: string; all: string; value: string | null; options: Named[]; onPick: (id: string | null) => void }): ReactElement {
  return (
    <Field id={id} label={label}>
      <Select id={id} value={value ?? ""} onChange={(e) => onPick(e.target.value === "" ? null : e.target.value)}>
        <option value="">{all}</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </Select>
    </Field>
  );
}

/**
 * "Display columns by" and "Compare to": they exclude each other (the server compares the Total column only), so
 * choosing one puts the other back to its plain value. Business and project columns show every one of them, so
 * the matching filter is cleared too.
 */
function ColumnsControls({ def, state, onChange }: Pick<Props, "def" | "state" | "onChange">): ReactElement {
  const pnl = def.columnsOptions === "pnl";
  const columnsOptions = COLUMNS_BY_OPTIONS.filter((o) => pnl || (o.value !== "business" && o.value !== "project"));
  const compareOptions = COMPARE_OPTIONS.filter((o) => pnl || o.value === "none" || o.value === "previous-period" || o.value === "previous-year");
  // Said only at the moment a pick really sets the other one back.
  const [reset, setReset] = useState<string | null>(null);
  return (
    <>
      <Field id="report-columns-by" label="Display columns by">
        <Select
          id="report-columns-by"
          value={state.columnsBy}
          onChange={(e) => {
            const columnsBy = e.target.value as ColumnsBy;
            setReset(columnsBy !== "total" && state.compare !== "none" ? "Compare to set back to none." : null);
            onChange({
              columnsBy,
              ...(columnsBy !== "total" ? { compare: "none" as const } : {}),
              ...(columnsBy === "business" ? { businessId: null } : {}),
              ...(columnsBy === "project" ? { projectId: null } : {}),
            });
          }}
        >
          {columnsOptions.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="report-compare" label="Compare to">
        <Select
          id="report-compare"
          value={state.compare}
          onChange={(e) => {
            const compare = e.target.value as CompareTo;
            setReset(compare !== "none" && state.columnsBy !== "total" ? "Columns set back to Total." : null);
            // "% of row" divides by a Total column that a comparison does not have, so it goes back to none.
            onChange({ compare, ...(compare !== "none" ? { columnsBy: "total" as const, ...(state.percent === "row" ? { percent: "none" as const } : {}) } : {}) });
          }}
        >
          {compareOptions.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      </Field>
      {reset !== null && <p role="status" className="m-0 max-w-[16rem] self-end text-small text-text-muted">{reset}</p>}
    </>
  );
}

/** False when the bar would be empty (e.g. current stock: no date, no filters), so the viewer hides it and its toggle. */
export function hasControls(def: ReportDef): boolean {
  const f = def.filters;
  return def.control !== "now" || f.status === true || f.business || f.project || f.customer || f.supplier || f.item || def.basisToggle || def.columnsOptions !== undefined;
}

/** The report's controls (plan Q2): period or "As at", business, project, Cash | Accrual, (which rows show lives in Customize). */
export function ControlBar({ def, state, onChange, today, businesses, projects, customers = [], suppliers = [], items = [] }: Props): ReactElement {
  return (
    <div className="flex flex-wrap items-end gap-ds-4 rounded-lg border border-border bg-surface p-ds-4">
      {def.control === "asAt" ? (
        <DateInput id="report-as-at" label="As at" value={state.asAt} today={today} onChange={(iso) => onChange({ asAt: iso })} />
      ) : def.control === "now" ? null : (
        <>
          <Field id="report-period" label="Period">
            <Select id="report-period" value={state.preset} onChange={(e) => onChange({ preset: e.target.value as PresetId })}>
              {PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </Select>
          </Field>
          {state.preset === "custom" && (
            <>
              <DateInput id="report-from" label="From" value={state.customFrom} today={today} onChange={(iso) => onChange({ customFrom: iso })} />
              <DateInput id="report-to" label="To" value={state.customTo} today={today} onChange={(iso) => onChange({ customTo: iso })} />
            </>
          )}
        </>
      )}
      {def.columnsOptions !== undefined && <ColumnsControls def={def} state={state} onChange={onChange} />}
      {def.filters.business && (
        <Field id="report-business" label="Business">
          <Select id="report-business" value={state.businessId ?? ""} onChange={(e) => onChange({ businessId: e.target.value === "" ? null : e.target.value })}>
            <option value="">All businesses</option>
            {businesses.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>
        </Field>
      )}
      {def.filters.project && (
        <Field id="report-project" label="Project">
          <Select id="report-project" value={state.projectId ?? ""} onChange={(e) => onChange({ projectId: e.target.value === "" ? null : e.target.value })}>
            <option value="">All projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </Field>
      )}
      {def.filters.customer && (
        <PickField id="report-customer" label="Customer" all="All customers" value={state.customerId} options={customers} onPick={(customerId) => onChange({ customerId })} />
      )}
      {def.filters.supplier && (
        <PickField id="report-supplier" label="Supplier" all="All suppliers" value={state.supplierId} options={suppliers} onPick={(supplierId) => onChange({ supplierId })} />
      )}
      {def.filters.item && (
        <PickField id="report-item" label="Item" all="All items" value={state.itemId} options={items} onPick={(itemId) => onChange({ itemId })} />
      )}
      {def.filters.status === true && (
        <Field id="report-status" label="Status">
          <Select id="report-status" value={state.status} onChange={(e) => onChange({ status: e.target.value as SubscriptionStatus })}>
            <option value="OPEN">Open</option>
            <option value="SETTLED">Settled</option>
            <option value="ALL">All</option>
          </Select>
        </Field>
      )}
      {def.basisToggle && (
        <div className="flex flex-col gap-1">
          <span id="report-basis-label" className="text-small text-text-muted">
            Count income and costs
          </span>
          {/* A segmented switch sized to its two buttons (w-fit: the label above must not stretch it), the same 36px
              height as the pickers beside it, with a sunken track and the chosen side raised (S50-5). */}
          <div role="group" aria-labelledby="report-basis-label" className="inline-flex h-9 w-fit items-center gap-ds-1 rounded-md border border-border bg-surface-sunken p-ds-1">
            {(["CASH", "ACCRUAL"] as const).map((b) => (
              <button
                key={b}
                type="button"
                aria-pressed={state.basis === b}
                onClick={() => onChange({ basis: b })}
                className={`inline-flex h-7 min-w-[76px] items-center justify-center rounded-sm px-ds-3 text-body transition-colors ${FOCUS} ${state.basis === b ? "bg-primary font-semibold text-primary-contrast shadow-sm" : "text-text-muted hover:bg-hover-tint hover:text-text"}`}
              >
                {b === "CASH" ? "Cash" : "Accrual"}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

import type { ReactElement } from "react";
import { DateInput } from "../../../components/ui/date-input.js";
import { Select } from "../../../components/ui/select.js";
import type { ReportDef } from "../catalogue.js";
import { PRESETS, type PresetId } from "./periods.js";
import type { Basis } from "./types.js";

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
}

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

/** "All …" or one named record. */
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

/** The report's controls (plan Q2): period or "As at", business, project, Cash | Accrual, (which rows show lives in Customize). */
export function ControlBar({ def, state, onChange, today, businesses, projects, customers = [], suppliers = [], items = [] }: Props): ReactElement {
  return (
    <div className="flex flex-wrap items-end gap-ds-4 rounded-lg border border-border bg-surface p-ds-4">
      {def.control === "asAt" ? (
        <DateInput id="report-as-at" label="As at" value={state.asAt} today={today} onChange={(iso) => onChange({ asAt: iso })} />
      ) : (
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

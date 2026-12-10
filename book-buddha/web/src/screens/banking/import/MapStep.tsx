import { useId, type ReactElement } from "react";
import { Select } from "@/components/ui/select";
import type { ColumnMap, DateFormat, Inspection } from "./api.js";

/** The choices on the map step. `layout` says whether the file has one Amount column or separate Money out and Money in columns. */
export interface MapState {
  layout: "ONE" | "SPLIT";
  date: string;
  description: string;
  reference: string;
  balance: string;
  amount: string;
  direction: string;
  withdrawal: string;
  deposit: string;
  dateFormat: DateFormat;
}

export const DATE_FORMATS: ReadonlyArray<{ value: DateFormat; label: string }> = [
  { value: "DD/MM/YYYY", label: "Day/Month/Year, like 22/10/2025 or 22/10/25" },
  { value: "DD-MM-YYYY", label: "Day-Month-Year, like 22-10-2025" },
  { value: "YYYY-MM-DD", label: "Year-Month-Day, like 2025-10-22" },
];

/** Starting choices: the server's suggested map, and a date format guessed from the first date in the file. */
export function initialMap(inspection: Inspection): MapState {
  const s = inspection.suggestedMap;
  const dateIndex = s.date === undefined ? -1 : inspection.headers.indexOf(s.date);
  const sample = dateIndex < 0 ? "" : (inspection.sampleRows[0]?.cells[dateIndex] ?? "").trim();
  const dateFormat: DateFormat = /^\d{4}-/.test(sample) ? "YYYY-MM-DD" : /^\d{1,2}-\d{1,2}-\d{2,4}$/.test(sample) ? "DD-MM-YYYY" : "DD/MM/YYYY";
  return {
    layout: s.amount !== undefined ? "ONE" : "SPLIT",
    date: s.date ?? "",
    description: s.description ?? "",
    reference: s.reference ?? "",
    balance: s.balance ?? "",
    amount: s.amount ?? "",
    direction: s.direction ?? "",
    withdrawal: s.withdrawal ?? "",
    deposit: s.deposit ?? "",
    dateFormat,
  };
}

/** The map the server wants: only the chosen fields. Null while a required choice is missing. */
export function toColumnMap(m: MapState): ColumnMap | null {
  const map: ColumnMap = {};
  if (m.date === "" || m.description === "") return null;
  map.date = m.date;
  map.description = m.description;
  if (m.reference !== "") map.reference = m.reference;
  if (m.balance !== "") map.balance = m.balance;
  if (m.layout === "ONE") {
    if (m.amount === "") return null;
    map.amount = m.amount;
    if (m.direction !== "") map.direction = m.direction;
  } else {
    if (m.withdrawal === "" && m.deposit === "") return null;
    if (m.withdrawal !== "") map.withdrawal = m.withdrawal;
    if (m.deposit !== "") map.deposit = m.deposit;
  }
  return map;
}

function Pick(props: { label: string; value: string; headers: readonly string[]; none: string; onChange: (v: string) => void; hint?: string }): ReactElement {
  const id = useId();
  return (
    <div className="flex w-[260px] flex-col gap-1">
      <label htmlFor={id} className="text-small text-text-muted">{props.label}</label>
      <Select id={id} value={props.value} aria-describedby={props.hint === undefined ? undefined : `${id}-hint`} onChange={(e) => props.onChange(e.target.value)}>
        <option value="">{props.none}</option>
        {props.headers.map((h, i) => <option key={`${i}-${h}`} value={h}>{h}</option>)}
      </Select>
      {props.hint !== undefined && <p id={`${id}-hint`} className="text-small text-text-muted">{props.hint}</p>}
    </div>
  );
}

const TH = "h-9 border-b border-border bg-surface-sunken px-ds-2 text-left text-caption font-semibold text-text-muted";
const TD = "h-9 border-b border-border px-ds-2 text-body";

/** Step 2: which column of the file is which. The file's own first rows are shown so the choice can be checked by eye. */
export function MapStep({ inspection, state, onChange }: { inspection: Inspection; state: MapState; onChange: (patch: Partial<MapState>) => void }): ReactElement {
  const h = inspection.headers;
  const formatId = useId();
  const layoutName = useId();
  return (
    <div className="flex min-w-0 flex-col gap-ds-6">
      <div className="flex flex-wrap items-start gap-x-ds-4 gap-y-ds-4">
        <Pick label="Date" value={state.date} headers={h} none="Choose a column" onChange={(v) => onChange({ date: v })} />
        <Pick label="Description" value={state.description} headers={h} none="Choose a column" onChange={(v) => onChange({ description: v })} />
        <Pick label="Reference (optional)" value={state.reference} headers={h} none="No reference column" onChange={(v) => onChange({ reference: v })} />
        <Pick label="Running balance (optional)" value={state.balance} headers={h} none="No balance column" hint="Used only to warn you if the order or a line looks wrong" onChange={(v) => onChange({ balance: v })} />
        <div className="flex w-[360px] flex-col gap-1">
          <label htmlFor={formatId} className="text-small text-text-muted">How are the dates written?</label>
          <Select id={formatId} value={state.dateFormat} onChange={(e) => onChange({ dateFormat: e.target.value as DateFormat })}>
            {DATE_FORMATS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
          </Select>
        </div>
      </div>

      <fieldset className="m-0 flex min-w-0 flex-col gap-ds-3 border-0 p-0">
        <legend className="mb-ds-2 text-body-medium">How does the file show the amounts?</legend>
        <div className="flex flex-wrap gap-x-ds-6 gap-y-ds-2">
          <label className="flex items-center gap-ds-2 text-body">
            <input type="radio" name={layoutName} checked={state.layout === "SPLIT"} onChange={() => onChange({ layout: "SPLIT" })} />
            Two columns: money out and money in
          </label>
          <label className="flex items-center gap-ds-2 text-body">
            <input type="radio" name={layoutName} checked={state.layout === "ONE"} onChange={() => onChange({ layout: "ONE" })} />
            One amount column
          </label>
        </div>
        {state.layout === "SPLIT" ? (
          <div className="flex flex-wrap items-start gap-x-ds-4 gap-y-ds-4">
            <Pick label="Money out (the bank's Withdrawal or Debit)" value={state.withdrawal} headers={h} none="No column" onChange={(v) => onChange({ withdrawal: v })} />
            <Pick label="Money in (the bank's Deposit or Credit)" value={state.deposit} headers={h} none="No column" onChange={(v) => onChange({ deposit: v })} />
          </div>
        ) : (
          <div className="flex flex-wrap items-start gap-x-ds-4 gap-y-ds-4">
            <Pick label="Amount" value={state.amount} headers={h} none="Choose a column" hint="A minus sign or Dr means money out" onChange={(v) => onChange({ amount: v })} />
            <Pick label="Dr / Cr column (optional)" value={state.direction} headers={h} none="No such column" hint="Only if the amount has no sign of its own" onChange={(v) => onChange({ direction: v })} />
          </div>
        )}
      </fieldset>

      <div className="flex min-w-0 flex-col gap-ds-2">
        <p className="text-body-medium">The first rows of your file ({inspection.rowCount} {inspection.rowCount === 1 ? "row" : "rows"} in all)</p>
        <div className="overflow-x-auto">
          <table className="min-w-full border-collapse">
            <caption className="sr-only">The first rows of the file</caption>
            <thead>
              <tr>{h.map((name, i) => <th key={`${i}-${name}`} scope="col" className={TH}>{name}</th>)}</tr>
            </thead>
            <tbody>
              {inspection.sampleRows.slice(0, 5).map((r) => (
                <tr key={r.rowNumber}>{h.map((name, i) => <td key={`${i}-${name}`} className={TD}>{r.cells[i] ?? ""}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

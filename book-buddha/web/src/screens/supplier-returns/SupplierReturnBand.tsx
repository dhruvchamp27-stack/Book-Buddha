import { useMemo, type ReactElement } from "react";
import { useCurrentBusiness } from "../../app/BusinessSwitcher.js";
import { useSuppliers } from "../suppliers/api.js";

/** supplier id -> name, for the open company. */
export function useSupplierNames(): ReadonlyMap<string, string> {
  const { companyId } = useCurrentBusiness();
  const { data } = useSuppliers(companyId);
  return useMemo(() => new Map((data ?? []).map((s) => [s.id, s.name])), [data]);
}

/** The title of a supplier return. The number is shown exactly as the server gave it, and never invented here. */
export function SupplierReturnBand(props: { number?: string | undefined; chip?: ReactElement; note?: string }): ReactElement {
  return (
    <header
      data-slot="document-band"
      className="flex flex-wrap items-center justify-between gap-ds-3 rounded-md border-l-4 border-border-strong bg-surface-sunken px-ds-4 py-ds-3"
    >
      <div className="flex flex-col gap-0.5">
        <h1 className="text-h1">Debit note to supplier</h1>
        <p className="m-0 text-small text-text-muted">Not a GST document</p>
        <p className="m-0 text-small text-text-muted">{props.number ? `Number: ${props.number}` : "Number: given when you first save"}</p>
      </div>
      <div className="flex items-center gap-ds-2">
        {props.chip}
        {props.note !== undefined && <span className="text-small text-text-muted">{props.note}</span>}
      </div>
    </header>
  );
}

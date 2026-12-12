import type { ReactElement } from "react";
import { useNavigate } from "react-router";
import { Select } from "../../../components/ui/select.js";
import type { ReportRendererProps } from "../viewer/types.js";
import { useParties, type PartyKind } from "./shared.js";

/** Pick a party, then open the existing statement screen (/customers/:id/statement or /suppliers/:id/statement). */
function StatementPicker({ kind }: { kind: PartyKind }): ReactElement {
  const navigate = useNavigate();
  const parties = useParties(kind);
  const word = kind === "customer" ? "customer" : "supplier";
  return (
    <div className="flex max-w-sm flex-col gap-ds-2 py-ds-4">
      <label htmlFor={`${kind}-statement-party`} className="text-body-strong">
        Which {word}?
      </label>
      <Select
        id={`${kind}-statement-party`}
        value=""
        disabled={parties === undefined}
        onChange={(e) => {
          if (e.target.value !== "") navigate(`/${kind}s/${encodeURIComponent(e.target.value)}/statement`);
        }}
      >
        <option value="">{parties === undefined ? "Loading…" : `Choose a ${word}…`}</option>
        {(parties ?? []).map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </Select>
      <p className="m-0 text-body text-text-muted">The statement opens on its own page.</p>
    </div>
  );
}

export const CustomerStatementRenderer = (_props: ReportRendererProps): ReactElement => <StatementPicker kind="customer" />;
export const SupplierStatementRenderer = (_props: ReportRendererProps): ReactElement => <StatementPicker kind="supplier" />;

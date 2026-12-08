import type { ReactElement } from "react";
import { Select } from "@/components/ui/select";
import { TERMS, type TermsKey } from "./form-state.js";

/** Terms: a helper that sets the due date; the label is also saved with the invoice. */
export function TermsSelect(props: { id: string; value: TermsKey | ""; onChange: (key: TermsKey) => void }): ReactElement {
  return (
    <div className="flex w-[170px] flex-col gap-1">
      <label htmlFor={props.id} className="text-small text-text-muted">
        Terms
      </label>
      <Select id={props.id} value={props.value} onChange={(e) => props.onChange(e.target.value as TermsKey)}>
        {props.value === "" && <option value="">No terms</option>}
        {TERMS.map((t) => (
          <option key={t.key} value={t.key}>
            {t.label}
          </option>
        ))}
      </Select>
    </div>
  );
}

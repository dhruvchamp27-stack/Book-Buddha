import type { ReactElement } from "react";
import { Select } from "@/components/ui/select";
import type { FairOption } from "./editor-api.js";

/** Optional Fair. Inactive fairs are hidden (the one already chosen stays visible). */
export function FairPicker(props: {
  id: string;
  fairs: readonly FairOption[];
  value: string;
  onChange: (fairId: string) => void;
}): ReactElement {
  const options = props.fairs.filter((f) => f.active || f.id === props.value);
  return (
    <div className="flex min-w-[200px] flex-col gap-1">
      <label htmlFor={props.id} className="text-small text-text-muted">
        Fair (optional)
      </label>
      <Select id={props.id} value={props.value} onChange={(e) => props.onChange(e.target.value)}>
        <option value="">No fair</option>
        {options.map((f) => (
          <option key={f.id} value={f.id}>
            {f.name}
          </option>
        ))}
      </Select>
    </div>
  );
}

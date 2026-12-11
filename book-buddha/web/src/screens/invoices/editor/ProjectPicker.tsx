import type { ReactElement } from "react";
import { Select } from "@/components/ui/select";
import type { ProjectOption } from "./editor-api.js";

/** Optional Project. Inactive projects are hidden (the one already chosen stays visible). */
export function ProjectPicker(props: {
  id: string;
  projects: readonly ProjectOption[];
  value: string;
  onChange: (projectId: string) => void;
}): ReactElement {
  const options = props.projects.filter((f) => f.active || f.id === props.value);
  return (
    <div className="flex min-w-[200px] flex-col gap-1">
      <label htmlFor={props.id} className="text-small text-text-muted">
        Project (optional)
      </label>
      <Select id={props.id} value={props.value} onChange={(e) => props.onChange(e.target.value)}>
        <option value="">No project</option>
        {options.map((f) => (
          <option key={f.id} value={f.id}>
            {f.name}
          </option>
        ))}
      </Select>
    </div>
  );
}

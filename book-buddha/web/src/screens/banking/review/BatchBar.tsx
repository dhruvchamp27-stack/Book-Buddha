import type { ReactElement } from "react";
import { Button } from "@/components/ui/button";

/** "3 selected · Post selected · Exclude selected · Clear", above the table while at least one ready line is ticked. */
export function BatchBar(props: { count: number; busy: boolean; onPost: () => void; onExclude: () => void; onClear: () => void }): ReactElement {
  return (
    <div role="region" aria-label="Selected lines" className="flex flex-wrap items-center gap-ds-3 border-b border-border bg-surface-sunken px-ds-3 py-ds-2">
      <span className="text-body-medium" aria-live="polite">{props.count} selected</span>
      <Button type="button" size="sm" disabled={props.busy} onClick={props.onPost}>Post selected</Button>
      <Button type="button" size="sm" variant="outline" disabled={props.busy} onClick={props.onExclude}>Exclude selected</Button>
      <Button type="button" size="sm" variant="ghost" disabled={props.busy} onClick={props.onClear}>Clear</Button>
    </div>
  );
}

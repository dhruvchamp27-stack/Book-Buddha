import type { ReactElement } from "react";
import { DateInput } from "@/components/ui/date-input";
import { FOCUS_RING } from "../../../app/BusinessSwitcher.js";
import type { Errors } from "./form-state.js";

/** The "Subscription period" switch and, when on, the From / To dates the subscription covers. */
export function SubscriptionPeriod(props: {
  on: boolean;
  from: string;
  to: string;
  today: string;
  errors: Errors;
  onToggle: (on: boolean) => void;
  onFrom: (iso: string) => void;
  onTo: (iso: string) => void;
}): ReactElement {
  return (
    <div className="flex flex-wrap items-start gap-x-ds-4 gap-y-ds-4">
      <div className="flex items-center gap-ds-3 pt-ds-6">
        <input
          id="inv-subscription"
          type="checkbox"
          role="switch"
          checked={props.on}
          onChange={(e) => props.onToggle(e.target.checked)}
          className={`size-5 accent-primary ${FOCUS_RING}`}
        />
        <label htmlFor="inv-subscription" className="text-body">Subscription period</label>
      </div>
      {props.on && (
        <>
          <DateInput id="inv-sub-from" label="From" value={props.from} today={props.today} error={props.errors["inv-sub-from"]} onChange={props.onFrom} />
          <DateInput id="inv-sub-to" label="To" value={props.to} today={props.today} min={props.from || undefined} error={props.errors["inv-sub-to"]} onChange={props.onTo} />
        </>
      )}
    </div>
  );
}

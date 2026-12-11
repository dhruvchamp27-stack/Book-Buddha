import { useState, type ReactElement } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { formatDate } from "../../../lib/format.js";
import { messageOf, useCreateFinancialYear, useLockFinancialYear, type FinancialYearRow } from "../api.js";

const errorBox = "m-0 rounded-md border border-danger bg-danger-tint px-ds-3 py-ds-2 text-small text-danger";

export const REOPEN_NEEDS_REASON = "Say why you are reopening this financial year.";
export const LOCK_EXPLAINED =
  "Nothing new can be posted with a date in this year. Cancelling an entry still works: its cancellation is posted on today's date, as long as today is not in a locked year.";

function period(y: FinancialYearRow): string {
  return `${formatDate(y.startsOn)} to ${formatDate(y.endsOn)}`;
}

/** Locks a year, or (with `reopen`) opens it again, which needs a reason that goes into the history. */
export function LockDialog(props: { year: FinancialYearRow; reopen: boolean; onClose: () => void }): ReactElement {
  const lock = useLockFinancialYear();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);

  async function confirm(): Promise<void> {
    if (props.reopen && reason.trim() === "") {
      setError(REOPEN_NEEDS_REASON);
      return;
    }
    try {
      await lock.mutateAsync(props.reopen ? { id: props.year.id, locked: false, reason: reason.trim() } : { id: props.year.id, locked: true });
      toast.success(props.reopen ? "Financial year reopened." : "Financial year locked.");
      props.onClose();
    } catch (e) {
      setError(messageOf(e));
    }
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o && !lock.isPending) props.onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{props.reopen ? "Reopen this financial year?" : "Lock this financial year?"}</DialogTitle>
          <DialogDescription>
            {props.reopen
              ? `${period(props.year)} will accept new entries again. Your reason is kept in the history.`
              : `${period(props.year)}. ${LOCK_EXPLAINED}`}
          </DialogDescription>
        </DialogHeader>
        {error !== undefined && <p role="alert" className={errorBox}>{error}</p>}
        <form className="flex flex-col gap-ds-4" onSubmit={(e) => { e.preventDefault(); void confirm(); }}>
          {props.reopen && (
            <div className="flex flex-col gap-1">
              <label htmlFor="reopen-reason" className="text-small text-text-muted">Why are you reopening it?</label>
              <Input id="reopen-reason" value={reason} autoComplete="off" onChange={(e) => { setReason(e.target.value); setError(undefined); }} />
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={props.onClose} disabled={lock.isPending}>Cancel</Button>
            <Button type="submit" disabled={lock.isPending}>{props.reopen ? "Reopen year" : "Lock year"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** The day after the last year ends, and twelve months on from there (the day before the same date next year). */
export function nextYearDates(years: readonly FinancialYearRow[], today: string): { startsOn: string; endsOn: string } {
  const last = years.reduce<string | undefined>((m, y) => (m === undefined || y.endsOn > m ? y.endsOn : m), undefined);
  let startsOn: string;
  if (last !== undefined) startsOn = addDays(last, 1);
  else {
    const year = Number(today.slice(0, 4));
    const month = Number(today.slice(5, 7));
    startsOn = `${month >= 4 ? year : year - 1}-04-01`;
  }
  const nextStart = `${Number(startsOn.slice(0, 4)) + 1}${startsOn.slice(4)}`;
  // 29 February plus a year does not exist; Date rolls it to 1 March, so the end is still the day before.
  const rolled = new Date(`${nextStart}T00:00:00Z`).toISOString().slice(0, 10);
  return { startsOn, endsOn: addDays(rolled, -1) };
}

export function AddYearDialog(props: { businessId: string; years: readonly FinancialYearRow[]; today: string; onClose: () => void }): ReactElement {
  const create = useCreateFinancialYear();
  const initial = nextYearDates(props.years, props.today);
  const [startsOn, setStartsOn] = useState(initial.startsOn);
  const [endsOn, setEndsOn] = useState(initial.endsOn);
  const [error, setError] = useState<string | undefined>(undefined);

  async function save(): Promise<void> {
    if (startsOn === "" || endsOn === "") {
      setError("Enter both the first and last day of the year.");
      return;
    }
    if (endsOn < startsOn) {
      setError("A financial year cannot end before it starts.");
      return;
    }
    try {
      await create.mutateAsync({ businessId: props.businessId, startsOn, endsOn });
      toast.success("Financial year added.");
      props.onClose();
    } catch (e) {
      setError(messageOf(e));
    }
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o && !create.isPending) props.onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add next financial year</DialogTitle>
          <DialogDescription>It starts the day after your last year ends and runs for twelve months. Change the dates if yours differ.</DialogDescription>
        </DialogHeader>
        {error !== undefined && <p role="alert" className={errorBox}>{error}</p>}
        <form className="flex flex-col gap-ds-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <div className="flex flex-wrap gap-ds-4">
            <DateInput id="year-start" label="First day" value={startsOn} today={props.today} onChange={(iso) => { setStartsOn(iso); setError(undefined); }} />
            <DateInput id="year-end" label="Last day" value={endsOn} today={props.today} onChange={(iso) => { setEndsOn(iso); setError(undefined); }} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={props.onClose} disabled={create.isPending}>Cancel</Button>
            <Button type="submit" disabled={create.isPending}>Add year</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

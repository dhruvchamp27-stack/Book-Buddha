import { useState, type ReactElement } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { Input } from "@/components/ui/input";
import { useLeaveGuard } from "@/components/ui/leave-guard";
import { formatDate } from "../../../lib/format.js";
import { RetryIcon } from "../../../ui/icons.js";
import { messageOf, useSaveToday, useTodaySetting, type TodaySetting } from "../api.js";

export const MOVE_BACK_NEEDS_REASON = "Say why you are moving the date back.";

/** Settings: the date Book Buddha treats as today. */
export function TodaySection(): ReactElement {
  const query = useTodaySetting();
  return (
    <div className="flex min-w-0 flex-col gap-ds-6">
      <h1 className="text-h1">Today's date</h1>
      {query.data !== undefined ? (
        <TodayCard setting={query.data} />
      ) : query.isError ? (
        <div role="alert" className="flex flex-col items-start gap-ds-3 rounded-md border border-border bg-surface p-ds-4">
          <p className="text-body text-danger">Couldn't load today's date.</p>
          <Button type="button" variant="outline" onClick={() => void query.refetch()}>
            <RetryIcon size={16} />
            Try again
          </Button>
        </div>
      ) : (
        <p className="text-body text-text-muted" aria-busy="true">Loading…</p>
      )}
    </div>
  );
}

function TodayCard({ setting }: { setting: TodaySetting }): ReactElement {
  const save = useSaveToday();
  const [date, setDate] = useState(setting.today);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);
  const dirty = date !== setting.today || reason.trim() !== "";
  const guard = useLeaveGuard(dirty);

  async function send(next: string | null): Promise<void> {
    setError(undefined);
    const trimmed = reason.trim();
    const target = next ?? null;
    if (target !== null && target < setting.today && trimmed === "") {
      setError(MOVE_BACK_NEEDS_REASON);
      return;
    }
    try {
      const body: { today: string | null; reason?: string } = { today: target };
      if (trimmed !== "") body.reason = trimmed;
      const saved = await save.mutateAsync(body);
      setReason("");
      setDate(saved?.today ?? target ?? setting.today);
      toast.success(target === null ? "Now using the computer's date." : "Today's date saved.");
    } catch (e) {
      setError(messageOf(e));
    }
  }

  const source = setting.source === "set" ? `Set by you to ${formatDate(setting.today)}` : "Using the computer's date";

  return (
    <section aria-label="Working date" className="flex max-w-[640px] flex-col gap-ds-4 rounded-md border border-border bg-surface p-ds-4 shadow-md">
      {guard}
      <div className="flex flex-col gap-ds-1">
        <p className="text-small text-text-muted">Today is</p>
        <p className="text-h2" data-testid="today-value">{formatDate(setting.today)}</p>
        <p className="text-small text-text-muted">{source}</p>
      </div>
      <p className="text-body text-text-muted">
        New invoices, bills and payments start on this date, and Book Buddha asks you to confirm anything dated in an earlier month.
      </p>
      {error !== undefined && (
        <p role="alert" className="m-0 rounded-md border border-danger bg-danger-tint px-ds-3 py-ds-2 text-small text-danger">{error}</p>
      )}
      <div className="flex flex-wrap items-end gap-ds-4">
        <DateInput id="today-date" label="Change today's date to" value={date} today={setting.today} onChange={(iso) => { setDate(iso); setError(undefined); }} />
        <div className="flex min-w-[240px] flex-[1_1_240px] flex-col gap-1">
          <label htmlFor="today-reason" className="text-small text-text-muted">Reason (needed if you move the date back)</label>
          <Input id="today-reason" value={reason} onChange={(e) => { setReason(e.target.value); setError(undefined); }} autoComplete="off" />
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-ds-3">
        <Button type="button" variant="outline" disabled={setting.source !== "set" || save.isPending} onClick={() => void send(null)}>
          Use the computer's date
        </Button>
        <Button type="button" disabled={!dirty || date === "" || save.isPending} onClick={() => void send(date)}>
          Save
        </Button>
      </div>
    </section>
  );
}

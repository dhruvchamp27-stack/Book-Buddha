import { useQueryClient } from "@tanstack/react-query";
import { BookmarkPlus, Save } from "lucide-react";
import { useState, type FormEvent, type ReactElement } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { ReportChoices } from "./choices.js";
import { createSavedReport, saveErrorText, savedReportsKey, updateSavedReport } from "./savedReports.js";

interface Props {
  companyId: string | null;
  /** The BASE report's key ("profit-and-loss"), also when the page was opened from a preset or a saved report. */
  baseKey: string;
  /** The name the dialog starts with: the title above the sheet. */
  defaultName: string;
  /** Everything that makes this report as it is now: the controls, the columns options, the filters and the whole format. */
  getChoices: () => ReportChoices;
  /** The saved report this page was opened from (or has just saved). */
  saved: { id: string; name: string } | null;
  onSaved: (saved: { id: string; name: string }) => void;
}

/** "Save customization" (or, on a saved report, "Save" and "Save as new…"): keeps this report's choices under a name. */
export function SaveControls({ companyId, baseKey, defaultName, getChoices, saved, onSaved }: Props): ReactElement {
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = (): Promise<void> => client.invalidateQueries({ queryKey: savedReportsKey(companyId) });

  async function overwrite(): Promise<void> {
    if (saved === null || busy) return;
    setBusy(true);
    try {
      await updateSavedReport(saved.id, { choices: getChoices() });
      await refresh();
      toast.success(`Saved ${saved.name}`);
    } catch (e) {
      toast.error(saveErrorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function create(event: FormEvent): Promise<void> {
    event.preventDefault();
    const trimmed = name.trim();
    if (companyId === null || busy) return;
    if (trimmed === "") {
      setError("Type a name for this report.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const row = await createSavedReport({ companyId, name: trimmed, reportKey: baseKey, choices: getChoices() });
      await refresh();
      toast.success(`Saved as ${row.name}`);
      onSaved({ id: row.id, name: row.name });
      setOpen(false);
    } catch (e) {
      setError(saveErrorText(e));
    } finally {
      setBusy(false);
    }
  }

  const openDialog = (): void => {
    setName(defaultName);
    setError(null);
    setOpen(true);
  };

  return (
    <>
      {saved !== null && (
        <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => void overwrite()}>
          <Save aria-hidden="true" /> Save
        </Button>
      )}
      <Button type="button" variant="ghost" size="sm" aria-haspopup="dialog" disabled={companyId === null} onClick={openDialog}>
        <BookmarkPlus aria-hidden="true" /> {saved !== null ? "Save as new…" : "Save customization"}
      </Button>
      <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
        <DialogContent>
          <form onSubmit={(e) => void create(e)} className="flex flex-col gap-ds-4">
            <DialogHeader>
              <DialogTitle>Save customization</DialogTitle>
              <DialogDescription>Keeps this report as it looks now, with its columns, filters and display choices. Find it under My custom reports.</DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-1">
              <label htmlFor="saved-report-name" className="text-small text-text-muted">
                Name
              </label>
              <Input id="saved-report-name" value={name} maxLength={80} autoComplete="off" aria-invalid={error !== null} aria-describedby={error !== null ? "saved-report-error" : undefined} onChange={(e) => setName(e.target.value)} />
              {error !== null && (
                <p id="saved-report-error" role="alert" className="m-0 line-clamp-2 text-small text-danger">
                  {error}
                </p>
              )}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" disabled={busy} onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy}>
                Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

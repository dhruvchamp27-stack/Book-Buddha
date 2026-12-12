import { useQueryClient } from "@tanstack/react-query";
import { MoreVertical } from "lucide-react";
import { useState, type FormEvent, type ReactElement } from "react";
import { Link } from "react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../../../components/ui/dropdown-menu.js";
import { ApiError } from "../../../lib/api.js";
import { findReport } from "../catalogue.js";
import { deleteSavedReport, saveErrorText, savedReportPath, savedReportsKey, updateSavedReport, type SavedReport } from "../viewer/savedReports.js";

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

type Action = { kind: "rename"; report: SavedReport } | { kind: "delete"; report: SavedReport } | null;

/** "My custom reports": the reports saved with Save customization. Each opens its base report with the saved choices. */
export function SavedReportsCard({ reports, companyId, searching }: { reports: SavedReport[]; companyId: string | null; searching: boolean }): ReactElement {
  const client = useQueryClient();
  const [action, setAction] = useState<Action>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const refresh = (): Promise<void> => client.invalidateQueries({ queryKey: savedReportsKey(companyId) });
  const close = (): void => {
    if (!busy) setAction(null);
  };

  async function rename(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (action?.kind !== "rename" || busy) return;
    const trimmed = name.trim();
    if (trimmed === "") {
      setError("Type a name for this report.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await updateSavedReport(action.report.id, { name: trimmed });
      await refresh();
      toast.success(`Renamed to ${trimmed}`);
      setAction(null);
    } catch (e) {
      setError(saveErrorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function remove(): Promise<void> {
    if (action?.kind !== "delete" || busy) return;
    setBusy(true);
    try {
      await deleteSavedReport(action.report.id);
      await refresh();
      toast.success(`Deleted ${action.report.name}`);
      setAction(null);
    } catch (e) {
      toast.error(e instanceof ApiError && e.status === 404 ? "That saved report no longer exists." : "The saved report could not be deleted. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="My custom reports" className="rounded-lg border border-border bg-surface p-ds-4">
      <h2 className="m-0 mb-ds-2 text-h3">My custom reports</h2>
      {reports.length === 0 ? (
        <p className="m-0 text-small text-text-muted">{searching ? "No custom report matches your search." : "Customise any report and choose Save customization to keep it here."}</p>
      ) : (
        <ul className="m-0 list-none p-0">
          {reports.map((r) => (
            <li key={r.id} className="flex items-center gap-ds-2 py-ds-1">
              <Link to={savedReportPath(r)} className={`min-w-0 flex-1 truncate text-body text-primary hover:underline ${FOCUS}`}>
                {r.name}
              </Link>
              <span className="shrink-0 text-small text-text-muted">{findReport(r.reportKey)?.title ?? r.reportKey}</span>
              <DropdownMenu>
                <DropdownMenuTrigger
                  aria-label={`Actions for ${r.name}`}
                  className={`inline-flex size-7 shrink-0 items-center justify-center rounded-md text-text-muted hover:bg-surface-sunken hover:text-text ${FOCUS}`}
                >
                  <MoreVertical size={16} aria-hidden="true" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem
                    onSelect={() => {
                      setName(r.name);
                      setError(null);
                      setAction({ kind: "rename", report: r });
                    }}
                  >
                    Rename
                  </DropdownMenuItem>
                  <DropdownMenuItem destructive onSelect={() => setAction({ kind: "delete", report: r })}>
                    Delete
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={action?.kind === "rename"} onOpenChange={(open) => !open && close()}>
        <DialogContent>
          <form onSubmit={(e) => void rename(e)} className="flex flex-col gap-ds-4">
            <DialogHeader>
              <DialogTitle>Rename saved report</DialogTitle>
              <DialogDescription>Only the name changes. The saved choices stay as they are.</DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-1">
              <label htmlFor="rename-saved-report" className="text-small text-text-muted">
                Name
              </label>
              <Input id="rename-saved-report" value={name} maxLength={80} autoComplete="off" aria-invalid={error !== null} aria-describedby={error !== null ? "rename-saved-error" : undefined} onChange={(e) => setName(e.target.value)} />
              {error !== null && (
                <p id="rename-saved-error" role="alert" className="m-0 line-clamp-2 text-small text-danger">
                  {error}
                </p>
              )}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" disabled={busy} onClick={close}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy}>
                Rename
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={action?.kind === "delete"} onOpenChange={(open) => !open && close()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete saved report</DialogTitle>
            <DialogDescription>
              Delete the saved report {action?.kind === "delete" ? action.report.name : ""}? The report itself and your books are not changed.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={close}>
              Cancel
            </Button>
            <Button type="button" variant="destructive" disabled={busy} onClick={() => void remove()}>
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

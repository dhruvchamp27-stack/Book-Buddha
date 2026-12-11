import { useQueryClient } from "@tanstack/react-query";
import { useState, type ReactElement } from "react";
import { toast } from "sonner";
import { Button } from "../../../components/ui/button.js";
import { formatFileSize } from "../../../components/ui/attachment-list.js";
import { Input } from "../../../components/ui/input.js";
import { ApiError } from "../../../lib/api.js";
import { formatDateShort } from "../../../lib/date-entry.js";
import { CheckIcon, CloseIcon, WarningIcon } from "../../../ui/icons.js";
import {
  KIND_WORDS,
  SCOPE_HINTS,
  SCOPE_WORDS,
  backupBytes,
  backupKeys,
  createBackup,
  useBackups,
  verifyBackup,
  type BackupCheck,
  type BackupEntry,
  type BackupScope,
  type BackupVerification,
} from "./api.js";

const CHECK_WORDS: Record<string, string> = {
  manifest: "The backup's list of contents can be read",
  no_unlisted_files: "Nothing extra has been added to the backup",
  database_present: "The books file is there",
  open: "The books file opens",
  integrity_check: "The books file is not damaged",
  foreign_key_check: "Every record links to one that exists",
  journal_balances: "Total debits equal total credits",
  journal_entries_balance: "Every entry balances on its own",
};

function checkWords(name: string): string {
  if (name.startsWith("sha256:")) return `File unchanged: ${name.slice("sha256:".length)}`;
  return CHECK_WORDS[name] ?? name;
}

function errorText(error: unknown): string {
  return error instanceof ApiError ? error.message : "Something went wrong. Try again.";
}

function whenText(createdAt: string, istDate: string): string {
  const time = new Date(createdAt);
  const clock = Number.isNaN(time.getTime())
    ? ""
    : `, ${time.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })}`;
  return `${formatDateShort(istDate)}${clock}`;
}

function newestFirst(entries: BackupEntry[]): BackupEntry[] {
  return [...entries].sort((a, b) => {
    if (a.manifest !== null && b.manifest !== null) return a.manifest.createdAt < b.manifest.createdAt ? 1 : a.manifest.createdAt > b.manifest.createdAt ? -1 : 0;
    if (a.manifest !== null) return -1;
    if (b.manifest !== null) return 1;
    return a.id < b.id ? -1 : 1;
  });
}

function CheckList({ checks }: { checks: readonly BackupCheck[] }): ReactElement {
  return (
    <ul className="m-0 flex list-none flex-col gap-ds-2 p-0 text-body">
      {checks.map((c) => (
        <li key={c.name} data-ok={c.ok} className="flex items-start gap-ds-2">
          {c.ok ? <CheckIcon aria-hidden="true" className="mt-ds-1 size-4 shrink-0 text-primary" /> : <CloseIcon aria-hidden="true" className="mt-ds-1 size-4 shrink-0 text-danger" />}
          <span>
            <span className="font-medium">{c.ok ? "Passed" : "Failed"}: </span>
            {checkWords(c.name)}.<span className="block text-small text-text-muted">{c.detail}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function BackupRow({ entry }: { entry: BackupEntry }): ReactElement {
  const [checking, setChecking] = useState(false);
  const [report, setReport] = useState<BackupVerification | null>(null);
  const [error, setError] = useState<string | null>(null);
  const m = entry.manifest;

  async function check(): Promise<void> {
    setChecking(true);
    setError(null);
    try {
      setReport(await verifyBackup(entry.id));
    } catch (e) {
      setReport(null);
      setError(errorText(e));
    } finally {
      setChecking(false);
    }
  }

  if (m === null) {
    return (
      <li className="flex flex-col gap-ds-1 rounded-md border border-border bg-surface p-ds-4">
        <span className="flex items-center gap-ds-2 font-medium">
          <WarningIcon aria-hidden="true" className="size-4 text-warning" />
          Not a usable backup
        </span>
        <span className="text-small text-text-muted">{entry.problem ?? "This folder could not be read."}</span>
      </li>
    );
  }

  return (
    <li className="flex flex-col gap-ds-3 rounded-md border border-border bg-surface p-ds-4">
      <div className="flex flex-wrap items-center gap-x-ds-6 gap-y-ds-2">
        <span className="font-medium">{whenText(m.createdAt, m.istDate)}</span>
        <span>{SCOPE_WORDS[m.scope]}</span>
        <span className="text-text-muted">{formatFileSize(backupBytes(m))}</span>
        {m.kind !== "MANUAL" && <span className="text-small text-text-muted">{KIND_WORDS[m.kind] ?? m.kind}</span>}
        {m.label !== null && <span className="text-text-muted">“{m.label}”</span>}
        {m.status === "FAILED" && <span className="text-danger">This backup failed its own check.</span>}
        <span className="flex-1" />
        <Button type="button" variant="outline" size="sm" disabled={checking} onClick={() => void check()} aria-label={`Check this backup from ${whenText(m.createdAt, m.istDate)}`}>
          {checking ? "Checking…" : "Check this backup"}
        </Button>
      </div>
      {error !== null && (
        <p role="alert" className="m-0 text-body text-danger">
          {error}
        </p>
      )}
      {report !== null && (
        <div className="flex flex-col gap-ds-2" role="status">
          <p className="m-0 font-medium">{report.ok ? "This backup is good. Every check passed." : "This backup has problems. Make a new one, and do not rely on this one."}</p>
          <CheckList checks={report.checks} />
        </div>
      )}
    </li>
  );
}

export function BackupsSection(): ReactElement {
  const client = useQueryClient();
  const backups = useBackups();
  const [scope, setScope] = useState<BackupScope>("DATABASE_ONLY");
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function backUpNow(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      const trimmed = label.trim();
      await createBackup({ scope, ...(trimmed === "" ? {} : { label: trimmed }) });
      setLabel("");
      toast.success("Backup made.");
      await client.invalidateQueries({ queryKey: backupKeys.all });
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const entries = backups.data === undefined ? undefined : newestFirst(backups.data);

  return (
    <div className="flex min-w-0 flex-col gap-ds-6">
      <h1 className="m-0 text-h1">Backups</h1>
      <p className="m-0 max-w-prose text-body text-text-muted">
        A backup is a safe copy of your books, kept on this computer. Make one before big changes, like an import.
      </p>

      <section aria-label="Back up now" className="flex max-w-xl flex-col gap-ds-4">
        <h2 className="m-0 text-h2">Back up now</h2>
        <fieldset className="m-0 flex flex-col gap-ds-2 border-0 p-0">
          <legend className="mb-ds-2 text-small text-text-muted">What to include</legend>
          {(["DATABASE_ONLY", "EVERYTHING"] as const).map((s) => (
            <label key={s} className="flex cursor-pointer items-start gap-ds-3 rounded-md border border-border p-ds-3">
              <input type="radio" name="backup-scope" className="mt-ds-1" checked={scope === s} onChange={() => setScope(s)} />
              <span className="flex flex-col">
                <span className="font-medium">{SCOPE_WORDS[s]}</span>
                <span className="text-small text-text-muted">{SCOPE_HINTS[s]}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <div className="flex flex-col gap-ds-1">
          <label htmlFor="backup-label" className="text-small text-text-muted">
            A note to remember it by (optional)
          </label>
          <Input id="backup-label" value={label} maxLength={200} placeholder="For example: before the March import" onChange={(e) => setLabel(e.target.value)} />
        </div>
        {error !== null && (
          <p role="alert" className="m-0 flex items-start gap-ds-2 text-body text-danger">
            <WarningIcon aria-hidden="true" className="mt-ds-1 size-4 shrink-0" />
            <span>{error}</span>
          </p>
        )}
        <div className="flex items-center gap-ds-3">
          <Button type="button" disabled={busy} onClick={() => void backUpNow()}>
            {busy ? "Backing up…" : "Back up now"}
          </Button>
          {busy && (
            <span role="status" className="text-small text-text-muted">
              Making a copy and checking it…
            </span>
          )}
        </div>
      </section>

      <section aria-label="Your backups" className="flex flex-col gap-ds-3">
        <h2 className="m-0 text-h2">Your backups</h2>
        {backups.isPending && <p className="m-0 text-text-muted">Loading…</p>}
        {backups.isError && <p role="alert" className="m-0 text-danger">Your backups could not be loaded. Try again.</p>}
        {entries !== undefined && entries.length === 0 && <p className="m-0 text-text-muted">No backups yet. Use “Back up now” to make the first one.</p>}
        {entries !== undefined && entries.length > 0 && (
          <ul className="m-0 flex list-none flex-col gap-ds-3 p-0">
            {entries.map((e) => (
              <BackupRow key={e.id} entry={e} />
            ))}
          </ul>
        )}
        <p className="m-0 text-small text-text-muted">Restoring a backup comes with the desktop app.</p>
      </section>
    </div>
  );
}

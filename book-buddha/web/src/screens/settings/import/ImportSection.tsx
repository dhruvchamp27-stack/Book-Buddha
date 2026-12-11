import { useQueryClient } from "@tanstack/react-query";
import { useId, useRef, useState, type DragEvent, type ReactElement } from "react";
import { useCompany, useBusinesses, useCurrentBusiness } from "../../../app/BusinessSwitcher.js";
import { Button } from "../../../components/ui/button.js";
import { Checkbox } from "../../../components/ui/checkbox.js";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../../components/ui/dialog.js";
import { Select } from "../../../components/ui/select.js";
import { ApiError } from "../../../lib/api.js";
import { formatDateShort } from "../../../lib/date-entry.js";
import { CheckIcon, UploadIcon, WarningIcon } from "../../../ui/icons.js";
import {
  DATE_FORMATS,
  IMPORT_ACCEPT,
  KIND_NAMES,
  checkImportFile,
  importKeys,
  inspectImport,
  kindName,
  readBase64,
  runImport,
  useImportKinds,
  useLastImports,
  type DateFormat,
  type ImportKindInfo,
  type ImportOutcome,
  type ImportRunBody,
  type ImportRunResult,
  type InspectResult,
} from "./api.js";

const STEPS = ["What", "File", "Match columns", "Check"] as const;
const SHOWN_ROWS = 50;
const BACKDATED_WORDS = "already reported";

function errorText(error: unknown): string {
  return error instanceof ApiError ? error.message : "Something went wrong. Try again.";
}

function rowsLabel(outcome: ImportOutcome): string {
  const rows = outcome.rowNumbers;
  if (rows.length === 0) return outcome.reference;
  return rows.length === 1 ? `Row ${rows[0]}` : `Rows ${rows.join(", ")}`;
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

function StepBar({ step }: { step: number }): ReactElement {
  return (
    <ol aria-label="Import steps" className="m-0 flex list-none flex-wrap gap-ds-4 p-0 text-small">
      {STEPS.map((name, i) => {
        const n = i + 1;
        const current = n === step;
        return (
          <li key={name} aria-current={current ? "step" : undefined} className={current ? "font-semibold text-text" : n < step ? "text-text" : "text-text-muted"}>
            {n}. {name}
            {n < step && <CheckIcon aria-hidden="true" className="ml-ds-1 inline size-4 text-primary" />}
          </li>
        );
      })}
    </ol>
  );
}

function ProblemList({ title, items }: { title: string; items: ImportOutcome[] }): ReactElement | null {
  if (items.length === 0) return null;
  return (
    <section aria-label={title} className="flex flex-col gap-ds-2">
      <h3 className="m-0 text-h3">{title}</h3>
      <ul className="m-0 flex list-none flex-col gap-ds-1 p-0 text-body">
        {items.slice(0, SHOWN_ROWS).map((o, i) => (
          <li key={`${o.reference}-${i}`} className="flex flex-wrap gap-ds-2">
            <span className="font-medium">{rowsLabel(o)}:</span>
            <span>{o.message ?? "This row could not be imported."}</span>
          </li>
        ))}
      </ul>
      {items.length > SHOWN_ROWS && <p className="m-0 text-small text-text-muted">…and {items.length - SHOWN_ROWS} more.</p>}
    </section>
  );
}

function Counts({ result, done }: { result: ImportRunResult; done: boolean }): ReactElement {
  const cells: Array<[string, number]> = [
    [done ? "Added" : "Will be added", result.created],
    ...(result.updated > 0 ? ([[done ? "Updated" : "Will be updated", result.updated]] as Array<[string, number]>) : []),
    ["Skipped", result.skipped],
    ["Could not import", result.failed],
  ];
  return (
    <dl className="m-0 flex flex-wrap gap-ds-6">
      {cells.map(([label, n]) => (
        <div key={label} className="flex flex-col">
          <dt className="text-small text-text-muted">{label}</dt>
          <dd className="m-0 text-h2">{n}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ImportSection(): ReactElement {
  const client = useQueryClient();
  const company = useCompany();
  const companyId = company?.id ?? null;
  const { businessId: currentBusinessId } = useCurrentBusiness();
  const businesses = useBusinesses(companyId);
  const kinds = useImportKinds();
  const last = useLastImports(companyId);
  const fileInput = useRef<HTMLInputElement>(null);
  const fileHint = useId();

  const [step, setStep] = useState(1);
  const [kind, setKind] = useState<string | null>(null);
  const [file, setFile] = useState<{ name: string; contentBase64: string } | null>(null);
  const [inspected, setInspected] = useState<InspectResult | null>(null);
  const [map, setMap] = useState<Record<string, string>>({});
  const [dateFormat, setDateFormat] = useState<DateFormat>("DD/MM/YYYY");
  const [pickedBusiness, setPickedBusiness] = useState<string>("");
  const [preview, setPreview] = useState<ImportRunResult | null>(null);
  const [result, setResult] = useState<ImportRunResult | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [askBackdated, setAskBackdated] = useState(false);
  const [ticked, setTicked] = useState(false);

  const kindInfo: ImportKindInfo | undefined = kinds.data?.find((k) => k.kind === kind);
  const needsBusiness = kindInfo?.scope === "BUSINESS";
  const businessId = needsBusiness ? (pickedBusiness !== "" ? pickedBusiness : (currentBusinessId ?? "")) : "";
  const missingRequired = (kindInfo?.fields ?? []).filter((f) => f.required && (map[f.key] ?? "") === "");
  const canCheck = kindInfo !== undefined && missingRequired.length === 0 && (!needsBusiness || businessId !== "");

  function reset(): void {
    setStep(1);
    setKind(null);
    setFile(null);
    setInspected(null);
    setMap({});
    setPickedBusiness("");
    setPreview(null);
    setResult(null);
    setError(null);
    setAskBackdated(false);
    setTicked(false);
    if (fileInput.current) fileInput.current.value = "";
  }

  async function take(files: FileList | File[]): Promise<void> {
    const picked = Array.from(files)[0];
    if (picked === undefined || busy !== null || kind === null) return;
    const refusal = checkImportFile(picked);
    if (refusal !== null) {
      setError(refusal);
      return;
    }
    setError(null);
    setBusy("Reading the file…");
    try {
      const contentBase64 = await readBase64(picked);
      const found = await inspectImport({ kind, fileName: picked.name, contentBase64 });
      setFile({ name: picked.name, contentBase64 });
      setInspected(found);
      setMap({ ...found.suggestedColumnMap });
      setPreview(null);
    } catch (e) {
      setFile(null);
      setInspected(null);
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  function body(): ImportRunBody | null {
    if (kind === null || file === null || companyId === null) return null;
    const columnMap: Record<string, string> = {};
    for (const [key, header] of Object.entries(map)) if (header !== "") columnMap[key] = header;
    return {
      kind,
      fileName: file.name,
      contentBase64: file.contentBase64,
      columnMap,
      companyId,
      ...(needsBusiness && businessId !== "" ? { businessId } : {}),
      dateFormat,
    };
  }

  async function check(): Promise<void> {
    const b = body();
    if (b === null) return;
    setError(null);
    setBusy("Checking the file…");
    try {
      setPreview(await runImport("preview", b));
      setStep(4);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  async function commit(confirmed: boolean): Promise<void> {
    const b = body();
    if (b === null) return;
    setError(null);
    setBusy("Importing…");
    try {
      const done = await runImport("commit", confirmed ? { ...b, confirmBackdatedMonth: true } : b);
      setResult(done);
      setAskBackdated(false);
      setTicked(false);
      await client.invalidateQueries({ queryKey: importKeys.last(companyId) });
    } catch (e) {
      // The server refuses an unconfirmed back-dated import as a plain 400 that says so; ask, then send it again with the flag.
      if (!confirmed && e instanceof ApiError && e.status === 400 && e.message.includes(BACKDATED_WORDS)) {
        setAskBackdated(true);
      } else {
        setAskBackdated(false);
        setError(errorText(e));
      }
    } finally {
      setBusy(null);
    }
  }

  function onImport(): void {
    if (preview !== null && preview.backdated > 0) {
      setTicked(false);
      setAskBackdated(true);
      return;
    }
    void commit(false);
  }

  const onDrop = (e: DragEvent<HTMLDivElement>): void => {
    e.preventDefault();
    setOver(false);
    void take(e.dataTransfer.files);
  };

  const shown = result ?? preview;
  const failed = shown?.outcomes.filter((o) => o.status === "FAILED") ?? [];
  const skipped = shown?.outcomes.filter((o) => o.status === "SKIPPED") ?? [];
  const nothingToImport = preview !== null && preview.created + preview.updated === 0;

  return (
    <div className="flex min-w-0 flex-col gap-ds-6">
      <h1 className="m-0 text-h1">Import</h1>
      <p className="m-0 max-w-prose text-body text-text-muted">
        Bring in a list or past records from a CSV or Excel file. You see what will happen before anything is saved.
      </p>

      {result === null && <StepBar step={step} />}

      {error !== null && (
        <p role="alert" className="m-0 flex items-start gap-ds-2 text-body text-danger">
          <WarningIcon aria-hidden="true" className="mt-ds-1 size-4 shrink-0" />
          <span>{error}</span>
        </p>
      )}
      {busy !== null && (
        <p role="status" className="m-0 text-small text-text-muted">
          {busy}
        </p>
      )}

      {result === null && step === 1 && (
        <section aria-label="What to import" className="flex flex-col gap-ds-4">
          <h2 className="m-0 text-h2">What do you want to import?</h2>
          {kinds.isPending && <p className="m-0 text-text-muted">Loading…</p>}
          {kinds.isError && <p role="alert" className="m-0 text-danger">The list of things you can import could not be loaded. Try again.</p>}
          <div role="radiogroup" aria-label="What to import" className="grid gap-ds-2 sm:grid-cols-2">
            {kinds.data?.map((k) => {
              const id = `import-kind-${k.kind}`;
              return (
                <label key={k.kind} htmlFor={id} className={`flex cursor-pointer items-start gap-ds-3 rounded-md border p-ds-4 ${kind === k.kind ? "border-primary bg-primary-tint" : "border-border bg-surface"}`}>
                  <input
                    id={id}
                    type="radio"
                    name="import-kind"
                    className="mt-ds-1"
                    checked={kind === k.kind}
                    onChange={() => {
                      setKind(k.kind);
                      setFile(null);
                      setInspected(null);
                      setMap({});
                      setPreview(null);
                      setError(null);
                    }}
                  />
                  <span className="flex flex-col">
                    <span className="font-medium">{kindName(k.kind)}</span>
                    <span className="text-small text-text-muted">{KIND_NAMES[k.kind]?.hint ?? ""}</span>
                  </span>
                </label>
              );
            })}
          </div>
          <div>
            <Button type="button" disabled={kind === null} onClick={() => setStep(2)}>
              Next
            </Button>
          </div>
        </section>
      )}

      {result === null && step === 2 && kind !== null && (
        <section aria-label="Choose the file" className="flex flex-col gap-ds-4">
          <h2 className="m-0 text-h2">Choose your {kindName(kind).toLowerCase()} file</h2>
          <div
            data-slot="import-drop"
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={onDrop}
            className={`flex flex-col gap-ds-2 rounded-md border border-dashed p-ds-6 ${over ? "border-primary bg-primary-tint" : "border-border-strong bg-surface-sunken"}`}
          >
            <div className="flex flex-wrap items-center gap-ds-3">
              <Button type="button" variant="outline" size="sm" disabled={busy !== null} onClick={() => fileInput.current?.click()}>
                <UploadIcon aria-hidden="true" className="size-4" />
                Choose file
              </Button>
              <span className="text-small text-text-muted">or drop a file here</span>
              <input
                ref={fileInput}
                type="file"
                accept={IMPORT_ACCEPT}
                aria-label="Choose a file to import"
                aria-describedby={fileHint}
                className="sr-only"
                tabIndex={-1}
                disabled={busy !== null}
                onChange={(e) => {
                  if (e.target.files) void take(e.target.files);
                }}
              />
            </div>
            <p id={fileHint} className="m-0 text-small text-text-muted">
              CSV or Excel (.xlsx). The first row should be the column names.
            </p>
          </div>
          {file !== null && inspected !== null && (
            <div className="flex flex-col gap-ds-2">
              <p className="m-0 text-body">
                <span className="font-medium">{file.name}</span>: {plural(inspected.rowCount, "row", "rows")} found.
              </p>
              {inspected.sampleRows.length > 0 && (
                <div className="overflow-x-auto rounded-md border border-border">
                  <table className="w-full border-collapse text-small">
                    <caption className="sr-only">First rows of the file</caption>
                    <thead>
                      <tr>
                        {inspected.headers.map((h) => (
                          <th key={h} scope="col" className="border-b border-border p-ds-2 text-left font-medium">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {inspected.sampleRows.slice(0, 3).map((row, i) => (
                        <tr key={i}>
                          {inspected.headers.map((h) => (
                            <td key={h} className="p-ds-2 text-text-muted">
                              {row[h] ?? ""}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
          <div className="flex gap-ds-3">
            <Button type="button" variant="outline" onClick={() => setStep(1)}>
              Back
            </Button>
            <Button type="button" disabled={inspected === null || inspected.rowCount === 0 || busy !== null} onClick={() => setStep(3)}>
              Next
            </Button>
          </div>
        </section>
      )}

      {result === null && step === 3 && kindInfo !== undefined && inspected !== null && (
        <section aria-label="Match columns" className="flex flex-col gap-ds-4">
          <h2 className="m-0 text-h2">Match your columns</h2>
          <p className="m-0 max-w-prose text-body text-text-muted">
            For each thing we need, pick the column in your file that holds it. We guessed where we could. Fields marked required must be matched.
          </p>
          <div className="grid max-w-xl gap-ds-3">
            {kindInfo.fields.map((f) => {
              const id = `import-map-${f.key}`;
              return (
                <div key={f.key} className="flex flex-col gap-ds-1">
                  <label htmlFor={id} className="text-small text-text-muted">
                    {f.label}
                    {f.required && <span className="text-danger"> (required)</span>}
                  </label>
                  <Select id={id} value={map[f.key] ?? ""} onChange={(e) => setMap((prev) => ({ ...prev, [f.key]: e.target.value }))}>
                    <option value="">{f.required ? "Choose a column…" : "Don't import this"}</option>
                    {inspected.headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </Select>
                </div>
              );
            })}
            <div className="flex flex-col gap-ds-1">
              <label htmlFor="import-date-format" className="text-small text-text-muted">
                How are dates written in your file?
              </label>
              <Select id="import-date-format" value={dateFormat} onChange={(e) => setDateFormat(e.target.value as DateFormat)}>
                {DATE_FORMATS.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </Select>
            </div>
            {needsBusiness && (
              <div className="flex flex-col gap-ds-1">
                <label htmlFor="import-business" className="text-small text-text-muted">
                  Which business is this for? <span className="text-danger">(required)</span>
                </label>
                <Select id="import-business" value={businessId} onChange={(e) => setPickedBusiness(e.target.value)}>
                  <option value="">Choose a business…</option>
                  {businesses?.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </Select>
              </div>
            )}
          </div>
          {missingRequired.length > 0 && (
            <p className="m-0 text-small text-text-muted">Still to match: {missingRequired.map((f) => f.label).join(", ")}.</p>
          )}
          <div className="flex gap-ds-3">
            <Button type="button" variant="outline" onClick={() => setStep(2)}>
              Back
            </Button>
            <Button type="button" disabled={!canCheck || busy !== null} onClick={() => void check()}>
              Check the file
            </Button>
          </div>
        </section>
      )}

      {result === null && step === 4 && preview !== null && (
        <section aria-label="Check before importing" className="flex flex-col gap-ds-4">
          <h2 className="m-0 text-h2">Here is what will happen</h2>
          <p className="m-0 text-body text-text-muted">Nothing is saved yet. This is only a check of {plural(preview.totalRows, "row", "rows")}.</p>
          <Counts result={preview} done={false} />
          {preview.backdated > 0 && (
            <p className="m-0 flex items-start gap-ds-2 text-body">
              <WarningIcon aria-hidden="true" className="mt-ds-1 size-4 shrink-0 text-warning" />
              <span>{plural(preview.backdated, "row is", "rows are")} dated in an earlier month, which changes figures you have already reported. You will be asked to confirm.</span>
            </p>
          )}
          <ProblemList title="Rows that could not be imported" items={failed} />
          <ProblemList title="Rows that will be skipped" items={skipped} />
          {nothingToImport && <p className="m-0 text-body text-text-muted">Nothing here can be imported. Fix the file and check it again.</p>}
          <div className="flex gap-ds-3">
            <Button type="button" variant="outline" onClick={() => setStep(3)}>
              Back
            </Button>
            <Button type="button" disabled={nothingToImport || busy !== null} onClick={onImport}>
              Import
            </Button>
          </div>
        </section>
      )}

      {result !== null && shown !== null && (
        <section aria-label="Import result" className="flex flex-col gap-ds-4">
          <h2 className="m-0 text-h2">Import finished</h2>
          <p role="status" className="m-0 text-body">
            {kindName(result.kind)}: {plural(result.created + result.updated, "row", "rows")} imported.
          </p>
          <Counts result={result} done />
          <ProblemList title="Rows that could not be imported" items={failed} />
          <ProblemList title="Rows that were skipped" items={skipped} />
          <div>
            <Button type="button" onClick={reset}>
              Import another file
            </Button>
          </div>
        </section>
      )}

      <section aria-label="Recent imports" className="flex flex-col gap-ds-2">
        <h2 className="m-0 text-h2">Recent imports</h2>
        {last.isPending && <p className="m-0 text-text-muted">Loading…</p>}
        {last.isError && <p role="alert" className="m-0 text-danger">Recent imports could not be loaded.</p>}
        {last.data !== undefined && last.data.length === 0 && <p className="m-0 text-text-muted">Nothing has been imported yet.</p>}
        {last.data !== undefined && last.data.length > 0 && (
          <div className="overflow-x-auto rounded-md border border-border">
            <table className="w-full border-collapse text-body">
              <thead>
                <tr className="text-left text-small text-text-muted">
                  <th scope="col" className="p-ds-2 font-medium">What</th>
                  <th scope="col" className="p-ds-2 font-medium">File</th>
                  <th scope="col" className="p-ds-2 font-medium">When</th>
                  <th scope="col" className="p-ds-2 font-medium">Added</th>
                  <th scope="col" className="p-ds-2 font-medium">Skipped</th>
                  <th scope="col" className="p-ds-2 font-medium">Could not import</th>
                </tr>
              </thead>
              <tbody>
                {last.data.map((r) => (
                  <tr key={r.kind} className="border-t border-border">
                    <td className="p-ds-2">{kindName(r.kind)}</td>
                    <td className="p-ds-2">{r.fileName}</td>
                    <td className="p-ds-2">{formatDateShort(r.committedAt.slice(0, 10))}</td>
                    <td className="p-ds-2">{r.created}</td>
                    <td className="p-ds-2">{r.skipped}</td>
                    <td className="p-ds-2">{r.failed}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Dialog open={askBackdated} onOpenChange={(o) => { if (!o && busy === null) setAskBackdated(false); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Import into an earlier month?</DialogTitle>
            <DialogDescription>
              {preview !== null && preview.backdated > 0 ? plural(preview.backdated, "row is", "rows are") : "Some rows are"} dated in a month you have already reported.
              Importing them changes figures you have already reported.
            </DialogDescription>
          </DialogHeader>
          <label htmlFor="import-backdated-ok" className="flex min-h-6 cursor-pointer items-start gap-ds-2 text-body">
            <Checkbox id="import-backdated-ok" className="mt-ds-1" checked={ticked} onCheckedChange={(c) => setTicked(c === true)} />
            <span>I understand, import them anyway.</span>
          </label>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setAskBackdated(false)}>
              Go back
            </Button>
            <Button type="button" disabled={!ticked || busy !== null} onClick={() => void commit(true)}>
              Import anyway
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

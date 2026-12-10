import { useEffect, useId, useRef, useState, type DragEvent, type ReactElement } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { StickyActionBar } from "@/components/ui/sticky-action-bar";
import { useCurrentBusiness } from "../../../app/BusinessSwitcher.js";
import { ApiError } from "../../../lib/api.js";
import { formatDateShort } from "../../../lib/date-entry.js";
import { useBankAccounts } from "../../invoices/editor/editor-api.js";
import { UploadIcon } from "../../../ui/icons.js";
import {
  importsKey, MAX_FILE_BYTES, readBase64, useCommit, useInspect, usePastImports, usePreview,
  type Inspection, type RunBody, type StatementFile, type StatementRun,
} from "./api.js";
import { initialMap, MapStep, toColumnMap, type MapState } from "./MapStep.js";
import { PreviewStep } from "./PreviewStep.js";

type Step = 1 | 2 | 3 | 4 | 5;
const STEP_NAMES = ["Upload", "Match columns", "Check", "Import", "Done"] as const;
const WRONG_TYPE = "This file type can't be read. Use a CSV or Excel (.xlsx) file from your bank.";
const TOO_BIG = "That file is bigger than 14 MB. Download a shorter period from your bank.";
const FAILED = "Something went wrong. Try again.";

function plain(error: unknown): string {
  return error instanceof ApiError && error.status < 500 ? error.message : error instanceof ApiError && error.status === 0 ? error.message : FAILED;
}

function Steps({ step }: { step: Step }): ReactElement {
  return (
    <ol aria-label="Steps" className="m-0 flex list-none flex-wrap gap-x-ds-6 gap-y-ds-1 p-0 text-small">
      {STEP_NAMES.map((name, i) => {
        const n = i + 1;
        const state = n < step ? "done" : n === step ? "current" : "todo";
        return (
          <li key={name} aria-current={state === "current" ? "step" : undefined} className={state === "current" ? "text-body-medium text-text" : "text-text-muted"}>
            {n}. {name}
            {state === "done" && <span className="sr-only"> (done)</span>}
          </li>
        );
      })}
    </ol>
  );
}

/** /banking/:code/import: bring a bank's statement file in as lines to review. Nothing is saved until the Import step. */
export function StatementImportPage(): ReactElement {
  const { code = "" } = useParams();
  const navigate = useNavigate();
  const client = useQueryClient();
  const { companyId, businessId } = useCurrentBusiness();
  const accounts = useBankAccounts(companyId);
  const accountName = accounts.data?.find((a) => a.code === code)?.name ?? code;

  const [step, setStep] = useState<Step>(1);
  const [file, setFile] = useState<StatementFile | null>(null);
  const [inspection, setInspection] = useState<Inspection | null>(null);
  const [map, setMap] = useState<MapState | null>(null);
  const [run, setRun] = useState<StatementRun | null>(null);
  const [result, setResult] = useState<StatementRun | null>(null);
  const [problem, setProblem] = useState<string | undefined>();
  const [reading, setReading] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const hintId = useId();

  const inspect = useInspect();
  const preview = usePreview();
  const commit = useCommit();
  const busy = reading || inspect.isPending || preview.isPending || commit.isPending;

  useEffect(() => {
    heading.current?.focus();
  }, [step]);

  async function take(files: FileList | File[] | null): Promise<void> {
    const f = files === null ? undefined : Array.from(files)[0];
    if (f === undefined || busy) return;
    setProblem(undefined);
    setFile(null);
    setInspection(null);
    if (!/\.(csv|xlsx)$/i.test(f.name)) return void setProblem(WRONG_TYPE);
    if (f.size > MAX_FILE_BYTES) return void setProblem(TOO_BIG);
    setReading(true);
    try {
      const sent: StatementFile = { fileName: f.name, contentBase64: await readBase64(f) };
      const found = await inspect.mutateAsync(sent);
      setFile(sent);
      setInspection(found);
      setMap(initialMap(found));
    } catch (error) {
      setProblem(error instanceof ApiError ? plain(error) : "This file could not be read.");
    } finally {
      setReading(false);
      if (input.current) input.current.value = "";
    }
  }

  function body(): RunBody | null {
    if (file === null || map === null || companyId === null) return null;
    const columnMap = toColumnMap(map);
    if (columnMap === null) return null;
    return {
      ...file, companyId, accountCode: code, columnMap: columnMap as Record<string, string>, dateFormat: map.dateFormat,
      ...(businessId !== null ? { businessId } : {}),
    };
  }

  async function toCheck(): Promise<void> {
    const b = body();
    if (b === null) return;
    setProblem(undefined);
    try {
      setRun(await preview.mutateAsync(b));
      setStep(3);
    } catch (error) {
      setProblem(plain(error));
    }
  }

  async function doImport(): Promise<void> {
    const b = body();
    if (b === null || busy) return;
    setProblem(undefined);
    try {
      const done = await commit.mutateAsync(b);
      setResult(done);
      setStep(5);
      await client.invalidateQueries({ queryKey: importsKey(companyId, code) });
    } catch (error) {
      setProblem(plain(error));
    }
  }

  function goBack(to: Step): void {
    setProblem(undefined);
    setStep(to);
  }

  const mapReady = map !== null && toColumnMap(map) !== null;
  const titles: Record<Step, string> = {
    1: "Upload your bank statement",
    2: "Match the columns",
    3: "Check what will be imported",
    4: "Import",
    5: "Import finished",
  };

  return (
    <div className="flex min-w-0 flex-col gap-ds-6">
      <header className="flex flex-col gap-ds-2">
        <p className="text-small text-text-muted">Import bank transactions · {accountName}</p>
        <h1 ref={heading} tabIndex={-1} className="text-h1 outline-none">{titles[step]}</h1>
        <Steps step={step} />
        {step < 4 && <p className="text-small text-text-muted">Nothing is saved until you choose Import. Lines you import wait in the review list; none reaches your books by itself.</p>}
      </header>

      {problem !== undefined && <p role="alert" className="rounded-md border border-danger bg-danger-tint px-ds-4 py-ds-2 text-body text-danger">{problem}</p>}

      {step === 1 && (
        <>
          <div
            data-slot="statement-drop"
            onDragOver={(e: DragEvent<HTMLDivElement>) => { e.preventDefault(); setOver(true); }}
            onDragLeave={() => setOver(false)}
            onDrop={(e: DragEvent<HTMLDivElement>) => { e.preventDefault(); setOver(false); void take(e.dataTransfer.files); }}
            className={`flex flex-col items-center gap-ds-3 rounded-md border border-dashed p-ds-8 text-center ${over ? "border-primary bg-primary-tint" : "border-border-strong bg-surface-sunken"}`}
          >
            <UploadIcon size={20} />
            <p className="text-body">Drag your bank statement here, or</p>
            <Button type="button" variant="outline" disabled={busy} aria-describedby={hintId} onClick={() => input.current?.click()}>
              {busy ? "Reading the file…" : "Choose a file"}
            </Button>
            <input ref={input} type="file" accept=".csv,.xlsx" aria-label="Bank statement file" tabIndex={-1} className="sr-only" onChange={(e) => void take(e.target.files)} />
            <p id={hintId} className="text-small text-text-muted">A CSV or Excel (.xlsx) file, up to 14 MB. Most banks let you download one from net banking.</p>
          </div>
          {file !== null && inspection !== null && (
            <p role="status" className="text-body">
              <span className="text-body-medium">{file.fileName}</span> is ready: {inspection.rowCount} {inspection.rowCount === 1 ? "row" : "rows"} found. Choose Next to match its columns.
            </p>
          )}
          <EarlierImports companyId={companyId} code={code} />
        </>
      )}

      {step === 2 && inspection !== null && map !== null && (
        <MapStep inspection={inspection} state={map} onChange={(patch) => { setProblem(undefined); setMap({ ...map, ...patch }); }} />
      )}

      {step === 3 && run !== null && <PreviewStep run={run} />}

      {step === 5 && result !== null && (
        <div className="flex flex-col gap-ds-3">
          <p role="status" aria-live="polite" className="text-h2">
            {result.added} {result.added === 1 ? "line" : "lines"} added, {result.duplicates} already imported.
          </p>
          {result.failed > 0 && <p className="text-body text-danger">{result.failed} {result.failed === 1 ? "line was" : "lines were"} left out because {result.failed === 1 ? "it" : "they"} could not be read.</p>}
          <p className="text-body text-text-muted">The new lines are waiting in the review list. Nothing has reached your books yet.</p>
        </div>
      )}

      {step === 5 ? (
        <StickyActionBar start={<Button asChild variant="ghost"><Link to="/banking">Back to Bank accounts</Link></Button>}>
          <Button asChild><Link to={`/banking/${code}/review`}>Review them</Link></Button>
        </StickyActionBar>
      ) : (
        <StickyActionBar start={<Button type="button" variant="ghost" onClick={() => void navigate("/banking")}>Cancel</Button>}>
          {step === 2 && <Button type="button" variant="outline" disabled={busy} onClick={() => goBack(1)}>Back</Button>}
          {step === 3 && <Button type="button" variant="outline" disabled={busy} onClick={() => goBack(2)}>Back</Button>}
          {step === 1 && <Button type="button" disabled={busy || inspection === null} onClick={() => { setProblem(undefined); setStep(2); }}>Next</Button>}
          {step === 2 && <Button type="button" disabled={busy || !mapReady} onClick={() => void toCheck()}>{preview.isPending ? "Checking…" : "Next"}</Button>}
          {step === 3 && (
            <Button type="button" disabled={busy || run === null || run.added === 0} onClick={() => void doImport()}>
              {commit.isPending ? "Importing…" : run !== null && run.added > 0 ? `Import ${run.added} ${run.added === 1 ? "line" : "lines"}` : "Import"}
            </Button>
          )}
        </StickyActionBar>
      )}
    </div>
  );
}

/** The files already brought into this account, newest first as the server gives them. */
function EarlierImports({ companyId, code }: { companyId: string | null; code: string }): ReactElement | null {
  const q = usePastImports(companyId, code);
  if (q.isPending || q.isError) return q.isError ? <p className="text-small text-text-muted">Earlier imports could not be loaded.</p> : null;
  return (
    <section aria-labelledby="earlier-imports" className="flex flex-col gap-ds-2">
      <h2 id="earlier-imports" className="text-h2">Earlier imports</h2>
      {q.data.length === 0 ? (
        <p className="text-body text-text-muted">Nothing has been imported into this account yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full border-collapse">
            <caption className="sr-only">Earlier imports for this account</caption>
            <thead>
              <tr>
                <th scope="col" className="h-9 border-b border-border bg-surface-sunken px-ds-2 text-left text-caption font-semibold text-text-muted">Date</th>
                <th scope="col" className="h-9 border-b border-border bg-surface-sunken px-ds-2 text-left text-caption font-semibold text-text-muted">File</th>
                <th scope="col" className="h-9 border-b border-border bg-surface-sunken px-ds-2 text-right text-caption font-semibold text-text-muted">Lines added</th>
              </tr>
            </thead>
            <tbody>
              {q.data.map((i) => (
                <tr key={i.id}>
                  <td className="h-9 border-b border-border px-ds-2 text-body">{formatDateShort(i.importedAt)}</td>
                  <td className="h-9 border-b border-border px-ds-2 text-body">{i.fileName}</td>
                  <td className="h-9 border-b border-border px-ds-2 text-right text-body [font-variant-numeric:tabular-nums_lining-nums]">{i.linesAdded}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

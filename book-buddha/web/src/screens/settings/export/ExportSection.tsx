import { useState, type ReactElement } from "react";
import { toast } from "sonner";
import { useCompany, useCurrentBusiness } from "../../../app/BusinessSwitcher.js";
import { Button } from "../../../components/ui/button.js";
import { DateInput } from "../../../components/ui/date-input.js";
import { Select } from "../../../components/ui/select.js";
import { ApiError } from "../../../lib/api.js";
import { WarningIcon } from "../../../ui/icons.js";
import {
  DATASETS,
  FORMAT_WORDS,
  buildExportQuery,
  checkPdf,
  datasetInfo,
  downloadExport,
  useNamed,
  useServerToday,
  type ExportFilter,
  type ExportFormat,
  type ExportGroup,
  type FilterValues,
  type PdfCheck,
} from "./api.js";

const GROUPS: ExportGroup[] = ["Lists", "Records", "Reports"];
const GROUP_WORDS: Record<ExportGroup, string> = { Lists: "Lists", Records: "Records", Reports: "Reports" };

function errorText(error: unknown): string {
  return error instanceof ApiError ? error.message : "Something went wrong. Try again.";
}

export function ExportSection(): ReactElement {
  const company = useCompany();
  const companyId = company?.id ?? null;
  const { businessId } = useCurrentBusiness();
  const today = useServerToday().data?.today ?? "";

  const [datasetId, setDatasetId] = useState<string>(DATASETS[0]?.id ?? "customers");
  const [format, setFormat] = useState<ExportFormat>("csv");
  const [filters, setFilters] = useState<FilterValues>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<PdfCheck | null>(null);

  const dataset = datasetInfo(datasetId);
  const takes = (f: ExportFilter): boolean => dataset.filters.includes(f);
  const customers = useNamed("customers", companyId, takes("customerId"));
  const items = useNamed("items", companyId, takes("itemId"));
  const projects = useNamed("projects", companyId, takes("projectId"));
  const missing = (dataset.required ?? []).filter((f) => (filters[f] ?? "") === "");
  const query = buildExportQuery(dataset, { companyId, businessId }, filters);

  function pickDataset(id: string): void {
    setDatasetId(id);
    setFilters({});
    setWarning(null);
    setError(null);
    if (format === "pdf" && !datasetInfo(id).report) setFormat("csv");
  }
  function setFilter(key: ExportFilter, value: string): void {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setWarning(null);
  }

  async function download(as: ExportFormat): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      const name = await downloadExport(dataset.id, as, query);
      toast.success(`Downloaded ${name}`);
      setWarning(null);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function onDownload(): Promise<void> {
    if (format !== "pdf") {
      await download(format);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const found = await checkPdf(dataset.id, query);
      if (!found.ok) {
        setWarning(found);
        return;
      }
    } catch (e) {
      setError(errorText(e));
      return;
    } finally {
      setBusy(false);
    }
    await download("pdf");
  }

  const formatChoices: ExportFormat[] = dataset.report ? ["csv", "xlsx", "pdf"] : ["csv", "xlsx"];

  return (
    <div className="flex min-w-0 flex-col gap-ds-6">
      <h1 className="m-0 text-h1">Export</h1>
      <p className="m-0 max-w-prose text-body text-text-muted">
        Download your data as a file you can open in Excel or keep for your records. Nothing in your books changes.
      </p>

      <section aria-label="What to export" className="flex flex-col gap-ds-2">
        <h2 className="m-0 text-h2">What do you want to export?</h2>
        <div className="flex max-w-xl flex-col gap-ds-1">
          <label htmlFor="export-dataset" className="text-small text-text-muted">What</label>
          <Select id="export-dataset" value={datasetId} onChange={(e) => pickDataset(e.target.value)}>
            {GROUPS.map((g) => (
              <optgroup key={g} label={GROUP_WORDS[g]}>
                {DATASETS.filter((d) => d.group === g).map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </Select>
          <p className="m-0 text-small text-text-muted">{dataset.hint}</p>
        </div>
      </section>

      {dataset.filters.length > 0 && (
        <section aria-label="Narrow it down" className="flex flex-col gap-ds-3">
          <h2 className="m-0 text-h2">Narrow it down</h2>
          <div className="flex flex-wrap items-end gap-ds-4">
            {takes("customerId") && (
              <div className="flex min-w-48 flex-col gap-ds-1">
                <label htmlFor="export-customer" className="text-small text-text-muted">
                  Customer
                  {(dataset.required ?? []).includes("customerId") && <span className="text-danger"> (required)</span>}
                </label>
                <Select id="export-customer" value={filters.customerId ?? ""} onChange={(e) => setFilter("customerId", e.target.value)}>
                  <option value="">{(dataset.required ?? []).includes("customerId") ? "Choose a customer…" : "All customers"}</option>
                  {customers.data?.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </div>
            )}
            {takes("projectId") && (
              <div className="flex min-w-48 flex-col gap-ds-1">
                <label htmlFor="export-project" className="text-small text-text-muted">Project</label>
                <Select id="export-project" value={filters.projectId ?? ""} onChange={(e) => setFilter("projectId", e.target.value)}>
                  <option value="">All projects</option>
                  {projects.data?.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
              </div>
            )}
            {takes("itemId") && (
              <div className="flex min-w-48 flex-col gap-ds-1">
                <label htmlFor="export-item" className="text-small text-text-muted">Item</label>
                <Select id="export-item" value={filters.itemId ?? ""} onChange={(e) => setFilter("itemId", e.target.value)}>
                  <option value="">All items</option>
                  {items.data?.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name}
                    </option>
                  ))}
                </Select>
              </div>
            )}
            {takes("fromDate") && <DateInput id="export-from" label="From" value={filters.fromDate ?? ""} onChange={(v) => setFilter("fromDate", v)} today={today} />}
            {takes("toDate") && <DateInput id="export-to" label="To" value={filters.toDate ?? ""} onChange={(v) => setFilter("toDate", v)} today={today} />}
            {takes("asAtDate") && <DateInput id="export-as-at" label="As at" value={filters.asAtDate ?? ""} onChange={(v) => setFilter("asAtDate", v)} today={today} hint="Leave empty for today." />}
            {takes("basis") && (
              <div className="flex min-w-48 flex-col gap-ds-1">
                <label htmlFor="export-basis" className="text-small text-text-muted">Count income and costs</label>
                <Select id="export-basis" value={filters.basis ?? ""} onChange={(e) => setFilter("basis", e.target.value)}>
                  <option value="">Your usual way</option>
                  <option value="ACCRUAL">When invoiced or billed</option>
                  <option value="CASH">When money moves</option>
                </Select>
              </div>
            )}
          </div>
        </section>
      )}

      <section aria-label="File type" className="flex flex-col gap-ds-2">
        <h2 className="m-0 text-h2">File type</h2>
        <div role="radiogroup" aria-label="File type" className="flex flex-wrap gap-ds-4">
          {formatChoices.map((f) => (
            <label key={f} className="flex cursor-pointer items-center gap-ds-2 text-body">
              <input
                type="radio"
                name="export-format"
                checked={format === f}
                onChange={() => {
                  setFormat(f);
                  setWarning(null);
                }}
              />
              {FORMAT_WORDS[f]}
            </label>
          ))}
        </div>
        <details className="text-body">
          <summary className="cursor-pointer text-small text-text-muted">More</summary>
          <label className="mt-ds-2 flex cursor-pointer items-center gap-ds-2">
            <input
              type="radio"
              name="export-format"
              checked={format === "json"}
              onChange={() => {
                setFormat("json");
                setWarning(null);
              }}
            />
            JSON (for other software)
          </label>
        </details>
        {!dataset.report && <p className="m-0 text-small text-text-muted">PDF is only for reports.</p>}
      </section>

      {error !== null && (
        <p role="alert" className="m-0 flex items-start gap-ds-2 text-body text-danger">
          <WarningIcon aria-hidden="true" className="mt-ds-1 size-4 shrink-0" />
          <span>{error}</span>
        </p>
      )}

      {warning !== null && (
        <section aria-label="PDF warning" role="alert" className="flex max-w-xl flex-col gap-ds-3 rounded-md border border-border bg-warning-tint p-ds-4">
          <p className="m-0 flex items-start gap-ds-2 font-medium">
            <WarningIcon aria-hidden="true" className="mt-ds-1 size-4 shrink-0 text-warning" />
            <span>Some characters may print as “?” in a PDF</span>
          </p>
          <p className="m-0 text-body">
            The PDF's font can't show every character, such as some scripts. {warning.count === 1 ? "1 piece of text is" : `${warning.count} pieces of text are`} affected. Excel and CSV files keep every character.
          </p>
          {warning.samples.length > 0 && (
            <ul className="m-0 flex list-none flex-col gap-ds-1 p-0 text-small">
              {warning.samples.slice(0, 5).map((s, i) => (
                <li key={`${s.column}-${s.row}-${i}`}>
                  {s.column}
                  {s.row > 0 ? `, row ${s.row}` : ""}: “{s.text}”
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap gap-ds-3">
            <Button type="button" disabled={busy} onClick={() => { setFormat("xlsx"); void download("xlsx"); }}>
              Download Excel instead
            </Button>
            <Button type="button" variant="outline" disabled={busy} onClick={() => { setFormat("csv"); void download("csv"); }}>
              Download CSV instead
            </Button>
            <Button type="button" variant="outline" disabled={busy} onClick={() => void download("pdf")}>
              Download the PDF anyway
            </Button>
          </div>
        </section>
      )}

      <div className="flex flex-wrap items-center gap-ds-3">
        <Button type="button" disabled={busy || missing.length > 0} onClick={() => void onDownload()}>
          {busy ? "Preparing…" : "Download"}
        </Button>
        {missing.length > 0 && <span className="text-small text-text-muted">Choose a customer first.</span>}
      </div>
      {busy && (
        <p role="status" className="m-0 text-small text-text-muted">
          Preparing your file…
        </p>
      )}
    </div>
  );
}

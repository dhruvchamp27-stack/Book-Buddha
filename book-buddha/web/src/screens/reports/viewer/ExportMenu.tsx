import { Download } from "lucide-react";
import { useState, type ReactElement } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../../../components/ui/dropdown-menu.js";
import { Tip } from "../../../components/ui/tooltip.js";
import { ApiError } from "../../../lib/api.js";
import { checkPdf, downloadExport, type ExportFormat, type PdfCheck } from "../../settings/export/api.js";
import type { ReportDef } from "../catalogue.js";
import { columnsDataset, columnsExportQuery, buildColumnsParts, isColumnsView } from "./columnsQuery.js";
import type { ReportFormat } from "./customize/format.js";
import { pdfDisplay } from "./pdfDisplay.js";
import { ToolbarButton } from "./ToolbarButton.js";
import type { ReportParams } from "./types.js";

const NO_DATE_DATASETS: ReadonlySet<string> = new Set(["inventory-valuation", "low-stock"]);

/**
 * The query the server gets for this report's export: only the filters the report takes.
 * (The server refuses filters a dataset does not accept, so a Balance Sheet never gets a project.)
 */
export function buildReportExportQuery(def: ReportDef, params: ReportParams, companyId: string | null): Record<string, string | undefined> {
  const q: Record<string, string | undefined> = {};
  if (companyId !== null) q["companyId"] = companyId;
  // The columns view exports the matching *-columns dataset with the same choices, so the file is the screen.
  if (isColumnsView(def, params.columns)) return { ...q, ...columnsExportQuery(buildColumnsParts(def, params)) };
  if (def.filters.business && params.businessId !== null) q["businessId"] = params.businessId;
  if (def.filters.project && params.projectId !== null) q["projectId"] = params.projectId;
  // Who/what the report is about. The catalogue flags match the server's export rules (a test checks every report).
  if (def.filters.customer && params.customerId !== null) q["customerId"] = params.customerId;
  if (def.filters.supplier && params.supplierId !== null) q["supplierId"] = params.supplierId;
  if (def.filters.item && params.itemId !== null) q["itemId"] = params.itemId;
  if (def.filters.status === true && params.status !== undefined) q["status"] = params.status;
  if (def.control === "asAt") {
    // Current stock and low stock are "as of now": their datasets take no date at all.
    if (params.asAtDate !== "" && !NO_DATE_DATASETS.has(def.exportDataset ?? "")) q["asAtDate"] = params.asAtDate;
  } else if (def.control === "period") {
    // A statement ("party+period") is not dated on the server: it takes no dates, so none are sent.
    if (params.fromDate !== "") q["fromDate"] = params.fromDate;
    if (params.toDate !== "") q["toDate"] = params.toDate;
  }
  if (def.basisToggle) q["basis"] = params.basis;
  return q;
}

const FORMATS: ReadonlyArray<{ format: ExportFormat; label: string }> = [
  { format: "xlsx", label: "Excel" },
  { format: "csv", label: "CSV" },
  { format: "pdf", label: "PDF" },
];

export function ExportMenu({ def, params, companyId, format: display }: { def: ReportDef; params: ReportParams; companyId: string | null; format?: ReportFormat }): ReactElement {
  const [busy, setBusy] = useState(false);
  const [warning, setWarning] = useState<PdfCheck | null>(null);
  const dataset = isColumnsView(def, params.columns) ? columnsDataset(def) : def.exportDataset;
  const query = buildReportExportQuery(def, params, companyId);
  // The PDF follows Customize (display, header, footer, section titles): all of it, defaults included. Excel and CSV take none of it.
  const pdfQuery = display === undefined ? query : { ...query, display: JSON.stringify(pdfDisplay(display)) };

  async function download(format: ExportFormat): Promise<void> {
    if (dataset === null) return;
    setBusy(true);
    try {
      const name = await downloadExport(dataset, format, format === "pdf" ? pdfQuery : query);
      toast.success(`Downloaded ${name}`);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "The file could not be made. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function pick(format: ExportFormat): Promise<void> {
    if (dataset === null) return;
    if (format !== "pdf") return download(format);
    setBusy(true);
    try {
      const check = await checkPdf(dataset, pdfQuery);
      if (!check.ok) {
        setWarning(check);
        return;
      }
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : "The PDF could not be checked. Try again.");
      return;
    } finally {
      setBusy(false);
    }
    return download("pdf");
  }

  function reasonOff(format: ExportFormat): string | null {
    if (dataset === null || def.status === "server-pending") return "Export for this report is coming soon.";
    if (format === "pdf" && !def.pdf) return "This report has no PDF yet. Use Excel or CSV.";
    return null;
  }

  return (
    <>
      <DropdownMenu>
        <Tip label="Export" side="bottom">
          <DropdownMenuTrigger asChild>
            <ToolbarButton aria-label="Export" disabled={busy}>
              <Download aria-hidden="true" />
            </ToolbarButton>
          </DropdownMenuTrigger>
        </Tip>
        <DropdownMenuContent align="end">
          {FORMATS.map(({ format, label }) => {
            const off = reasonOff(format);
            if (off !== null) {
              return (
                <Tip key={format} label={off} side="left">
                  <div>
                    <DropdownMenuItem disabled>{label}</DropdownMenuItem>
                  </div>
                </Tip>
              );
            }
            return (
              <DropdownMenuItem key={format} onSelect={() => void pick(format)}>
                {label}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={warning !== null} onOpenChange={(open) => !open && setWarning(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Some text will print as “?”</DialogTitle>
            <DialogDescription>
              The PDF's font can't show every character, such as some scripts. {warning?.count === 1 ? "1 piece of text is" : `${warning?.count ?? 0} pieces of text are`} affected. Excel and CSV files keep every character.
            </DialogDescription>
          </DialogHeader>
          {warning !== null && warning.samples.length > 0 && (
            <ul className="m-0 flex list-none flex-col gap-ds-1 p-0 text-small">
              {warning.samples.slice(0, 5).map((s, i) => (
                <li key={`${s.column}-${s.row}-${i}`}>
                  {s.column}
                  {s.row > 0 ? `, row ${s.row}` : ""}: “{s.text}” (characters: {s.characters.join(" ")})
                </li>
              ))}
            </ul>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setWarning(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => {
                setWarning(null);
                void download("pdf");
              }}
            >
              Continue
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

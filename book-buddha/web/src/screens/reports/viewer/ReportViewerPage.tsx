import { useIsFetching, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ChevronsDownUp, ChevronsUpDown, Mail, MessageSquare, Printer, RefreshCw, SlidersHorizontal, ListFilter } from "lucide-react";
import { useMemo, useState, type ReactElement } from "react";
import { Link, useParams } from "react-router";
import { Button } from "@/components/ui/button";
import { Tip } from "../../../components/ui/tooltip.js";
import { useBusinesses, useCompany, useCurrentBusiness } from "../../../app/BusinessSwitcher.js";
import { useCustomers } from "../../customers/api.js";
import { useItems } from "../../items/api.js";
import { useSuppliers } from "../../suppliers/api.js";
import { useChartAccounts } from "../../settings/api.js";
import { useNamed, useServerToday } from "../../settings/export/api.js";
import { findReport } from "../catalogue.js";
import { CustomizePanel } from "./customize/CustomizePanel.js";
import { figuresRounded, isDefaultFormat, loadFormat, saveFormat, type ReportFormat } from "./customize/format.js";
import { ReportFormatProvider } from "./customize/ReportFormatContext.js";
import { ControlBar, type ControlState } from "./ControlBar.js";
import { ExportMenu } from "./ExportMenu.js";
import { longDate, periodLine, presetPeriod } from "./periods.js";
import { getReportRenderer } from "./registry.js";
import "./renderers/index.js";
import { ReportError, ReportSkeleton } from "./ReportTable.js";
import { ToolbarButton } from "./ToolbarButton.js";
import type { ExpandSignal, ReportParams } from "./types.js";

/** Print: only the sheet, on A4, with the app around it hidden. */
const PRINT_CSS = `
@media print {
  @page { size: A4; margin: 12mm; }
  body * { visibility: hidden !important; }
  .report-sheet, .report-sheet * { visibility: visible !important; }
  .report-sheet { position: absolute; left: 0; top: 0; width: 100%; max-width: none !important; border: 0 !important; box-shadow: none !important; padding: 0 !important; }
  .report-no-print { display: none !important; }
}
/* Customize (9.8a): gridlines and banded rows. They apply on screen and in print, because print shows the same sheet. */
.report-sheet { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
.report-sheet[data-grid="none"] tbody tr { border-bottom-style: none; }
.report-sheet[data-grid="light"] tbody tr { border-bottom: 1px solid var(--border); }
.report-sheet[data-grid="full"] table { border: 1px solid var(--border-strong); }
.report-sheet[data-grid="full"] th, .report-sheet[data-grid="full"] td { border: 1px solid var(--border-strong); padding-left: 0.5rem; padding-right: 0.5rem; }
.report-sheet[data-band="on"] tbody tr:nth-child(even) { background: color-mix(in srgb, var(--surface-sunken) 55%, transparent); }`;

function preparedTime(): string {
  return new Date().toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });
}

export function ReportViewerPage(): ReactElement {
  const { key } = useParams<{ key: string }>();
  const def = findReport(key);
  const todayQuery = useServerToday();
  if (def === undefined) {
    return (
      <div className="flex flex-col gap-ds-4">
        <BackLink />
        <p className="m-0 text-body">We couldn't find that report.</p>
      </div>
    );
  }
  if (todayQuery.isPending) {
    return (
      <div className="flex flex-col gap-ds-4">
        <BackLink />
        <ReportSkeleton />
      </div>
    );
  }
  if (todayQuery.isError) {
    return (
      <div className="flex flex-col gap-ds-4">
        <BackLink />
        <ReportError message="Today's date could not be loaded." onRetry={() => void todayQuery.refetch()} />
      </div>
    );
  }
  // key: switching report starts the controls (and Customize) afresh, so a customer picked on one report never leaks into the next.
  return <Viewer key={def.key} reportKey={def.key} today={todayQuery.data.today} />;
}

function BackLink(): ReactElement {
  return (
    <Link to="/reports" className="report-no-print inline-flex items-center gap-ds-1 self-start text-body text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
      <ArrowLeft size={16} aria-hidden="true" /> Back to reports
    </Link>
  );
}

function Viewer({ reportKey, today }: { reportKey: string; today: string }): ReactElement {
  const def = findReport(reportKey);
  const { companyId, businessId: globalBusinessId } = useCurrentBusiness();
  const company = useCompany();
  const businesses = useBusinesses(companyId) ?? [];
  const projectsQuery = useNamed("projects", companyId, def?.filters.project === true);
  const accountsQuery = useChartAccounts(companyId);
  // Lists load only for the pickers this report shows (a null company keeps the query switched off).
  const customersQuery = useCustomers(def?.filters.customer === true ? companyId : null);
  const suppliersQuery = useSuppliers(def?.filters.supplier === true ? companyId : null);
  const itemsQuery = useItems(def?.filters.item === true ? companyId : null);
  const byName = (rows: ReadonlyArray<{ id: string; name: string }> | undefined): Array<{ id: string; name: string }> =>
    [...(rows ?? [])].sort((a, b) => a.name.localeCompare(b.name)).map((r) => ({ id: r.id, name: r.name }));

  const [controlsOpen, setControlsOpen] = useState(true);
  const [state, setState] = useState<ControlState>({
    preset: "this-month",
    customFrom: "",
    customTo: "",
    asAt: today,
    businessId: globalBusinessId,
    projectId: null,
    customerId: null,
    supplierId: null,
    itemId: null,
    basis: "ACCRUAL",
  });
  const [format, setFormat] = useState<ReportFormat>(() => loadFormat(reportKey));
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [expandSignal, setExpandSignal] = useState<ExpandSignal>({ mode: "expand", n: 0 });
  const [prepared] = useState(preparedTime);
  // Every report renderer keys its query under "reports", so one invalidate refetches whatever is on screen.
  const queryClient = useQueryClient();
  const refreshing = useIsFetching({ queryKey: ["reports"] }) > 0;
  const refresh = (): void => void queryClient.invalidateQueries({ queryKey: ["reports"] });

  const accountNames = useMemo(
    () => (accountsQuery.data === undefined ? undefined : new Map(accountsQuery.data.map((a) => [a.code, a.name] as const))),
    [accountsQuery.data],
  );

  // Accounts the person switched off. A row for one of them that is 0 is hidden by "Active".
  const inactiveCodes = useMemo(() => new Set((accountsQuery.data ?? []).filter((a) => !a.active).map((a) => a.code)), [accountsQuery.data]);

  if (def === undefined) return <p>We couldn't find that report.</p>;

  const preset = presetPeriod(state.preset, today);
  const from = preset?.from ?? state.customFrom;
  const to = preset?.to ?? state.customTo;
  const params: ReportParams = {
    fromDate: def.control === "asAt" ? "" : from,
    toDate: def.control === "asAt" ? "" : to,
    asAtDate: def.control === "asAt" ? state.asAt : "",
    businessId: def.filters.business ? state.businessId : null,
    projectId: def.filters.project ? state.projectId : null,
    customerId: def.filters.customer ? state.customerId : null,
    supplierId: def.filters.supplier ? state.supplierId : null,
    itemId: def.filters.item ? state.itemId : null,
    basis: def.basisToggle ? state.basis : "ACCRUAL",
    nonZeroOnly: format.showRows === "non-zero",
  };

  const Renderer = getReportRenderer(def.key);
  const businessName = state.businessId !== null ? (businesses.find((b) => b.id === state.businessId)?.name ?? "") : (company?.name ?? "");
  const period = periodLine(def.control === "asAt" ? null : { from, to }, def.control === "asAt" ? state.asAt : null);
  const basisWord = params.basis === "CASH" ? "Cash" : "Accrual";

  const alignItems = { left: "items-start text-left", center: "items-center text-center", right: "items-end text-right" } as const;
  const headerParts = [
    format.headerCompany && <p key="company" className="m-0 text-body-strong">{businessName}</p>,
    format.headerTitle && <h2 key="title" className="m-0 text-h2">{def.title}</h2>,
  ];
  if (format.headerOrder === "title-first") headerParts.reverse();
  const showHeader = format.headerCompany || format.headerTitle || (format.headerPeriod && period !== "");
  const preparedText = [format.footerDate ? longDate(today) : "", format.footerTime ? prepared : ""].filter((x) => x !== "").join(", ");
  const footerParts = [
    format.footerBasis ? `${basisWord} basis` : "",
    preparedText !== "" ? `prepared ${preparedText}` : "",
    format.divideBy1000 ? "Figures in thousands" : "",
    figuresRounded(format) ? "Figures rounded" : "",
  ].filter((x) => x !== "");
  const customized = !isDefaultFormat(format);

  return (
    <ReportFormatProvider format={format} inactiveCodes={inactiveCodes}>
    <div className="flex flex-col gap-ds-4">
      <style>{PRINT_CSS}</style>
      <div className="report-no-print flex flex-col gap-ds-4">
        <BackLink />
        <div className="flex items-center justify-between gap-ds-4">
          <h1 className="m-0 text-h1">{def.title}</h1>
          <div className="flex items-center gap-ds-2">
            <Button type="button" variant="outline" size="sm" aria-haspopup="dialog" onClick={() => setCustomizeOpen(true)} className="relative">
              <SlidersHorizontal aria-hidden="true" /> Customize
              {customized && <span data-testid="customize-dot" aria-hidden="true" className="absolute -top-1 -right-1 size-2 rounded-full bg-primary" />}
            </Button>
            <Button type="button" variant="outline" size="sm" aria-expanded={controlsOpen} onClick={() => setControlsOpen((o) => !o)}>
              <ListFilter aria-hidden="true" /> {controlsOpen ? "Hide controls" : "Show controls"}
            </Button>
          </div>
        </div>
        {controlsOpen && (
          <ControlBar
            def={def}
            state={state}
            onChange={(patch) => setState((s) => ({ ...s, ...patch }))}
            today={today}
            businesses={businesses}
            projects={projectsQuery.data ?? []}
            customers={byName(customersQuery.data)}
            suppliers={byName(suppliersQuery.data)}
            items={byName(itemsQuery.data)}
          />
        )}
        <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-ds-2 border-b border-border bg-bg py-ds-2">
          <div className="flex items-center gap-ds-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setExpandSignal((s) => ({ mode: "expand", n: s.n + 1 }))}>
              <ChevronsUpDown aria-hidden="true" /> Expand all
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setExpandSignal((s) => ({ mode: "collapse", n: s.n + 1 }))}>
              <ChevronsDownUp aria-hidden="true" /> Collapse all
            </Button>
          </div>
          <div className="flex items-center gap-ds-1">
            <Tip label="Refresh" side="bottom">
              <ToolbarButton aria-label="Refresh" onClick={refresh}>
                <RefreshCw aria-hidden="true" className={refreshing ? "motion-safe:animate-spin" : undefined} />
              </ToolbarButton>
            </Tip>
            <Tip label="Coming soon" side="bottom">
              <ToolbarButton aria-label="Send by email" aria-disabled="true">
                <Mail aria-hidden="true" />
              </ToolbarButton>
            </Tip>
            <Tip label="Coming soon" side="bottom">
              <ToolbarButton aria-label="Send as message" aria-disabled="true">
                <MessageSquare aria-hidden="true" />
              </ToolbarButton>
            </Tip>
            <Tip label="Print" side="bottom">
              <ToolbarButton aria-label="Print" onClick={() => window.print()}>
                <Printer aria-hidden="true" />
              </ToolbarButton>
            </Tip>
            <ExportMenu def={def} params={params} companyId={companyId} />
          </div>
        </div>
      </div>

      <article
        aria-label={def.title}
        data-grid={format.gridlines}
        data-band={format.bandedRows ? "on" : "off"}
        className="report-sheet mx-auto w-full max-w-[860px] rounded-lg border border-border bg-surface p-ds-8"
      >
        {showHeader && (
          <header className={`mb-ds-6 flex flex-col gap-ds-1 ${alignItems[format.headerAlign]}`}>
            {headerParts}
            {format.headerPeriod && period !== "" && <p className="m-0 text-small text-text-muted">{period}</p>}
          </header>
        )}
        {Renderer === undefined ? (
          <p className="m-0 py-ds-8 text-center text-body text-text-muted">This report comes next.</p>
        ) : (
          <Renderer def={def} params={params} expandSignal={expandSignal} accountNames={accountNames} />
        )}
        {footerParts.length > 0 && <footer className={`mt-ds-6 text-caption text-text-muted ${alignItems[format.footerAlign].split(" ")[1]}`}>{footerParts.join(" · ")}</footer>}
      </article>
      <CustomizePanel
        open={customizeOpen}
        onOpenChange={setCustomizeOpen}
        format={format}
        onApply={(next) => {
          setFormat(next);
          saveFormat(reportKey, next);
          setCustomizeOpen(false);
        }}
      />
    </div>
    </ReportFormatProvider>
  );
}

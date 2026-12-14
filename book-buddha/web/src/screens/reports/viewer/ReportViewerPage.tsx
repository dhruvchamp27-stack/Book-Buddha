import { useIsFetching, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ChevronsDownUp, ChevronsUpDown, Mail, MessageSquare, Printer, RefreshCw, SlidersHorizontal, ListFilter } from "lucide-react";
import { useEffect, useMemo, useState, type ReactElement } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { Button } from "@/components/ui/button";
import { Tip } from "../../../components/ui/tooltip.js";
import { useBusinesses, useCompany, useCurrentBusiness } from "../../../app/BusinessSwitcher.js";
import { useCustomers } from "../../customers/api.js";
import { useItems } from "../../items/api.js";
import { useSuppliers } from "../../suppliers/api.js";
import { useChartAccounts } from "../../settings/api.js";
import { useNamed, useServerToday } from "../../settings/export/api.js";
import { baseKeyOf, findReport } from "../catalogue.js";
import { CustomizePanel } from "./customize/CustomizePanel.js";
import { figuresRounded, isDefaultFormat, loadFormat, saveFormat, type ReportFormat } from "./customize/format.js";
import { ReportFormatProvider } from "./customize/ReportFormatContext.js";
import { choicesToSearch, searchToChoices, type ReportChoices } from "./choices.js";
import { isColumnsView } from "./columnsQuery.js";
import { ControlBar, hasControls, type ControlState } from "./ControlBar.js";
import { ExportMenu } from "./ExportMenu.js";
import { SaveControls } from "./SaveControls.js";
import { useSavedReports } from "./savedReports.js";
import { longDate, periodLine, presetPeriod } from "./periods.js";
import { getColumnsRenderer, getReportRenderer } from "./registry.js";
import "./renderers/index.js";
import { ReportError, ReportSkeleton } from "./ReportTable.js";
import { ToolbarButton } from "./ToolbarButton.js";
import { initialControlState, matchesPreset, stateToChoices } from "./viewerState.js";
import type { ExpandSignal, ReportParams } from "./types.js";

/** Print: only the sheet, on A4, with the app around it hidden. */
const PRINT_CSS = `
@media print {
  @page { size: A4; margin: 12mm; }
  body * { visibility: hidden !important; }
  .report-sheet, .report-sheet * { visibility: visible !important; }
  .report-scroll { overflow: visible !important; }
  .report-sheet { position: absolute; left: 0; top: 0; width: 100%; max-width: none !important; border: 0 !important; box-shadow: none !important; padding: 0 !important; }
  .report-no-print { display: none !important; }
  /* A many-column statement (by month, compare, %) prints on landscape A4 in a smaller size, so no column is cut off. */
  .report-sheet[data-wide="on"] { page: report-wide; }
  .report-sheet[data-wide="on"] table { font-size: 8pt; }
  .report-sheet[data-wide="on"] th, .report-sheet[data-wide="on"] td { padding-left: 2px !important; padding-right: 4px !important; }
  @page report-wide { size: A4 landscape; margin: 10mm; }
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
  const baseKey = def === undefined ? reportKey : baseKeyOf(def);
  // The page address can carry the choices (a hub preset opens that way): they are read once, then kept in step below.
  const [searchParams, setSearchParams] = useSearchParams();
  const [urlChoices] = useState<ReportChoices>(() => ({ ...(def?.choices ?? {}), ...searchToChoices(searchParams) }));
  const [state, setState] = useState<ControlState>(() => (def === undefined ? ({} as ControlState) : initialControlState(def, urlChoices, today, globalBusinessId)));
  const [format, setFormat] = useState<ReportFormat>(() => ({ ...loadFormat(baseKey), ...(urlChoices.format ?? {}) }));
  // A saved report (9.8c): the page address carries its id; the name shows as the title, Save writes over it.
  const [savedId, setSavedId] = useState<string | null>(urlChoices.saved ?? null);
  const [justSaved, setJustSaved] = useState<{ id: string; name: string } | null>(null);
  const savedQuery = useSavedReports(savedId !== null ? companyId : null);
  const savedRow = savedId === null ? undefined : savedQuery.data?.find((r) => r.id === savedId);
  const saved = savedRow !== undefined ? { id: savedRow.id, name: savedRow.name } : justSaved !== null && justSaved.id === savedId ? justSaved : null;
  const savedMissing = savedId !== null && saved === null && savedQuery.isSuccess;
  const search = def?.columnsOptions === undefined || def === undefined ? "" : choicesToSearch({ ...stateToChoices(def, state, today), ...(savedId !== null ? { saved: savedId } : {}) }).toString();
  useEffect(() => {
    if (search === "" && searchParams.toString() === "") return;
    if (def?.columnsOptions === undefined) return;
    if (choicesToSearch(searchToChoices(searchParams)).toString() !== search) setSearchParams(new URLSearchParams(search), { replace: true });
    // Only a change of the controls rewrites the address.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);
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
    fromDate: def.control === "asAt" || def.control === "now" ? "" : from,
    toDate: def.control === "asAt" || def.control === "now" ? "" : to,
    asAtDate: def.control === "asAt" ? state.asAt : "",
    businessId: def.filters.business ? state.businessId : null,
    projectId: def.filters.project ? state.projectId : null,
    customerId: def.filters.customer ? state.customerId : null,
    supplierId: def.filters.supplier ? state.supplierId : null,
    itemId: def.filters.item ? state.itemId : null,
    basis: def.basisToggle ? state.basis : "ACCRUAL",
    ...(def.filters.status === true ? { status: state.status } : {}),
    nonZeroOnly: format.showRows === "non-zero",
    ...(def.columnsOptions === undefined
      ? {}
      : { columns: { columnsBy: state.columnsBy, compare: state.compare, percent: state.percent, account: state.account, accountType: state.accountType } }),
  };
  const columnsView = isColumnsView(def, params.columns);
  // More than one figure column: any columns/compare/% choice (a filter alone keeps the single Total column).
  const wide = columnsView && (state.columnsBy !== "total" || state.compare !== "none" || state.percent !== "none");
  const baseDef = findReport(baseKey) ?? def;
  // A preset's own title is shown while its choices still hold; change them and the page is the plain statement's name again.
  const title = saved !== null ? saved.name : def.presetOf !== undefined && !matchesPreset(def.choices, state) ? baseDef.title : def.title;

  const Renderer = columnsView ? (getColumnsRenderer(baseKey) ?? getReportRenderer(baseKey)) : getReportRenderer(baseKey);
  const businessName = state.businessId !== null ? (businesses.find((b) => b.id === state.businessId)?.name ?? "") : (company?.name ?? "");
  // A report with no date control (current stock) says so: it always shows the books as of today.
  const period = def.control === "now" ? `As of now, ${longDate(today)}` : periodLine(def.control === "asAt" ? null : { from, to }, def.control === "asAt" ? state.asAt : null);
  const basisWord = params.basis === "CASH" ? "Cash" : "Accrual";

  const alignItems = { left: "items-start text-left", center: "items-center text-center", right: "items-end text-right" } as const;
  const headerParts = [
    format.headerCompany && <p key="company" className="m-0 text-body-strong">{businessName}</p>,
    format.headerTitle && <h2 key="title" className="m-0 text-h2">{title}</h2>,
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
    <div className="flex min-w-0 max-w-full flex-col gap-ds-4">
      <style>{PRINT_CSS}</style>
      <div className="report-no-print flex flex-col gap-ds-4">
        <BackLink />
        <div className="flex items-center justify-between gap-ds-4">
          <h1 className="m-0 text-h1">{title}</h1>
          <div className="flex items-center gap-ds-2">
            <Button type="button" variant="outline" size="sm" aria-haspopup="dialog" onClick={() => setCustomizeOpen(true)} className="relative">
              <SlidersHorizontal aria-hidden="true" /> Customize
              {customized && <span data-testid="customize-dot" aria-hidden="true" className="absolute -top-1 -right-1 size-2 rounded-full bg-primary" />}
            </Button>
            {hasControls(def) && (
              <Button type="button" variant="outline" size="sm" aria-expanded={controlsOpen} onClick={() => setControlsOpen((o) => !o)}>
                <ListFilter aria-hidden="true" /> {controlsOpen ? "Hide controls" : "Show controls"}
              </Button>
            )}
          </div>
        </div>
        {savedMissing && <p role="status" className="m-0 text-small text-text-muted">That saved report was not found. Use Save customization to keep this report again.</p>}
        {controlsOpen && hasControls(def) && (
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
            <SaveControls
              companyId={companyId}
              baseKey={baseKey}
              defaultName={title}
              getChoices={() => ({ ...stateToChoices(def, state, today), format: { ...format } })}
              saved={saved}
              onSaved={(next) => {
                setJustSaved(next);
                setSavedId(next.id);
              }}
            />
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
            <ExportMenu def={def} params={params} companyId={companyId} format={format} />
          </div>
        </div>
      </div>

      <article
        aria-label={title}
        data-grid={format.gridlines}
        data-wide={wide ? "on" : "off"}
        data-band={format.bandedRows ? "on" : "off"}
        className={`report-sheet mx-auto w-full min-w-0 rounded-lg border border-border bg-surface p-ds-8 ${wide ? "max-w-full" : "max-w-[860px]"}`}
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
        {...(def.columnsOptions === undefined
          ? {}
          : {
              server: {
                statement: def.columnsOptions,
                percent: state.percent,
                account: state.account,
                accountType: state.accountType,
                compare: state.compare !== "none",
                accounts: (accountsQuery.data ?? []).filter((a) => a.type === "INCOME" || a.type === "EXPENSE").map((a) => ({ code: a.code, name: a.name })),
              },
            })}
        onApply={(next, server) => {
          setFormat(next);
          // A saved report keeps its look in its own saved choices (Save writes it); it must not change how the plain
          // report looks on this PC.
          if (savedId === null) saveFormat(baseKey, next);
          if (server !== undefined) setState((s) => ({ ...s, percent: def.columnsOptions === "pnl" ? server.percent : "none", account: server.account, accountType: server.accountType }));
          setCustomizeOpen(false);
        }}
      />
    </div>
    </ReportFormatProvider>
  );
}

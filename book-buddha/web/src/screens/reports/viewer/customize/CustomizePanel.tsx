import { ChevronDown, ChevronRight } from "lucide-react";
import { useId, useState, type ReactElement, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "../../../../components/ui/sheet.js";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../../../components/ui/tabs.js";
import { PNL_ACCOUNT_TYPES } from "../accountTypes.js";
import type { PercentMode } from "../choices.js";
import { clearSection, type Align, type ReportFormat, type SectionName } from "./format.js";
import { useReportFormat, type SectionInfo } from "./ReportFormatContext.js";

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

/** What the server does with the report (9.8b): % columns and filters. They are part of the report, not of how it looks. */
export interface ServerChoices {
  percent: PercentMode;
  account: string[];
  accountType: string[];
}

/** For the three statements: which kind, the choices now, whether Compare is on, and the accounts to pick from. */
export interface ServerPanel extends ServerChoices {
  statement: "pnl" | "asAt";
  compare: boolean;
  accounts: ReadonlyArray<{ code: string; name: string }>;
}

interface PanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** What is applied now; the panel works on a copy until "Apply changes". */
  format: ReportFormat;
  onApply: (next: ReportFormat, server?: ServerChoices) => void;
  /** Statements only. */
  server?: ServerPanel;
}

/** The "Customize" side panel. Esc, the backdrop and Cancel all close it without keeping anything. */
export function CustomizePanel({ open, onOpenChange, format, onApply, server }: PanelProps): ReactElement {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="sm:w-[min(420px,100vw)]">{open && <PanelBody format={format} onApply={onApply} onCancel={() => onOpenChange(false)} server={server} />}</SheetContent>
    </Sheet>
  );
}

function PanelBody({ format, onApply, onCancel, server }: { format: ReportFormat; onApply: PanelProps["onApply"]; onCancel: () => void; server: ServerPanel | undefined }): ReactElement {
  const [draft, setDraft] = useState<ReportFormat>(format);
  const [choices, setChoices] = useState<ServerChoices>({ percent: server?.percent ?? "none", account: server?.account ?? [], accountType: server?.accountType ?? [] });
  const { sections } = useReportFormat();
  const set = (patch: Partial<ReportFormat>): void => setDraft((d) => ({ ...d, ...patch }));
  const clear = (name: SectionName): void => setDraft((d) => clearSection(d, name));

  return (
    <>
      <SheetHeader>
        <div className="flex flex-col gap-ds-1">
          <SheetTitle>Customize</SheetTitle>
          <SheetDescription>Changes how this report looks. The figures stay the same.</SheetDescription>
        </div>
      </SheetHeader>
      <Tabs defaultValue="data" className="flex min-h-0 flex-1 flex-col gap-0">
        <TabsList className="shrink-0 gap-ds-6 px-ds-6">
          <TabsTrigger value="data">Data</TabsTrigger>
          <TabsTrigger value="visual">Visual</TabsTrigger>
        </TabsList>
        <SheetBody>
          <TabsContent value="data" className="flex flex-col gap-ds-4">
            {server !== undefined && (
              <PanelSection title="Rows and columns" onClear={() => setChoices((c) => ({ ...c, percent: "none" }))}>
                {server.statement === "pnl" ? (
                  <>
                    <Choice
                      legend="% columns"
                      value={choices.percent}
                      onChange={(percent) => setChoices((c) => ({ ...c, percent }))}
                      options={[
                        { value: "none", label: "No % columns" },
                        { value: "row", label: "% of row", disabled: server.compare },
                        { value: "column", label: "% of column" },
                        { value: "income", label: "% of income" },
                      ]}
                    />
                    <Hint>{server.compare ? "% of row needs a Total column to divide by, so it is off while Compare to is on." : "The percentages come from the server, next to each amount."}</Hint>
                  </>
                ) : (
                  <Hint>Use Display columns by and Compare to on the report to add columns.</Hint>
                )}
              </PanelSection>
            )}
            {server?.statement === "pnl" && (
              <PanelSection title="Filter" onClear={() => setChoices((c) => ({ ...c, account: [], accountType: [] }))}>
                <PickList
                  legend="Account type"
                  options={PNL_ACCOUNT_TYPES.map((t) => ({ value: t.value, label: t.label }))}
                  selected={choices.accountType}
                  onChange={(accountType) => setChoices((c) => ({ ...c, accountType }))}
                />
                <PickList
                  legend="Account"
                  options={server.accounts.map((a) => ({ value: a.code, label: `${a.code} ${a.name}` }))}
                  selected={choices.account}
                  onChange={(account) => setChoices((c) => ({ ...c, account }))}
                  scroll
                />
                <Hint>Leave everything unticked to show every account.</Hint>
              </PanelSection>
            )}
            <PanelSection title="Show rows" onClear={() => clear("showRows")}>
              <Choice
                legend="Show rows"
                value={draft.showRows}
                onChange={(showRows) => set({ showRows })}
                options={[
                  { value: "active", label: "Active" },
                  { value: "all", label: "All" },
                  { value: "non-zero", label: "Non-zero" },
                ]}
              />
              <Hint>Active hides accounts you switched off when they have nothing in them. Non-zero hides every row that is 0.</Hint>
            </PanelSection>
            <PanelSection title="Number format" onClear={() => clear("numberFormat")}>
              <Tick label="Divide by 1000" checked={draft.divideBy1000} onChange={(divideBy1000) => set({ divideBy1000 })} />
              <Tick label="Don't show ₹ sign" checked={!draft.showRupeeSign} onChange={(hide) => set({ showRupeeSign: !hide })} />
              <Choice
                legend="Negative numbers"
                value={draft.negativeStyle}
                onChange={(negativeStyle) => set({ negativeStyle })}
                options={[
                  { value: "minus", label: "-100" },
                  { value: "brackets", label: "(100)" },
                  { value: "trailing", label: "100-" },
                ]}
              />
              <Tick label="Show negatives in red" checked={draft.negativeRed} onChange={(negativeRed) => set({ negativeRed })} />
              <Choice
                legend="Decimals"
                value={draft.decimals}
                onChange={(decimals) => set({ decimals })}
                options={[
                  { value: "whole", label: "Whole rupees" },
                  { value: "two", label: "Up to 2 places" },
                ]}
              />
            </PanelSection>
            {sections.length > 0 && (
              <PanelSection title="Edit section titles" onClear={() => clear("titles")}>
                <Hint>Leave a box empty to keep the standard title.</Hint>
                {sections.map((s) => (
                  <TitleBox key={s.id} section={s} value={draft.sectionTitles[s.id] ?? ""} onChange={(v) => set({ sectionTitles: { ...draft.sectionTitles, [s.id]: v } })} />
                ))}
              </PanelSection>
            )}
          </TabsContent>
          <TabsContent value="visual" className="flex flex-col gap-ds-4">
            <PanelSection title="Header" onClear={() => clear("header")}>
              <Tick label="Company name" checked={draft.headerCompany} onChange={(headerCompany) => set({ headerCompany })} />
              <Tick label="Report title" checked={draft.headerTitle} onChange={(headerTitle) => set({ headerTitle })} />
              <Tick label="Report period" checked={draft.headerPeriod} onChange={(headerPeriod) => set({ headerPeriod })} />
              <Choice
                legend="Header order"
                value={draft.headerOrder}
                onChange={(headerOrder) => set({ headerOrder })}
                options={[
                  { value: "company-first", label: "Company name first" },
                  { value: "title-first", label: "Report title first" },
                ]}
              />
              <AlignChoice legend="Header alignment" value={draft.headerAlign} onChange={(headerAlign) => set({ headerAlign })} />
            </PanelSection>
            <PanelSection title="Footer" onClear={() => clear("footer")}>
              <Tick label="Date prepared" checked={draft.footerDate} onChange={(footerDate) => set({ footerDate })} />
              <Tick label="Time prepared" checked={draft.footerTime} onChange={(footerTime) => set({ footerTime })} />
              <Tick label="Report basis" checked={draft.footerBasis} onChange={(footerBasis) => set({ footerBasis })} />
              <AlignChoice legend="Footer alignment" value={draft.footerAlign} onChange={(footerAlign) => set({ footerAlign })} />
            </PanelSection>
            <PanelSection title="Cell settings" onClear={() => clear("cells")}>
              <Choice
                legend="Empty cells"
                value={draft.emptyCells}
                onChange={(emptyCells) => set({ emptyCells })}
                options={[
                  { value: "dash", label: "Dash" },
                  { value: "blank", label: "Blank" },
                ]}
              />
            </PanelSection>
            <PanelSection title="Row settings" onClear={() => clear("rows")}>
              <Tick label="Banded rows" checked={draft.bandedRows} onChange={(bandedRows) => set({ bandedRows })} />
            </PanelSection>
            <PanelSection title="Gridlines" onClear={() => clear("gridlines")}>
              <Choice
                legend="Gridlines"
                value={draft.gridlines}
                onChange={(gridlines) => set({ gridlines })}
                options={[
                  { value: "none", label: "None" },
                  { value: "light", label: "Light" },
                  { value: "full", label: "Full" },
                ]}
              />
            </PanelSection>
          </TabsContent>
        </SheetBody>
      </Tabs>
      <SheetFooter>
        <p className="m-0 text-small text-text-muted">PDF follows these choices; colours, bands and gridlines show on screen only.</p>
        <div className="flex items-center justify-end gap-ds-2">
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="button" onClick={() => onApply(draft, server === undefined ? undefined : choices)}>
            Apply changes
          </Button>
        </div>
      </SheetFooter>
    </>
  );
}

function PanelSection({ title, onClear, children }: { title: string; onClear: () => void; children: ReactNode }): ReactElement {
  const [open, setOpen] = useState(true);
  const bodyId = useId();
  return (
    <section aria-label={title} className="flex flex-col gap-ds-3 border-b border-border pb-ds-4">
      <div className="flex items-center justify-between gap-ds-2">
        <button type="button" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen((o) => !o)} className={`inline-flex items-center gap-ds-1 rounded-sm bg-transparent p-0 text-body-strong text-text ${FOCUS}`}>
          {open ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />}
          {title}
        </button>
        <button type="button" onClick={onClear} className={`rounded-sm bg-transparent p-0 text-small text-primary hover:underline ${FOCUS}`}>
          Clear all
        </button>
      </div>
      {open && (
        <div id={bodyId} className="flex flex-col gap-ds-3">
          {children}
        </div>
      )}
    </section>
  );
}

function Hint({ children }: { children: ReactNode }): ReactElement {
  return <p className="m-0 text-small text-text-muted">{children}</p>;
}

function Tick({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }): ReactElement {
  return (
    <label className="flex min-h-6 items-center gap-ds-2 text-body">
      <Checkbox checked={checked} onCheckedChange={(c) => onChange(c === true)} />
      {label}
    </label>
  );
}

function Choice<T extends string>({ legend, value, onChange, options }: { legend: string; value: T; onChange: (value: T) => void; options: { value: T; label: string; disabled?: boolean }[] }): ReactElement {
  const name = useId();
  return (
    <fieldset className="m-0 flex flex-col gap-ds-1 border-0 p-0">
      <legend className="mb-ds-1 p-0 text-small text-text-muted">{legend}</legend>
      <div className="flex flex-wrap gap-x-ds-4 gap-y-ds-1">
        {options.map((o) => (
          <label key={o.value} className="flex min-h-6 items-center gap-ds-2 text-body">
            <input type="radio" name={name} value={o.value} checked={value === o.value} disabled={o.disabled === true} onChange={() => onChange(o.value)} className="size-4 accent-primary" />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function AlignChoice({ legend, value, onChange }: { legend: string; value: Align; onChange: (value: Align) => void }): ReactElement {
  return (
    <Choice
      legend={legend}
      value={value}
      onChange={onChange}
      options={[
        { value: "left", label: "Left" },
        { value: "center", label: "Centre" },
        { value: "right", label: "Right" },
      ]}
    />
  );
}

function TitleBox({ section, value, onChange }: { section: SectionInfo; value: string; onChange: (value: string) => void }): ReactElement {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-small text-text-muted">
        {section.title}
      </label>
      <input id={id} type="text" value={value} placeholder={section.title} onChange={(e) => onChange(e.target.value)} className={`h-9 w-full rounded-md border border-input bg-surface px-ds-3 text-body ${FOCUS}`} />
    </div>
  );
}

/** Pick any number of options from a list (ticking none means "all"). */
function PickList({ legend, options, selected, onChange, scroll = false }: { legend: string; options: Array<{ value: string; label: string }>; selected: string[]; onChange: (next: string[]) => void; scroll?: boolean }): ReactElement {
  return (
    <fieldset className="m-0 flex flex-col gap-ds-1 border-0 p-0">
      <legend className="mb-ds-1 p-0 text-small text-text-muted">{legend}</legend>
      <div className={`flex flex-col gap-ds-1 ${scroll ? "max-h-48 overflow-y-auto rounded-md border border-border p-ds-2" : ""}`}>
        {options.length === 0 && <p className="m-0 text-small text-text-muted">Nothing to pick yet.</p>}
        {options.map((o) => (
          <Tick key={o.value} label={o.label} checked={selected.includes(o.value)} onChange={(on) => onChange(on ? [...selected, o.value] : selected.filter((v) => v !== o.value))} />
        ))}
      </div>
    </fieldset>
  );
}

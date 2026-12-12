import { formatRupees } from "../../../../lib/format.js";

/**
 * Display-only choices for one report (slice 9.8a). Nothing here changes a figure the server sent:
 * the rounding and the divide-by-1000 happen only when a number is turned into text.
 */
export type ShowRows = "active" | "all" | "non-zero";
export type NegativeStyle = "minus" | "brackets" | "trailing";
export type Decimals = "two" | "whole";
export type Align = "left" | "center" | "right";
export type Gridlines = "none" | "light" | "full";

export interface ReportFormat {
  showRows: ShowRows;
  divideBy1000: boolean;
  showRupeeSign: boolean;
  negativeStyle: NegativeStyle;
  negativeRed: boolean;
  decimals: Decimals;
  /** Section id -> the title the person typed. Missing or blank = the report's own title. */
  sectionTitles: Record<string, string>;
  headerCompany: boolean;
  headerTitle: boolean;
  headerPeriod: boolean;
  headerOrder: "company-first" | "title-first";
  headerAlign: Align;
  footerDate: boolean;
  footerTime: boolean;
  footerBasis: boolean;
  footerAlign: Align;
  emptyCells: "dash" | "blank";
  bandedRows: boolean;
  gridlines: Gridlines;
}

export const DEFAULT_FORMAT: ReportFormat = {
  showRows: "active",
  divideBy1000: false,
  showRupeeSign: true,
  negativeStyle: "brackets",
  negativeRed: false,
  decimals: "two",
  sectionTitles: {},
  headerCompany: true,
  headerTitle: true,
  headerPeriod: true,
  headerOrder: "company-first",
  headerAlign: "center",
  footerDate: true,
  footerTime: true,
  footerBasis: true,
  footerAlign: "center",
  emptyCells: "dash",
  bandedRows: false,
  gridlines: "light",
};

/** The fields each collapsible section of the panel owns, so "Clear all" resets exactly those. */
export const SECTION_FIELDS = {
  showRows: ["showRows"],
  numberFormat: ["divideBy1000", "showRupeeSign", "negativeStyle", "negativeRed", "decimals"],
  titles: ["sectionTitles"],
  header: ["headerCompany", "headerTitle", "headerPeriod", "headerOrder", "headerAlign"],
  footer: ["footerDate", "footerTime", "footerBasis", "footerAlign"],
  cells: ["emptyCells"],
  rows: ["bandedRows"],
  gridlines: ["gridlines"],
} as const satisfies Record<string, readonly (keyof ReportFormat)[]>;

export type SectionName = keyof typeof SECTION_FIELDS;

export function clearSection(format: ReportFormat, section: SectionName): ReportFormat {
  const next: ReportFormat = { ...format };
  const target = next as unknown as Record<string, unknown>;
  for (const field of SECTION_FIELDS[section]) target[field] = DEFAULT_FORMAT[field];
  return next;
}

/** True when anything differs from the defaults (blank section titles count as "not changed"). */
export function isDefaultFormat(format: ReportFormat): boolean {
  return JSON.stringify(normalise(format)) === JSON.stringify(normalise(DEFAULT_FORMAT));
}

function normalise(format: ReportFormat): ReportFormat {
  const titles: Record<string, string> = {};
  for (const id of Object.keys(format.sectionTitles).sort()) {
    const v = format.sectionTitles[id]?.trim() ?? "";
    if (v !== "") titles[id] = v;
  }
  return { ...format, sectionTitles: titles };
}

export function figuresRounded(format: ReportFormat): boolean {
  return format.divideBy1000 || format.decimals === "whole";
}

/** The whole text of one money cell. `withSign` adds the rupee sign (unless switched off). */
export function formatReportMoney(paise: number, format: ReportFormat, options: { withSign?: boolean } = {}): string {
  if (!Number.isSafeInteger(paise)) return emptyCellText(format);
  const abs = Math.abs(paise);
  // paise per displayed unit: 100 = 1 rupee, 100000 = 1,000 rupees.
  const unit = format.divideBy1000 ? 100000 : 100;
  let digits: string;
  let nonZero: boolean;
  if (format.decimals === "whole") {
    const whole = Math.round(abs / unit);
    nonZero = whole !== 0;
    digits = formatRupees(whole * 100).replace(/\.00$/, "");
  } else {
    // Hundredths of the unit, as integer "paise" for the shared Indian-grouping formatter.
    const hundredths = Math.round(abs / (unit / 100));
    nonZero = hundredths !== 0;
    digits = formatRupees(hundredths);
  }
  const negative = paise < 0 && nonZero;
  const sign = options.withSign === true && format.showRupeeSign ? "₹ " : "";
  if (!negative) return `${sign}${digits}`;
  if (format.negativeStyle === "minus") return `${sign}-${digits}`;
  if (format.negativeStyle === "trailing") return `${sign}${digits}-`;
  return `${sign}(${digits})`;
}

export function emptyCellText(format: ReportFormat): string {
  return format.emptyCells === "dash" ? "—" : "";
}

// ---- Kept per report on this PC ------------------------------------------------------------------------------

export const storageKey = (reportKey: string): string => `bb.reports.customize.${reportKey}`;

const ALIGN = ["left", "center", "right"] as const;

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}
const bool = (value: unknown, fallback: boolean): boolean => (typeof value === "boolean" ? value : fallback);

/** Anything unreadable or out of range falls back to the default for that field. */
export function parseFormat(raw: unknown): ReportFormat {
  if (typeof raw !== "object" || raw === null) return DEFAULT_FORMAT;
  const r = raw as Record<string, unknown>;
  const titles: Record<string, string> = {};
  if (typeof r.sectionTitles === "object" && r.sectionTitles !== null) {
    for (const [id, v] of Object.entries(r.sectionTitles as Record<string, unknown>)) if (typeof v === "string" && v.trim() !== "") titles[id] = v;
  }
  const d = DEFAULT_FORMAT;
  return {
    showRows: pick(r.showRows, ["active", "all", "non-zero"], d.showRows),
    divideBy1000: bool(r.divideBy1000, d.divideBy1000),
    showRupeeSign: bool(r.showRupeeSign, d.showRupeeSign),
    negativeStyle: pick(r.negativeStyle, ["minus", "brackets", "trailing"], d.negativeStyle),
    negativeRed: bool(r.negativeRed, d.negativeRed),
    decimals: pick(r.decimals, ["two", "whole"], d.decimals),
    sectionTitles: titles,
    headerCompany: bool(r.headerCompany, d.headerCompany),
    headerTitle: bool(r.headerTitle, d.headerTitle),
    headerPeriod: bool(r.headerPeriod, d.headerPeriod),
    headerOrder: pick(r.headerOrder, ["company-first", "title-first"], d.headerOrder),
    headerAlign: pick(r.headerAlign, ALIGN, d.headerAlign),
    footerDate: bool(r.footerDate, d.footerDate),
    footerTime: bool(r.footerTime, d.footerTime),
    footerBasis: bool(r.footerBasis, d.footerBasis),
    footerAlign: pick(r.footerAlign, ALIGN, d.footerAlign),
    emptyCells: pick(r.emptyCells, ["dash", "blank"], d.emptyCells),
    bandedRows: bool(r.bandedRows, d.bandedRows),
    gridlines: pick(r.gridlines, ["none", "light", "full"], d.gridlines),
  };
}

export function loadFormat(reportKey: string): ReportFormat {
  try {
    const text = localStorage.getItem(storageKey(reportKey));
    return text === null ? DEFAULT_FORMAT : parseFormat(JSON.parse(text));
  } catch {
    return DEFAULT_FORMAT;
  }
}

export function saveFormat(reportKey: string, format: ReportFormat): void {
  try {
    if (isDefaultFormat(format)) localStorage.removeItem(storageKey(reportKey));
    else localStorage.setItem(storageKey(reportKey), JSON.stringify(normalise(format)));
  } catch {
    // Private mode or a full disk: the choice still applies for this visit.
  }
}

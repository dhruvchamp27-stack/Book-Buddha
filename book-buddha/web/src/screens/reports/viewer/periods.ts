/** Period presets for the report control bar. India financial year: 1 April to 31 March. Dates are ISO "YYYY-MM-DD". */

export type PresetId = "this-month" | "last-month" | "this-quarter" | "this-fy" | "last-fy" | "custom";

export const PRESETS: ReadonlyArray<{ id: PresetId; label: string }> = [
  { id: "this-month", label: "This month" },
  { id: "last-month", label: "Last month" },
  { id: "this-quarter", label: "This quarter" },
  { id: "this-fy", label: "This financial year" },
  { id: "last-fy", label: "Last financial year" },
  { id: "custom", label: "Custom" },
];

export interface Period {
  from: string;
  to: string;
}

const pad = (n: number): string => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number): string => `${y}-${pad(m)}-${pad(d)}`;
/** Last day of month m (1-12). */
const lastDay = (y: number, m: number): number => new Date(Date.UTC(y, m, 0)).getUTCDate();

function parts(today: string): { y: number; m: number } {
  const [y = "0", m = "1"] = today.split("-");
  return { y: Number(y), m: Number(m) };
}

/** The period a preset means on the app's "today". "custom" has no period of its own (null). */
export function presetPeriod(id: PresetId, today: string): Period | null {
  const { y, m } = parts(today);
  switch (id) {
    case "this-month":
      return { from: iso(y, m, 1), to: iso(y, m, lastDay(y, m)) };
    case "last-month": {
      const py = m === 1 ? y - 1 : y;
      const pm = m === 1 ? 12 : m - 1;
      return { from: iso(py, pm, 1), to: iso(py, pm, lastDay(py, pm)) };
    }
    case "this-quarter": {
      const startMonth = m - ((m - 1) % 3);
      return { from: iso(y, startMonth, 1), to: iso(y, startMonth + 2, lastDay(y, startMonth + 2)) };
    }
    case "this-fy":
    case "last-fy": {
      const startYear = (m >= 4 ? y : y - 1) - (id === "last-fy" ? 1 : 0);
      return { from: iso(startYear, 4, 1), to: iso(startYear + 1, 3, 31) };
    }
    case "custom":
      return null;
  }
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2025-04-01" -> "1 Apr 2025" */
export function longDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-");
  const month = MONTHS[Number(m) - 1];
  if (y === undefined || d === undefined || month === undefined) return isoDate;
  return `${Number(d)} ${month} ${y}`;
}

export function periodLine(period: Period | null, asAt: string | null): string {
  if (asAt !== null) return `As at ${longDate(asAt)}`;
  if (period === null || period.from === "" || period.to === "") return "";
  return `${longDate(period.from)} to ${longDate(period.to)}`;
}

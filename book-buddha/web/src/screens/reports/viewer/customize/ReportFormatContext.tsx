import { createContext, useCallback, useContext, useEffect, useId, useMemo, useState, type ReactElement, type ReactNode } from "react";
import { DEFAULT_FORMAT, type ReportFormat } from "./format.js";

export interface SectionInfo {
  id: string;
  /** The report's own title, before any rename. */
  title: string;
}

export interface ReportFormatValue {
  format: ReportFormat;
  /** Rows to show or hide. `code` is an account code when the row has one; `isZero` = every figure on it is 0. */
  hideRow: (code: string | undefined, isZero: boolean) => boolean;
  /** The title to print for a section: the typed one, or `fallback`. */
  sectionTitle: (id: string, fallback: string) => string;
  /** A report body tells the panel which sections it draws, so the panel can offer to rename them. */
  registerSections: (owner: string, sections: SectionInfo[]) => void;
  sections: SectionInfo[];
}

const NOOP_VALUE: ReportFormatValue = {
  format: DEFAULT_FORMAT,
  hideRow: () => false,
  sectionTitle: (_id, fallback) => fallback,
  registerSections: () => undefined,
  sections: [],
};

const Ctx = createContext<ReportFormatValue>(NOOP_VALUE);

/** Provided by the report viewer. Without it (a report drawn on its own) everything keeps the defaults. */
export function ReportFormatProvider({ format, inactiveCodes, children }: { format: ReportFormat; inactiveCodes: ReadonlySet<string>; children: ReactNode }): ReactElement {
  const [registered, setRegistered] = useState<Record<string, SectionInfo[]>>({});

  const registerSections = useCallback((owner: string, list: SectionInfo[]) => {
    setRegistered((prev) => {
      const next = { ...prev };
      if (list.length === 0) delete next[owner];
      else next[owner] = list;
      return JSON.stringify(next) === JSON.stringify(prev) ? prev : next;
    });
  }, []);

  const value = useMemo<ReportFormatValue>(
    () => ({
      format,
      hideRow: (code, isZero) => {
        if (format.showRows === "non-zero") return isZero;
        if (format.showRows === "active") return isZero && code !== undefined && inactiveCodes.has(code);
        return false;
      },
      sectionTitle: (id, fallback) => {
        const typed = format.sectionTitles[id]?.trim() ?? "";
        return typed !== "" ? typed : fallback;
      },
      registerSections,
      sections: Object.values(registered).flat(),
    }),
    [format, inactiveCodes, registerSections, registered],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useReportFormat(): ReportFormatValue {
  return useContext(Ctx);
}

/** Call from a report body with the sections it is drawing (default titles). Cleans up when the body goes away. */
export function useRegisterSections(sections: SectionInfo[]): void {
  const owner = useId();
  const { registerSections } = useReportFormat();
  const key = JSON.stringify(sections);
  useEffect(() => {
    registerSections(owner, JSON.parse(key) as SectionInfo[]);
    return () => registerSections(owner, []);
  }, [owner, key, registerSections]);
}

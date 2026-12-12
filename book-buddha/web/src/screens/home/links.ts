import { choicesToSearch, type ReportChoices } from "../reports/viewer/choices.js";

/** "?businessId=..." for a report address, or "" for All businesses. Same keys the report viewer reads. */
export function reportSearch(choices: { businessId: string | null; fromDate?: string; toDate?: string; basis?: "ACCRUAL" | "CASH" }): string {
  const c: ReportChoices = {};
  if (choices.businessId !== null) c.businessId = choices.businessId;
  if (choices.fromDate !== undefined) c.fromDate = choices.fromDate;
  if (choices.toDate !== undefined) c.toDate = choices.toDate;
  if (choices.basis !== undefined) c.basis = choices.basis;
  const s = choicesToSearch(c).toString();
  return s === "" ? "" : `?${s}`;
}

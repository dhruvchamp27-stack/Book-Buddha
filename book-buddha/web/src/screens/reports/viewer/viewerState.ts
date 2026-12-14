import type { ReportDef } from "../catalogue.js";
import { PLAIN_COLUMNS, type ColumnsOptions, type ReportChoices } from "./choices.js";
import type { ControlState } from "./ControlBar.js";

/**
 * Only some options make sense for a statement: the Balance Sheet and Trial Balance have no business/project
 * columns, no % columns and no account filters, and Compare to works with the Total column only.
 */
export function sanitizeColumns(def: Pick<ReportDef, "columnsOptions">, raw: Partial<ColumnsOptions>): ColumnsOptions {
  if (def.columnsOptions === undefined) return { ...PLAIN_COLUMNS };
  const pnl = def.columnsOptions === "pnl";
  let columnsBy = raw.columnsBy ?? "total";
  let compare = raw.compare ?? "none";
  let percent = pnl ? (raw.percent ?? "none") : "none";
  if (!pnl && (columnsBy === "business" || columnsBy === "project")) columnsBy = "total";
  if (!pnl && (compare === "ytd" || compare === "previous-ytd")) compare = "none";
  // Compare and columns exclude each other: when both are asked for, the columns win.
  if (compare !== "none" && columnsBy !== "total") compare = "none";
  if (compare !== "none" && percent === "row") percent = "none";
  return { columnsBy, compare, percent, account: pnl ? [...(raw.account ?? [])] : [], accountType: pnl ? [...(raw.accountType ?? [])] : [] };
}

/** The controls' starting point: the report's own preset choices, then what the page address says on top. */
export function initialControlState(def: ReportDef, choices: ReportChoices, today: string, globalBusinessId: string | null): ControlState {
  const customDates = choices.preset === undefined && (choices.fromDate !== undefined || choices.toDate !== undefined);
  const columns = sanitizeColumns(def, choices);
  return {
    preset: customDates ? "custom" : (choices.preset ?? "this-month"),
    customFrom: choices.fromDate ?? "",
    customTo: choices.toDate ?? "",
    asAt: choices.asAtDate ?? today,
    businessId: choices.businessId ?? globalBusinessId,
    projectId: choices.projectId ?? null,
    customerId: def.filters.customer ? (choices.customerId ?? null) : null,
    supplierId: def.filters.supplier ? (choices.supplierId ?? null) : null,
    itemId: def.filters.item ? (choices.itemId ?? null) : null,
    basis: choices.basis ?? "ACCRUAL",
    status: def.filters.status === true ? (choices.status ?? "ALL") : "ALL",
    ...columns,
  };
}

/** The part of the controls that goes in the page address (and nothing a plain report would not need). */
export function stateToChoices(def: ReportDef, state: ControlState, today: string): ReportChoices {
  const out: ReportChoices = {};
  if (def.control === "asAt") {
    if (state.asAt !== today && state.asAt !== "") out.asAtDate = state.asAt;
  } else if (state.preset === "custom") {
    out.preset = "custom";
    if (state.customFrom !== "") out.fromDate = state.customFrom;
    if (state.customTo !== "") out.toDate = state.customTo;
  } else if (state.preset !== "this-month") {
    out.preset = state.preset;
  }
  if (state.businessId !== null && def.filters.business) out.businessId = state.businessId;
  if (state.projectId !== null && def.filters.project) out.projectId = state.projectId;
  if (state.customerId !== null && def.filters.customer) out.customerId = state.customerId;
  if (state.supplierId !== null && def.filters.supplier) out.supplierId = state.supplierId;
  if (state.itemId !== null && def.filters.item) out.itemId = state.itemId;
  if (def.basisToggle && state.basis === "CASH") out.basis = "CASH";
  if (def.filters.status === true && state.status !== "ALL") out.status = state.status;
  if (state.columnsBy !== "total") out.columnsBy = state.columnsBy;
  if (state.compare !== "none") out.compare = state.compare;
  if (state.percent !== "none") out.percent = state.percent;
  if (state.account.length > 0) out.account = state.account;
  if (state.accountType.length > 0) out.accountType = state.accountType;
  return out;
}

/** True when the controls still hold exactly the columns/compare/% a preset opened with (so its title still fits). */
export function matchesPreset(preset: ReportChoices | undefined, state: ControlState): boolean {
  if (preset === undefined) return false;
  return (
    (preset.columnsBy ?? "total") === state.columnsBy &&
    (preset.compare ?? "none") === state.compare &&
    (preset.percent ?? "none") === state.percent &&
    (preset.account ?? []).length === state.account.length &&
    (preset.accountType ?? []).length === state.accountType.length
  );
}

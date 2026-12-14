import type { ComponentType } from "react";
import type { ReportDef } from "../catalogue.js";
import type { ColumnsOptions } from "./choices.js";

export type Basis = "CASH" | "ACCRUAL";

/** Subscription reconciliation only: which lines show (the server's status filter). */
export type SubscriptionStatus = "OPEN" | "SETTLED" | "ALL";
export const SUBSCRIPTION_STATUSES: readonly SubscriptionStatus[] = ["OPEN", "SETTLED", "ALL"];

/** What the control bar has chosen. Dates are ISO; "" / null = not set. */
export interface ReportParams {
  fromDate: string;
  toDate: string;
  asAtDate: string;
  businessId: string | null;
  projectId: string | null;
  /** Picked in the control bar; null = all. Only set for a report whose catalogue entry has that filter. */
  customerId: string | null;
  supplierId: string | null;
  itemId: string | null;
  basis: Basis;
  /** Only for a report whose catalogue entry has the status filter. */
  status?: SubscriptionStatus;
  /** Hide rows whose figure is 0 (display only). */
  nonZeroOnly: boolean;
  /** Statements only (P&L, Balance Sheet, Trial Balance): the columns / compare / % / filter choices. Missing = plain report. */
  columns?: ColumnsOptions;
}

/** Asks every section to open or close. `n` goes up with each click so the same mode can be sent twice. */
export interface ExpandSignal {
  mode: "expand" | "collapse";
  n: number;
}

export interface ReportRendererProps {
  def: ReportDef;
  params: ReportParams;
  expandSignal: ExpandSignal;
  /** Account code -> account name (display only). Undefined while loading or if the list could not be fetched. */
  accountNames: ReadonlyMap<string, string> | undefined;
}

export type ReportRenderer = ComponentType<ReportRendererProps>;

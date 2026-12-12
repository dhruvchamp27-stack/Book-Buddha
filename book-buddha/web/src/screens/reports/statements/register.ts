import { registerReportRenderer } from "../viewer/registry.js";
import { BalanceSheetRenderer } from "./BalanceSheetRenderer.js";
import { CashFlowRenderer } from "./CashFlowRenderer.js";
import { TrialBalanceRenderer } from "./TrialBalanceRenderer.js";

registerReportRenderer("balance-sheet", BalanceSheetRenderer);
registerReportRenderer("trial-balance", TrialBalanceRenderer);
registerReportRenderer("cash-flow", CashFlowRenderer);

import { registerColumnsRenderer, registerReportRenderer } from "../viewer/registry.js";
import { BalanceSheetRenderer } from "./BalanceSheetRenderer.js";
import { CashFlowRenderer } from "./CashFlowRenderer.js";
import { BalanceSheetColumnsRenderer, ProfitAndLossColumnsRenderer, TrialBalanceColumnsRenderer } from "./ColumnsRenderers.js";
import { TrialBalanceRenderer } from "./TrialBalanceRenderer.js";

registerReportRenderer("balance-sheet", BalanceSheetRenderer);
registerReportRenderer("trial-balance", TrialBalanceRenderer);
registerReportRenderer("cash-flow", CashFlowRenderer);

// 9.8b: drawn instead of the plain renderer when columns, compare, % columns or filters are on.
registerColumnsRenderer("profit-and-loss", ProfitAndLossColumnsRenderer);
registerColumnsRenderer("balance-sheet", BalanceSheetColumnsRenderer);
registerColumnsRenderer("trial-balance", TrialBalanceColumnsRenderer);

import { registerReportRenderer } from "../viewer/registry.js";
import { GeneralLedgerRenderer, TransactionListRenderer } from "./LedgerRenderers.js";

// Importing this file registers the ledger-family renderers with the report viewer.
registerReportRenderer("general-ledger", GeneralLedgerRenderer);
registerReportRenderer("transaction-detail", GeneralLedgerRenderer);
registerReportRenderer("transactions", TransactionListRenderer);

// Importing this file registers the "Who owes you" / "What you owe" renderers with the report viewer.
import { registerReportRenderer } from "../viewer/registry.js";
import { PayablesAgeingRenderer, ReceivablesAgeingRenderer } from "./AgeingRenderer.js";
import { CustomerBalanceDetailRenderer, SupplierBalanceDetailRenderer } from "./BalanceDetailRenderer.js";
import { CollectionsRenderer } from "./CollectionsRenderer.js";
import { OpenBillsRenderer, OpenInvoicesRenderer } from "./OpenItemsRenderer.js";
import { CustomerStatementRenderer, SupplierStatementRenderer } from "./StatementPickerRenderer.js";

registerReportRenderer("customer-balance-detail", CustomerBalanceDetailRenderer);
registerReportRenderer("supplier-balance-detail", SupplierBalanceDetailRenderer);
registerReportRenderer("receivables", OpenInvoicesRenderer);
registerReportRenderer("payables", OpenBillsRenderer);
registerReportRenderer("receivables-ageing", ReceivablesAgeingRenderer);
registerReportRenderer("payables-ageing", PayablesAgeingRenderer);
registerReportRenderer("collections", CollectionsRenderer);
registerReportRenderer("customer-statement", CustomerStatementRenderer);
registerReportRenderer("supplier-statement", SupplierStatementRenderer);

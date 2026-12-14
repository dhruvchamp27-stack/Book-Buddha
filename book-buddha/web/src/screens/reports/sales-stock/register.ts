import { registerReportRenderer } from "../viewer/registry.js";
import {
  creditNotesModel,
  inventoryValuationDetailModel,
  inventoryValuationModel,
  itemProfitabilityModel,
  lowStockModel,
  projectSalesModel,
  salesByBusinessModel,
  salesByCustomerModel,
  salesByItemModel,
  salesByProjectModel,
  salesReturnsModel,
  stockAgeingModel,
  stockMovementsModel,
  transactionsModel,
  upcomingRecurringModel,
  inventoryValuationTotalsCells,
  projectSalesTotalsCells,
  salesByItemTotalsCells,
  stockMovementsTotalsCells,
  transactionsTotalsCells,
} from "./models.js";
import { subscriptionReconciliationModel } from "./subscription-reconciliation.js";
import { asAtOnly, itemProfitPeriod, makeTableRenderer, noFilters, salesItemPeriod, salesPeriod, stockMovementPeriod } from "./makeTableRenderer.js";

// Each server route accepts only its own filters (the query schemas are strict), so each report names what it sends.
registerReportRenderer("sales-by-customer", makeTableRenderer("sales-by-customer", salesPeriod, salesByCustomerModel));
registerReportRenderer("sales-by-item", makeTableRenderer("sales-by-item", salesItemPeriod, salesByItemModel, salesByItemTotalsCells));
registerReportRenderer("sales-by-business", makeTableRenderer("sales-by-business", salesPeriod, salesByBusinessModel));
registerReportRenderer("credit-notes", makeTableRenderer("credit-notes", salesItemPeriod, creditNotesModel));
registerReportRenderer("sales-returns", makeTableRenderer("sales-returns", salesItemPeriod, salesReturnsModel));
registerReportRenderer("upcoming-recurring-invoices", makeTableRenderer("upcoming-recurring-invoices", noFilters, upcomingRecurringModel));
registerReportRenderer("sales-by-project", makeTableRenderer("sales-by-project", salesPeriod, salesByProjectModel));
registerReportRenderer("project-sales", makeTableRenderer("project-sales", salesPeriod, projectSalesModel, projectSalesTotalsCells));
registerReportRenderer("transactions", makeTableRenderer("transactions", salesPeriod, transactionsModel, transactionsTotalsCells));
registerReportRenderer("inventory-valuation", makeTableRenderer("inventory-valuation", noFilters, inventoryValuationModel, inventoryValuationTotalsCells));
registerReportRenderer("inventory-valuation-detail", makeTableRenderer("inventory-valuation-detail", asAtOnly, inventoryValuationDetailModel));
registerReportRenderer("stock-ageing", makeTableRenderer("stock-ageing", asAtOnly, stockAgeingModel));
registerReportRenderer("low-stock", makeTableRenderer("low-stock", noFilters, lowStockModel));
// Stock has no business dimension, so the server refuses a business filter here.
registerReportRenderer("stock-movements", makeTableRenderer("stock-movements", stockMovementPeriod, stockMovementsModel, stockMovementsTotalsCells));
registerReportRenderer("item-profitability", makeTableRenderer("item-profitability", itemProfitPeriod, itemProfitabilityModel));

// The server names this route's date "asOf" (not asAtDate) and takes status: OPEN | SETTLED | ALL.
registerReportRenderer(
  "subscription-reconciliation",
  makeTableRenderer("subscription-reconciliation", (p) => ({ asOf: p.asAtDate === "" ? undefined : p.asAtDate, businessId: p.businessId ?? undefined, customerId: p.customerId ?? undefined, itemId: p.itemId ?? undefined, status: p.status }), subscriptionReconciliationModel),
);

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
} from "./models.js";
import { asAtOnly, businessProjectPeriod, makeTableRenderer, noFilters, projectPeriod } from "./makeTableRenderer.js";

// Each server route accepts only its own filters (the query schemas are strict), so each report names what it sends.
registerReportRenderer("sales-by-customer", makeTableRenderer("sales-by-customer", businessProjectPeriod, salesByCustomerModel));
registerReportRenderer("sales-by-item", makeTableRenderer("sales-by-item", businessProjectPeriod, salesByItemModel));
registerReportRenderer("sales-by-business", makeTableRenderer("sales-by-business", businessProjectPeriod, salesByBusinessModel));
registerReportRenderer("credit-notes", makeTableRenderer("credit-notes", businessProjectPeriod, creditNotesModel));
registerReportRenderer("sales-returns", makeTableRenderer("sales-returns", businessProjectPeriod, salesReturnsModel));
registerReportRenderer("upcoming-recurring-invoices", makeTableRenderer("upcoming-recurring-invoices", noFilters, upcomingRecurringModel));
registerReportRenderer("sales-by-project", makeTableRenderer("sales-by-project", businessProjectPeriod, salesByProjectModel));
registerReportRenderer("project-sales", makeTableRenderer("project-sales", businessProjectPeriod, projectSalesModel));
registerReportRenderer("transactions", makeTableRenderer("transactions", businessProjectPeriod, transactionsModel));
registerReportRenderer("inventory-valuation", makeTableRenderer("inventory-valuation", noFilters, inventoryValuationModel));
registerReportRenderer("inventory-valuation-detail", makeTableRenderer("inventory-valuation-detail", asAtOnly, inventoryValuationDetailModel));
registerReportRenderer("stock-ageing", makeTableRenderer("stock-ageing", asAtOnly, stockAgeingModel));
registerReportRenderer("low-stock", makeTableRenderer("low-stock", noFilters, lowStockModel));
// Stock has no business dimension, so the server refuses a business filter here.
registerReportRenderer("stock-movements", makeTableRenderer("stock-movements", projectPeriod, stockMovementsModel));
registerReportRenderer("item-profitability", makeTableRenderer("item-profitability", businessProjectPeriod, itemProfitabilityModel));

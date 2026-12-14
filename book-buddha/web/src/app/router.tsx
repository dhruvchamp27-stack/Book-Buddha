import { lazy, Suspense, useState, type ReactElement } from "react";
import { createBrowserRouter, Navigate, RouterProvider, useNavigate, useParams } from "react-router";
import { useSectionTitle } from "./Sidebar.js";
import { AuthGate } from "../AuthGate.js";
import { ComingNextPage } from "../ui/ComingSoon.js";
import { CustomerFormPage } from "../screens/customers/CustomerFormPage.js";
import { SupplierFormPage } from "../screens/suppliers/SupplierFormPage.js";
import { SupplierListPage } from "../screens/suppliers/SupplierListPage.js";
import { CustomerListPage } from "../screens/customers/CustomerListPage.js";
import { ItemFormPage } from "../screens/items/ItemFormPage.js";
import { ItemListPage } from "../screens/items/ItemListPage.js";
import { HomePage } from "../screens/home/HomePage.js";
import { OpeningBalancesPage } from "../screens/opening/OpeningBalancesPage.js";
import { InvoiceListPage } from "../screens/invoices/InvoiceListPage.js";
import { InvoiceEditorPage } from "../screens/invoices/editor/InvoiceEditorPage.js";
import { InvoiceViewPage } from "../screens/invoices/view/InvoiceViewPage.js";
import { ChallanListPage } from "../screens/challans/ChallanListPage.js";
import { ChallanEditorPage } from "../screens/challans/ChallanEditorPage.js";
import { ChallanViewPage } from "../screens/challans/ChallanViewPage.js";
import { PaymentListPage } from "../screens/payments/PaymentListPage.js";
import { CustomerStatementPanel } from "../screens/payments/CustomerStatementPanel.js";
import { QuotationEditPage } from "../screens/quotations/QuotationEditPage.js";
import { QuotationListPage } from "../screens/quotations/QuotationListPage.js";
import { RecurringListPage } from "../screens/recurring/RecurringListPage.js";
import { RecurringNewPage } from "../screens/recurring/RecurringNewPage.js";
import { RecurringViewPage } from "../screens/recurring/RecurringViewPage.js";
import { CreditNoteEditorPage } from "../screens/credit-notes/CreditNoteEditorPage.js";
import { CreditNoteListPage } from "../screens/credit-notes/CreditNoteListPage.js";
import { CreditNoteViewPage } from "../screens/credit-notes/CreditNoteViewPage.js";
import { CustomerCreditsPanel } from "../screens/credits/CustomerCreditsPanel.js";
import { BillListPage } from "../screens/bills/list/BillListPage.js";
import { BillEditorPage } from "../screens/bills/editor/BillEditorPage.js";
import { BillViewPage } from "../screens/bills/view/BillViewPage.js";
import { ExpenseListPage } from "../screens/expenses/list/ExpenseListPage.js";
import { ExpenseFormPage } from "../screens/expenses/form/ExpenseFormPage.js";
import { ExpenseViewPage } from "../screens/expenses/view/ExpenseViewPage.js";
import { BillPayRoute, ExpensePayRoute } from "../screens/supplier-payments/PaySupplierPanel.js";
import { SupplierPaymentListPage } from "../screens/supplier-payments/SupplierPaymentListPage.js";
import { SupplierStatementPanel } from "../screens/supplier-payments/SupplierStatementPanel.js";
import { SupplierReturnEditorPage } from "../screens/supplier-returns/editor/SupplierReturnEditorPage.js";
import { SupplierReturnViewPage } from "../screens/supplier-returns/view/SupplierReturnViewPage.js";
import { SupplierCreditsPanel } from "../screens/supplier-credits/SupplierCreditsPanel.js";
import { BankAccountsHomePage } from "../screens/banking/accounts/BankAccountsHomePage.js";
import { BankRegisterPage } from "../screens/banking/register/BankRegisterPage.js";
import { BankReviewPage } from "../screens/banking/review/BankReviewPage.js";
import { BankAccountFormPage } from "../screens/banking/accounts/BankAccountFormPage.js";
import { BankReconcilePage } from "../screens/banking/reconcile/BankReconcilePage.js";
import { ReconcileReportPage } from "../screens/banking/reconcile/ReconcileReportPage.js";
import { StatementImportPage } from "../screens/banking/import/StatementImportPage.js";
import { BankRulesPage } from "../screens/banking/rules/BankRulesPage.js";
import { MoneyMovementsPage } from "../screens/banking/money-movements/MoneyMovementsPage.js";
import { VoucherFormPage } from "../screens/banking/money-movements/VoucherFormPage.js";
import { VoucherViewPage } from "../screens/banking/money-movements/VoucherViewPage.js";
import { TransferFormPage } from "../screens/banking/money-movements/TransferFormPage.js";
import { TransferViewPage } from "../screens/banking/money-movements/TransferViewPage.js";
import { ProjectListPage } from "../screens/projects/list/ProjectListPage.js";
import { ProjectDetailRoute } from "../screens/projects/ProjectDetailRoute.js";
import { AccountsSection } from "../screens/settings/accounts/AccountsSection.js";
import { AuditSection } from "../screens/settings/audit/AuditSection.js";
import { BackupsSection } from "../screens/settings/backups/BackupsSection.js";
import { BusinessSection } from "../screens/settings/business/BusinessSection.js";
import { BooksCheckSection } from "../screens/settings/check/BooksCheckSection.js";
import { ExportSection } from "../screens/settings/export/ExportSection.js";
import { ImportSection } from "../screens/settings/import/ImportSection.js";
import { SecuritySection } from "../screens/settings/security/SecuritySection.js";
import { SettingsShell } from "../screens/settings/shell/SettingsShell.js";
import { ReportsHubPage } from "../screens/reports/hub/ReportsHubPage.js";
import { ReportViewerPage } from "../screens/reports/viewer/ReportViewerPage.js";
import { AccountDrillPage } from "../screens/reports/ledger/AccountDrillPage.js";
import { TodaySection } from "../screens/settings/today/TodaySection.js";
import { YearsSection } from "../screens/settings/years/YearsSection.js";
import { AppShell } from "./AppShell.js";
import { Providers } from "./providers.js";
import { NotFound, RouteError } from "./RouteError.js";
import { SetupGate } from "./SetupGate.js";

// The old 769-line prototype page, untouched, kept reachable.
const LegacyApp = lazy(() => import("../App.js").then((m) => ({ default: m.App })));

function Root(): ReactElement {
  const navigate = useNavigate();
  useSectionTitle();
  return (
    <AuthGate>
      <Providers>
        <SetupGate onFinished={() => void navigate("/home")}>
          <AppShell />
        </SetupGate>
      </Providers>
    </AuthGate>
  );
}

/** /suppliers/:id/credits: the supplier credits side sheet, open on its own; closing goes back to the suppliers list. */
function SupplierCreditsRoute(): ReactElement {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  return <SupplierCreditsPanel supplierId={id} open onOpenChange={(o) => { if (!o) void navigate("/suppliers"); }} />;
}

export const routes = [
  {
    path: "/",
    element: <Root />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: <Navigate to="/home" replace /> },
      { path: "home", element: <HomePage /> },
      { path: "invoices", element: <InvoiceListPage /> },
      { path: "invoices/new", element: <InvoiceEditorPage /> },
      { path: "invoices/:id/edit", element: <InvoiceEditorPage /> },
      {
        path: "invoices/:id",
        element: <InvoiceViewPage />,
        // /invoices/:id/pay is the same page with the Receive payment panel open (the page reads the address itself).
        children: [{ path: "pay", element: null }],
      },
      { path: "challans", element: <ChallanListPage /> },
      { path: "challans/new", element: <ChallanEditorPage /> },
      { path: "challans/:id/edit", element: <ChallanEditorPage /> },
      { path: "challans/:id", element: <ChallanViewPage /> },
      { path: "credit-notes", element: <CreditNoteListPage /> },
      { path: "credit-notes/new", element: <CreditNoteEditorPage /> },
      { path: "credit-notes/:id", element: <CreditNoteViewPage /> },
      { path: "recurring", element: <RecurringListPage /> },
      { path: "recurring/new", element: <RecurringNewPage /> },
      { path: "recurring/:id", element: <RecurringViewPage /> },
      { path: "quotations", element: <QuotationListPage /> },
      { path: "quotations/new", element: <InvoiceEditorPage mode="quotation" /> },
      { path: "quotations/:id/edit", element: <QuotationEditPage /> },
      {
        path: "customers",
        element: <CustomerListPage />,
        children: [
          { path: "new", element: <CustomerFormPage /> },
          { path: ":id/edit", element: <CustomerFormPage /> },
        ],
      },
      {
        path: "suppliers",
        element: <SupplierListPage />,
        children: [
          { path: "new", element: <SupplierFormPage /> },
          { path: ":id/edit", element: <SupplierFormPage /> },
        ],
      },
      { path: "payments", element: <PaymentListPage /> },
      { path: "customers/:id/statement", element: <CustomerStatementPanel /> },
      { path: "customers/:id/credits", element: <CustomerCreditsPanel /> },
      // Phase 6 (Buy and pay). Pay opens its side panel over the bill or expense it pays.
      { path: "bills", element: <BillListPage /> },
      { path: "bills/new", element: <BillEditorPage /> },
      { path: "bills/:id", element: <BillViewPage /> },
      { path: "bills/:id/pay", element: <><BillViewPage /><BillPayRoute /></> },
      { path: "bills/:id/return", element: <SupplierReturnEditorPage /> },
      { path: "supplier-returns/:returnId", element: <SupplierReturnViewPage /> },
      { path: "expenses", element: <ExpenseListPage /> },
      { path: "expenses/new", element: <ExpenseFormPage /> },
      { path: "expenses/:id", element: <ExpenseViewPage /> },
      { path: "expenses/:id/pay", element: <><ExpenseViewPage /><ExpensePayRoute /></> },
      { path: "supplier-payments", element: <SupplierPaymentListPage /> },
      { path: "suppliers/:id/statement", element: <SupplierStatementPanel /> },
      { path: "suppliers/:id/credits", element: <><SupplierListPage /><SupplierCreditsRoute /></> },
      // Phase 7 Bank (S45). Review (7.4) and Reconcile (7.6) come next; until then they show the "comes next" page.
      { path: "banking", element: <BankAccountsHomePage /> },
      { path: "banking/rules", element: <BankRulesPage /> },
      { path: "banking/movements", element: <MoneyMovementsPage /> },
      { path: "banking/vouchers/new", element: <VoucherFormPage /> },
      { path: "banking/vouchers/:id", element: <VoucherViewPage /> },
      { path: "banking/transfers/new", element: <TransferFormPage /> },
      { path: "banking/transfers/:id", element: <TransferViewPage /> },
      { path: "banking/:code/register", element: <BankRegisterPage /> },
      { path: "banking/:code/import", element: <StatementImportPage /> },
      { path: "banking/:code/review", element: <BankReviewPage /> },
      { path: "banking/:code/reconcile", element: <BankReconcilePage /> },
      { path: "banking/reconcile", element: <BankReconcilePage /> },
      { path: "banking/accounts/new", element: <BankAccountFormPage /> },
      { path: "banking/accounts/:code/edit", element: <BankAccountFormPage /> },
      { path: "banking/reconciliations/:id", element: <ReconcileReportPage /> },
      { path: "projects", element: <ProjectListPage /> },
      { path: "projects/:projectId", element: <ProjectDetailRoute /> },
      { path: "items", element: <ItemListPage /> },
      { path: "items/new", element: <ItemFormPage /> },
      { path: "items/:id", element: <ItemFormPage /> },
      { path: "opening-balances", element: <OpeningBalancesPage /> },
      {
        path: "settings",
        element: <SettingsShell />,
        children: [
          { index: true, element: <Navigate to="/settings/business" replace /> },
          { path: "business", element: <BusinessSection /> },
          { path: "today", element: <TodaySection /> },
          { path: "accounts", element: <AccountsSection /> },
          { path: "years", element: <YearsSection /> },
          { path: "security", element: <SecuritySection /> },
          { path: "import", element: <ImportSection /> },
          { path: "export", element: <ExportSection /> },
          { path: "backups", element: <BackupsSection /> },
          { path: "audit", element: <AuditSection /> },
          { path: "check", element: <BooksCheckSection /> },
        ],
      },
      // Phase 9 Reports (S50-2): the hub and the one viewer every report opens in.
      { path: "reports", element: <ReportsHubPage /> },
      { path: "reports/account/:code", element: <AccountDrillPage /> },
      { path: "reports/:key", element: <ReportViewerPage /> },
      { path: "soon/:slug", element: <ComingNextPage /> },
      {
        path: "legacy",
        element: (
          // .bb-legacy scopes the old global stylesheet (styles.css) to this page only.
          <div className="bb-legacy">
            <Suspense fallback={null}>
              <LegacyApp />
            </Suspense>
          </div>
        ),
      },
      { path: "*", element: <NotFound /> },
    ],
  },
];

export function AppRouter(): ReactElement {
  const [router] = useState(() => createBrowserRouter(routes));
  return <RouterProvider router={router} />;
}


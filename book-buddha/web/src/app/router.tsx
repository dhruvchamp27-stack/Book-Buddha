import { lazy, Suspense, useState, type ReactElement } from "react";
import { createBrowserRouter, Navigate, RouterProvider, useNavigate } from "react-router";
import { AuthGate } from "../AuthGate.js";
import { ComingNextPage } from "../ui/ComingSoon.js";
import { CustomerFormPage } from "../screens/customers/CustomerFormPage.js";
import { SupplierFormPage } from "../screens/suppliers/SupplierFormPage.js";
import { SupplierListPage } from "../screens/suppliers/SupplierListPage.js";
import { CustomerListPage } from "../screens/customers/CustomerListPage.js";
import { ItemFormPage } from "../screens/items/ItemFormPage.js";
import { ItemListPage } from "../screens/items/ItemListPage.js";
import { OpeningBalancesPage } from "../screens/opening/OpeningBalancesPage.js";
import { InvoiceListPage } from "../screens/invoices/InvoiceListPage.js";
import { InvoiceEditorPage } from "../screens/invoices/editor/InvoiceEditorPage.js";
import { InvoiceViewPage } from "../screens/invoices/view/InvoiceViewPage.js";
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
import { AppShell } from "./AppShell.js";
import { Providers } from "./providers.js";
import { NotFound, RouteError } from "./RouteError.js";
import { SetupGate } from "./SetupGate.js";

// The old 769-line prototype page, untouched, kept reachable.
const LegacyApp = lazy(() => import("../App.js").then((m) => ({ default: m.App })));

function Root(): ReactElement {
  const navigate = useNavigate();
  return (
    <AuthGate>
      <Providers>
        <SetupGate onFinished={() => void navigate("/invoices")}>
          <AppShell />
        </SetupGate>
      </Providers>
    </AuthGate>
  );
}

export const routes = [
  {
    path: "/",
    element: <Root />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: <Navigate to="/invoices" replace /> },
      { path: "invoices", element: <InvoiceListPage /> },
      { path: "invoices/new", element: <InvoiceEditorPage /> },
      { path: "invoices/:id/edit", element: <InvoiceEditorPage /> },
      {
        path: "invoices/:id",
        element: <InvoiceViewPage />,
        // /invoices/:id/pay is the same page with the Receive payment panel open (the page reads the address itself).
        children: [{ path: "pay", element: null }],
      },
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
      { path: "items", element: <ItemListPage /> },
      { path: "items/new", element: <ItemFormPage /> },
      { path: "items/:id", element: <ItemFormPage /> },
      { path: "opening-balances", element: <OpeningBalancesPage /> },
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

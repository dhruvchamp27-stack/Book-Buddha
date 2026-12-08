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
import { AppShell } from "./AppShell.js";
import { Providers } from "./providers.js";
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
    children: [
      { index: true, element: <Navigate to="/invoices" replace /> },
      { path: "invoices", element: <InvoiceListPage /> },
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
    ],
  },
];

export function AppRouter(): ReactElement {
  const [router] = useState(() => createBrowserRouter(routes));
  return <RouterProvider router={router} />;
}

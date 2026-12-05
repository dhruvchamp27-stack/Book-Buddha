import { lazy, Suspense, useState, type ReactElement } from "react";
import { createBrowserRouter, Navigate, RouterProvider } from "react-router";
import { AuthGate } from "../AuthGate.js";
import { ComingNextPage } from "../ui/ComingSoon.js";
import { InvoiceListPage } from "../screens/invoices/InvoiceListPage.js";
import { AppShell } from "./AppShell.js";
import { Providers } from "./providers.js";

// The old 769-line prototype page, untouched, kept reachable.
const LegacyApp = lazy(() => import("../App.js").then((m) => ({ default: m.App })));

function Root(): ReactElement {
  return (
    <AuthGate>
      <Providers>
        <AppShell />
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
      { path: "soon/:slug", element: <ComingNextPage /> },
      {
        path: "legacy",
        element: (
          <Suspense fallback={null}>
            <LegacyApp />
          </Suspense>
        ),
      },
    ],
  },
];

export function AppRouter(): ReactElement {
  const [router] = useState(() => createBrowserRouter(routes));
  return <RouterProvider router={router} />;
}

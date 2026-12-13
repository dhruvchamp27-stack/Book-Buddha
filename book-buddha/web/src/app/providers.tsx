import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { lazy, Suspense, useState, type ReactElement, type ReactNode } from "react";
import { Toaster } from "sonner";

// Dev-only: a dynamic import inside an `import.meta.env.DEV` guard is dropped from production builds.
const Agentation = import.meta.env.DEV
  ? lazy(() => import("agentation").then((m) => ({ default: m.Agentation })))
  : null;

export function Providers({ children }: { children: ReactNode }): ReactElement {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: 1 } } }));
  return (
    <QueryClientProvider client={client}>
      {children}
      <Toaster />
      {Agentation && (
        <>
          {/* The toolbar mounts its own fixed element on <body>, so a wrapper cannot move it: this rule moves it from
              the bottom-right (where it covered side-panel Save buttons) to the bottom-left, just past the sidebar. */}
          <style>{"agentation-toolbar { right: auto !important; left: 64px !important; }"}</style>
          <Suspense fallback={null}>
            <Agentation />
          </Suspense>
        </>
      )}
    </QueryClientProvider>
  );
}

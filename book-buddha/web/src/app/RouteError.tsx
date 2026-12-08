import type { ReactElement } from "react";
import { Link, useRouteError } from "react-router";
import { FOCUS_RING } from "./BusinessSwitcher.js";

function Screen({ title, body }: { title: string; body: string }): ReactElement {
  return (
    <main className="mx-auto flex min-h-[50vh] max-w-[480px] flex-col items-start justify-center gap-ds-4 p-ds-6">
      <h1 className="text-h1">{title}</h1>
      <p className="text-body text-text-muted">{body}</p>
      <Link
        to="/invoices"
        className={`inline-flex h-9 items-center rounded-md bg-primary px-ds-4 text-body-medium text-primary-contrast shadow-sm hover:bg-primary-hover ${FOCUS_RING}`}
      >
        Back to Invoices
      </Link>
    </main>
  );
}

/** Shown when a page throws while drawing. Never shows the technical message; the console keeps it. */
export function RouteError(): ReactElement {
  const error = useRouteError();
  console.error(error);
  return <Screen title="Something went wrong on this page" body="Nothing you entered has been lost on the server. Go back to Invoices and try again." />;
}

/** Shown for an address that is not a page of this app. */
export function NotFound(): ReactElement {
  return <Screen title="This page doesn't exist" body="The address may be mistyped, or the page was moved." />;
}

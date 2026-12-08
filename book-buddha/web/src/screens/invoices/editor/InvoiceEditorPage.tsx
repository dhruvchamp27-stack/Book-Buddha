import { useQuery } from "@tanstack/react-query";
import { useMemo, type ReactElement } from "react";
import { Link, useLocation, useParams, useSearchParams } from "react-router";
import { useCurrentBusiness } from "../../../app/BusinessSwitcher.js";
import { ApiError, apiGet } from "../../../lib/api.js";
import { EditorForm, type EditorMode } from "./EditorForm.js";
import { useInvoice } from "./editor-api.js";
import { formFromInvoice, newForm } from "./form-state.js";

function Message(props: { children: string; to: string; link: string }): ReactElement {
  return (
    <div className="flex flex-col gap-ds-3">
      <p role="status" className="rounded-md border border-border bg-surface-sunken px-ds-4 py-ds-3 text-body">{props.children}</p>
      <Link to={props.to} className="text-primary underline">{props.link}</Link>
    </div>
  );
}

/** The invoice editor: /invoices/new and /invoices/:id/edit. `mode="quotation"` gives the quotation variant of the same page. */
export function InvoiceEditorPage({ mode = "invoice" }: { mode?: EditorMode }): ReactElement {
  const { id } = useParams();
  const location = useLocation();
  const [params] = useSearchParams();
  const { businessId } = useCurrentBusiness();
  const today = useQuery({
    queryKey: ["settings", "today"],
    queryFn: () => apiGet<{ today: string; source: string }>("/settings/today"),
  });
  const invoice = useInvoice(id);
  const listPath = mode === "quotation" ? "/quotations" : "/invoices";
  const state = (location.state ?? {}) as { savedNumber?: string; error?: string };
  const customerParam = params.get("customerId") ?? undefined;
  const loaded = invoice.data;
  const todayIso = today.data?.today ?? "";

  const initial = useMemo(() => {
    if (loaded !== undefined) return formFromInvoice(loaded);
    return newForm({ businessId: businessId ?? "", today: todayIso, ...(customerParam ? { customerId: customerParam } : {}) });
    // The form copies its start values once; later changes to these must not reset typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, today.isPending]);

  if (id !== undefined && invoice.isError) {
    const notFound = invoice.error instanceof ApiError && invoice.error.status === 404;
    return <Message to={listPath} link="Back to the list">{notFound ? "This document was not found." : "Could not open this document. Try again."}</Message>;
  }
  if (today.isPending || (id !== undefined && invoice.isPending)) return <p role="status" className="text-body text-text-muted">Loading…</p>;
  if (loaded !== undefined) {
    const editable = mode === "quotation" ? loaded.status === "QUOTATION" : loaded.status === "DRAFT";
    if (!editable) {
      return <Message to={`/invoices/${loaded.id}`} link="Open this invoice">This invoice is issued. To change it, cancel it and create a new one.</Message>;
    }
  }
  return (
    <EditorForm
      key={id ?? "new"}
      mode={mode}
      initial={initial}
      today={todayIso}
      existing={loaded !== undefined ? { id: loaded.id, number: loaded.number } : undefined}
      note={state.savedNumber !== undefined ? `${mode === "quotation" ? "Quotation" : "Draft"} saved as ${state.savedNumber}.` : undefined}
      startError={state.error}
    />
  );
}

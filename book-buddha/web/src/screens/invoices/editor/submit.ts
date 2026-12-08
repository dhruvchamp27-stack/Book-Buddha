import { ApiError } from "../../../lib/api.js";
import type { PostingFlags } from "../../../lib/posting.js";
import { createInvoice, createQuotation, finalizeInvoice, updateInvoice } from "./editor-api.js";
import { validate, type Errors, type FormState } from "./form-state.js";

/** What happened to a Save or Issue click. */
export type Outcome =
  | { kind: "invalid"; errors: Errors }
  | { kind: "failed"; message: string }
  | { kind: "saved"; id: string; number: string; created: boolean }
  | { kind: "issued"; id: string; number: string }
  /** The draft is saved, but issuing did not happen (the person went back, or the server refused). */
  | { kind: "not-issued"; id: string; number: string; created: boolean; message?: string };

/** The record this form is saving: set by the first save, then reused (so a second click updates, never duplicates). */
export interface Target {
  id: string | undefined;
  number: string | undefined;
  /** Made once per opened new form, sent with the first save so a double click cannot make two invoices. */
  clientId: string;
}

export function messageFor(e: unknown): string {
  if (e instanceof ApiError) return e.status >= 500 ? "Something went wrong. Your typing is kept. Try again." : e.message;
  return "Something went wrong. Your typing is kept. Try again.";
}

export async function submitDocument(args: {
  form: FormState;
  mode: "invoice" | "quotation";
  kind: "draft" | "issue";
  target: Target;
  /** usePostingConfirm().run: sends once, asks once if the server needs a confirmation, then retries with flags. */
  confirmRun: <T>(send: (flags: PostingFlags) => Promise<T>) => Promise<T | undefined>;
}): Promise<Outcome> {
  const { form, mode, kind, target } = args;
  const v = validate(form, { status: mode === "quotation" ? "QUOTATION" : "DRAFT", withPayment: mode === "invoice" });
  if ("errors" in v) return { kind: "invalid", errors: v.errors };
  let created = false;
  try {
    if (target.id === undefined) {
      const body = { ...v.body, id: target.clientId };
      const r = mode === "quotation" ? await createQuotation(body) : await createInvoice(body);
      target.id = r.id;
      target.number = r.number;
      created = true;
    } else {
      await updateInvoice(target.id, v.body);
    }
  } catch (e) {
    return { kind: "failed", message: messageFor(e) };
  }
  const id = target.id;
  const number = target.number ?? "";
  if (kind === "draft") return { kind: "saved", id, number, created };
  try {
    const done = await args.confirmRun((flags) => finalizeInvoice(id, flags));
    if (done === undefined) return { kind: "not-issued", id, number, created };
    return { kind: "issued", id, number };
  } catch (e) {
    return { kind: "not-issued", id, number, created, message: messageFor(e) };
  }
}

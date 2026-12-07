import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type FormEvent, type ReactElement, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useCurrentBusiness } from "../../app/BusinessSwitcher.js";
import {
  createSupplier,
  CUSTOMER_CLASSIFICATIONS,
  findLikelyDuplicates,
  messageOf,
  patchSupplier,
  setSupplierActive,
  useSuppliers,
  type SupplierRow,
} from "./api.js";

type FieldKey =
  | "name"
  | "classification"
  | "email"
  | "phone"
  | "phone2"
  | "website"
  | "gstin"
  | "billingAddress"
  | "shippingAddress"
  | "internalNotes";
type Values = Record<FieldKey, string>;
type Errors = Partial<Record<FieldKey, string>>;

/** Fields sent to the server as they are typed. */
const PLAIN_FIELDS = [
  "name",
  "classification",
  "email",
  "phone",
  "phone2",
  "website",
  "gstin",
  "billingAddress",
  "shippingAddress",
  "internalNotes",
] as const;

const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Top-to-bottom order of the checked fields, and the id of each one"s input. */
const FIELD_ORDER: FieldKey[] = ["name", "email"];
const FIELD_IDS: Partial<Record<FieldKey, string>> = {
  name: "supplier-name",
  email: "supplier-email",
};

function initialValues(existing: SupplierRow | undefined): Values {
  const v = (x: string | null | undefined): string => x ?? "";
  return {
    name: v(existing?.name),
    classification: v(existing?.classification),
    email: v(existing?.email),
    phone: v(existing?.phone),
    phone2: v(existing?.phone2),
    website: v(existing?.website),
    gstin: v(existing?.gstin),
    billingAddress: v(existing?.billingAddress),
    shippingAddress: v(existing?.shippingAddress),
    internalNotes: v(existing?.internalNotes),
  };
}

function validate(values: Values, existing: SupplierRow | undefined): Errors {
  const errors: Errors = {};
  if (values.name.trim() === "") errors.name = "Enter the supplier's name.";
  const email = values.email.trim();
  if (email !== "" && !EMAIL_SHAPE.test(email)) errors.email = "Enter a valid email address, like name@example.com.";
  return errors;
}

/** Only the fields that changed. A cleared optional field goes as null. */
function changedFields(values: Values, existing: SupplierRow): Record<string, string | null> {
  const patch: Record<string, string | null> = {};
  for (const key of PLAIN_FIELDS) {
    const next = values[key].trim();
    const before = existing[key] ?? "";
    if (next !== before) patch[key] = next === "" ? null : next;
  }
  return patch;
}

function filledFields(values: Values): Record<string, string> {
  const body: Record<string, string> = {};
  for (const key of PLAIN_FIELDS) {
    const text = values[key].trim();
    if (text !== "") body[key] = text;
  }
  return body;
}

function TextField(props: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string | undefined;
  required?: boolean;
  type?: string;
  readOnly?: boolean;
  hint?: string;
}): ReactElement {
  const errorId = `${props.id}-error`;
  return (
    <Field data-invalid={props.error !== undefined}>
      <FieldLabel htmlFor={props.id}>
        {props.label}
        {props.required === true && <span aria-hidden="true">*</span>}
      </FieldLabel>
      <Input
        id={props.id}
        type={props.type ?? "text"}
        value={props.value}
        readOnly={props.readOnly}
        onChange={(e) => props.onChange(e.target.value)}
        aria-invalid={props.error !== undefined}
        aria-describedby={props.error !== undefined ? errorId : undefined}
      />
      {props.hint !== undefined && <FieldDescription>{props.hint}</FieldDescription>}
      {props.error !== undefined && <FieldError id={errorId}>{props.error}</FieldError>}
    </Field>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }): ReactElement {
  const id = `section-${title.toLowerCase()}`;
  return (
    <section aria-labelledby={id} className="rounded-md border border-border bg-surface p-ds-6 shadow-md">
      <h2 id={id} className="mb-ds-4 text-h2">
        {title}
      </h2>
      <FieldGroup className="gap-5">{children}</FieldGroup>
    </section>
  );
}

/** `list` is the loaded supplier list; the server has no duplicate check for suppliers, so Save compares against it. */
function SupplierForm({ existing, list }: { existing: SupplierRow | undefined; list: readonly SupplierRow[] | undefined }): ReactElement {
  const { companyId } = useCurrentBusiness();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [values, setValues] = useState<Values>(() => initialValues(existing));
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [duplicates, setDuplicates] = useState<SupplierRow[] | null>(null);
  // Set at once (not on the next render) so a fast double click cannot start two saves.
  const busy = useRef(false);

  const set = (key: FieldKey, value: string): void => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => (prev[key] === undefined ? prev : { ...prev, [key]: undefined }));
    // The warning was about what was typed before; a changed form is checked again on Save.
    setDuplicates(null);
  };

  const back = (): void => void navigate("/suppliers");

  const save = async (skipDuplicateCheck: boolean): Promise<void> => {
    if (busy.current) return;
    const found = validate(values, existing);
    if (Object.keys(found).length > 0) {
      setErrors(found);
      // The page may be scrolled down: move focus (and the view) to the first field with a problem.
      const first = FIELD_ORDER.find((key) => found[key] !== undefined);
      if (first !== undefined) document.getElementById(FIELD_IDS[first] ?? "")?.focus();
      return;
    }
    busy.current = true;
    setSaving(true);
    setServerError(null);
    // After a successful save the form stays locked ("Saving…") until the page changes, so a late second click does nothing.
    let leaving = false;
    try {
      if (existing !== undefined) {
        const patch = changedFields(values, existing);
        if (Object.keys(patch).length > 0) await patchSupplier(existing.id, patch);
      } else {
        if (companyId === null) throw new Error("Book Buddha is still loading your company. Try again in a moment.");
        if (!skipDuplicateCheck) {
          if (list === undefined) throw new Error("Book Buddha is still loading your suppliers. Try again in a moment.");
          const matches = findLikelyDuplicates(list, values.name, values.gstin);
          if (matches.length > 0) {
            setDuplicates(matches);
            return;
          }
        }
        await createSupplier({ companyId, ...filledFields(values) });
      }
      leaving = true;
      await qc.invalidateQueries({ queryKey: ["suppliers"] });
      back();
    } catch (e) {
      leaving = false;
      setServerError(messageOf(e));
    } finally {
      if (!leaving) {
        busy.current = false;
        setSaving(false);
      }
    }
  };

  const onSubmit = (event: FormEvent): void => {
    event.preventDefault();
    void save(false);
  };

  const [activating, setActivating] = useState(false);
  const markActive = async (): Promise<void> => {
    if (existing === undefined) return;
    setActivating(true);
    setServerError(null);
    try {
      await setSupplierActive(existing.id, true);
      await qc.invalidateQueries({ queryKey: ["suppliers"] });
    } catch (e) {
      setServerError(messageOf(e));
    } finally {
      setActivating(false);
    }
  };

  const err = (key: FieldKey): string | undefined => errors[key];

  return (
    <form onSubmit={onSubmit} noValidate className="flex max-w-[760px] min-w-0 flex-col gap-ds-6">
      <h1 className="text-h1">{existing !== undefined ? existing.name : "New supplier"}</h1>

      {existing !== undefined && !existing.active && (
        <div role="status" className="flex flex-wrap items-center gap-ds-3 rounded-md border border-border bg-surface-sunken px-ds-4 py-ds-3 text-body">
          <span>This supplier is inactive.</span>
          <Button type="button" variant="outline" size="sm" onClick={() => void markActive()} disabled={activating}>
            {activating ? "Working…" : "Mark active"}
          </Button>
        </div>
      )}

      <Section title="Basics">
        <TextField id="supplier-name" label="Name" required value={values.name} onChange={(v) => set("name", v)} error={err("name")} />
        <Field>
          <FieldLabel htmlFor="supplier-classification">Classification</FieldLabel>
          <Select
            id="supplier-classification"
            value={values.classification}
            onChange={(e) => set("classification", e.target.value)}
          >
            <option value="">Not set</option>
            {CUSTOMER_CLASSIFICATIONS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
        </Field>
      </Section>

      <Section title="Contact">
        <TextField id="supplier-email" label="Email" type="email" value={values.email} onChange={(v) => set("email", v)} error={err("email")} />
        <TextField id="supplier-phone" label="Phone" value={values.phone} onChange={(v) => set("phone", v)} />
        <TextField id="supplier-phone2" label="Second phone" value={values.phone2} onChange={(v) => set("phone2", v)} />
        <TextField id="supplier-website" label="Website" value={values.website} onChange={(v) => set("website", v)} />
      </Section>

      <Section title="Tax">
        <TextField id="supplier-gstin" label="GSTIN" value={values.gstin} onChange={(v) => set("gstin", v)} />
      </Section>

      <Section title="Addresses">
        <Field>
          <FieldLabel htmlFor="supplier-billing">Billing address</FieldLabel>
          <Textarea id="supplier-billing" rows={3} value={values.billingAddress} onChange={(e) => set("billingAddress", e.target.value)} />
        </Field>
        <Field>
          <div className="flex items-center justify-between gap-ds-3">
            <FieldLabel htmlFor="supplier-shipping">Shipping address</FieldLabel>
            <Button type="button" variant="outline" size="sm" onClick={() => set("shippingAddress", values.billingAddress)}>
              Copy billing address
            </Button>
          </div>
          <Textarea id="supplier-shipping" rows={3} value={values.shippingAddress} onChange={(e) => set("shippingAddress", e.target.value)} />
        </Field>
      </Section>

      <Section title="Notes">
        <Field>
          <FieldLabel htmlFor="supplier-notes">Internal notes</FieldLabel>
          <Textarea id="supplier-notes" rows={3} value={values.internalNotes} onChange={(e) => set("internalNotes", e.target.value)} />
          <FieldDescription>For your own use. These are never printed.</FieldDescription>
        </Field>
      </Section>

      {duplicates !== null && (
        <section
          role="region"
          aria-label="Possible duplicates"
          className="flex flex-col gap-ds-3 rounded-md border border-warning bg-warning-tint px-ds-4 py-ds-4 text-body"
        >
          <p className="text-body-medium">
            {duplicates.length === 1 ? "A supplier like this already exists:" : "Suppliers like this already exist:"}
          </p>
          <ul className="flex flex-col gap-1">
            {duplicates.map((d) => (
              <li key={d.id}>{d.gstin !== null && d.gstin !== "" ? `${d.name} · ${d.gstin}` : d.name}</li>
            ))}
          </ul>
          <div className="flex gap-ds-2">
            <Button type="button" onClick={() => void save(true)} disabled={saving}>
              Save anyway
            </Button>
            <Button type="button" variant="outline" onClick={() => setDuplicates(null)} disabled={saving}>
              Cancel
            </Button>
          </div>
        </section>
      )}

      {serverError !== null && <FieldError>{serverError}</FieldError>}

      <div className="flex items-center gap-ds-3">
        <Button type="submit" disabled={saving}>
          {saving ? "Saving…" : "Save"}
        </Button>
        <Button type="button" variant="outline" onClick={back} disabled={saving}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/** `/suppliers/new` and `/suppliers/:id/edit`. Editing finds the supplier in the loaded list (there is no single-supplier route). */
export function SupplierFormPage(): ReactElement {
  const { id } = useParams();
  const { companyId } = useCurrentBusiness();
  const suppliers = useSuppliers(companyId);

  if (id === undefined) return <SupplierForm existing={undefined} list={suppliers.data} />;

  if (companyId === null || suppliers.isPending) {
    return (
      <p role="status" className="text-body text-text-muted">
        Loading supplier…
      </p>
    );
  }
  if (suppliers.isError && suppliers.data === undefined) {
    return (
      <div role="alert" className="flex flex-col items-start gap-ds-3">
        <h1 className="text-h1">Couldn't load this supplier</h1>
        <p className="text-body text-text-muted">Check that the app is still running on this computer, then try again.</p>
        <Button type="button" variant="outline" onClick={() => void suppliers.refetch()}>
          Try again
        </Button>
      </div>
    );
  }
  const existing = suppliers.data?.find((c) => c.id === id);
  if (existing === undefined) {
    return (
      <div className="flex flex-col items-start gap-ds-3">
        <h1 className="text-h1">Supplier not found</h1>
        <p className="text-body text-text-muted">This supplier may not exist any more.</p>
        <Button asChild variant="outline">
          <Link to="/suppliers">Back to suppliers</Link>
        </Button>
      </div>
    );
  }
  return <SupplierForm key={existing.id} existing={existing} list={suppliers.data} />;
}

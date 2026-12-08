import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type FormEvent, type ReactElement } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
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
import { InactiveBanner, initialSameShip, PanelMessage, PartyFields, PartyPanel, Row, shippingToSend, TextField } from "../customers/PanelParts.js";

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
  const [sameShip, setSameShip] = useState(() => initialSameShip(existing));
  const initial = useRef(values).current;
  const dirty = (Object.keys(values) as FieldKey[]).some((k) => values[k] !== initial[k]);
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
    // Ticked "Shipping address same as billing" sends the billing text as the shipping text.
    const toSend: Values = { ...values, shippingAddress: shippingToSend(sameShip, values, existing) };
    busy.current = true;
    setSaving(true);
    setServerError(null);
    // After a successful save the form stays locked ("Saving…") until the page changes, so a late second click does nothing.
    let leaving = false;
    try {
      if (existing !== undefined) {
        const patch = changedFields(toSend, existing);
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
        await createSupplier({ companyId, ...filledFields(toSend) });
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

  const notices = (
    <>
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
    </>
  );

  return (
    <PartyPanel
      title={existing !== undefined ? existing.name : "New supplier"}
      dirty={dirty}
      saving={saving}
      onClose={back}
      onSubmit={onSubmit}
      banner={
        existing !== undefined && !existing.active ? (
          <InactiveBanner what="supplier" busy={activating} onMarkActive={() => void markActive()} />
        ) : undefined
      }
      notices={notices}
    >
      <div className="flex flex-col gap-ds-6">
        <TextField id="supplier-name" label="Name" required value={values.name} onChange={(v) => set("name", v)} error={err("name")} />
        <Row>
          <Field>
            <FieldLabel htmlFor="supplier-classification">Classification</FieldLabel>
            <Select id="supplier-classification" value={values.classification} onChange={(e) => set("classification", e.target.value)}>
              <option value="">Not set</option>
              {CUSTOMER_CLASSIFICATIONS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </Field>
        </Row>
        <PartyFields
          prefix="supplier"
          values={values}
          set={set}
          emailError={err("email")}
          billingLabel="Billing address"
          shippingLabel="Shipping address"
          sameShipLabel="Shipping address same as billing address"
          sameShip={sameShip}
          onSameShip={setSameShip}
        />
      </div>
    </PartyPanel>
  );
}

/** `/suppliers/new` and `/suppliers/:id/edit`. Editing finds the supplier in the loaded list (there is no single-supplier route). */
export function SupplierFormPage(): ReactElement {
  const { id } = useParams();
  const { companyId } = useCurrentBusiness();
  const suppliers = useSuppliers(companyId);

  const navigate = useNavigate();
  const close = (): void => void navigate("/suppliers");

  if (id === undefined) return <SupplierForm existing={undefined} list={suppliers.data} />;

  if (companyId === null || suppliers.isPending) {
    return (
      <PanelMessage title="Supplier" onClose={close}>
        <p role="status" className="text-body text-text-muted">
          Loading supplier…
        </p>
      </PanelMessage>
    );
  }
  if (suppliers.isError && suppliers.data === undefined) {
    return (
      <PanelMessage title="Couldn't load this supplier" onClose={close}>
        <p role="alert" className="text-body text-text-muted">
          Check that the app is still running on this computer, then try again.
        </p>
        <Button type="button" variant="outline" onClick={() => void suppliers.refetch()}>
          Try again
        </Button>
      </PanelMessage>
    );
  }
  const existing = suppliers.data?.find((c) => c.id === id);
  if (existing === undefined) {
    return (
      <PanelMessage title="Supplier not found" onClose={close}>
        <p className="text-body text-text-muted">This supplier may not exist any more.</p>
        <Button asChild variant="outline">
          <Link to="/suppliers">Back to suppliers</Link>
        </Button>
      </PanelMessage>
    );
  }
  return <SupplierForm key={existing.id} existing={existing} list={suppliers.data} />;
}

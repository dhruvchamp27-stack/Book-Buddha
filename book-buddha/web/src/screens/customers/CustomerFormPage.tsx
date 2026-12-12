import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type FormEvent, type ReactElement } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { useCurrentBusiness } from "../../app/BusinessSwitcher.js";
import { ReceivePaymentPanel } from "../payments/receive/ReceivePaymentPanel.js";
import { WhichInvoiceDialog } from "../payments/receive/WhichInvoiceDialog.js";
import {
  createCustomer,
  CUSTOMER_CLASSIFICATIONS,
  CUSTOMER_NUMBERING_CATEGORIES,
  findDuplicates,
  messageOf,
  numberingCategoryLabel,
  patchCustomer,
  setCustomerActive,
  useCustomers,
  type CustomerRow,
} from "./api.js";
import { InactiveBanner, initialSameShip, PanelMessage, PartyFields, PartyPanel, Row, shippingToSend, TextField } from "./PanelParts.js";

type FieldKey =
  | "name"
  | "classification"
  | "numberingCategory"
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

/** Fields sent to the server as they are typed (numberingCategory is create-only and handled apart). */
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
const FIELD_ORDER: FieldKey[] = ["name", "classification", "numberingCategory", "email"];
const FIELD_IDS: Partial<Record<FieldKey, string>> = {
  name: "customer-name",
  classification: "customer-classification",
  numberingCategory: "customer-numbering",
  email: "customer-email",
};

function initialValues(existing: CustomerRow | undefined): Values {
  const v = (x: string | null | undefined): string => x ?? "";
  return {
    name: v(existing?.name),
    classification: v(existing?.classification),
    numberingCategory: "",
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

function validate(values: Values, existing: CustomerRow | undefined): Errors {
  const errors: Errors = {};
  if (values.name.trim() === "") errors.name = "Enter the customer's name.";
  // An older customer saved without a classification may stay that way until someone picks one.
  if (values.classification === "" && (existing === undefined || existing.classification !== null)) {
    errors.classification = "Choose a classification.";
  }
  if (existing === undefined && values.numberingCategory === "") errors.numberingCategory = "Choose a numbering category.";
  const email = values.email.trim();
  if (email !== "" && !EMAIL_SHAPE.test(email)) errors.email = "Enter a valid email address, like name@example.com.";
  return errors;
}

/** Only the fields that changed. A cleared optional field goes as null. */
function changedFields(values: Values, existing: CustomerRow): Record<string, string | null> {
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
  if (values.numberingCategory !== "") body.numberingCategory = values.numberingCategory;
  return body;
}

/**
 * The customer form body (same fields, checks and save as the `/customers/new` page).
 * `onSaved` and `onClose` are for use inside another screen, such as the invoice editor's "+ New customer":
 * saving then calls `onSaved(id)` and closing calls `onClose()`, instead of going back to the customer list.
 */
export function CustomerForm({
  existing,
  onSaved,
  onClose,
}: {
  existing: CustomerRow | undefined;
  onSaved?: (id: string) => void;
  onClose?: () => void;
}): ReactElement {
  const { companyId } = useCurrentBusiness();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const editing = existing !== undefined;

  const [values, setValues] = useState<Values>(() => initialValues(existing));
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [duplicates, setDuplicates] = useState<CustomerRow[] | null>(null);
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

  const back = (): void => (onClose !== undefined ? onClose() : void navigate("/customers"));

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
    // Ticked "Ship to same as Bill to" sends the Bill to text as the Ship to text.
    const toSend: Values = { ...values, shippingAddress: shippingToSend(sameShip, values, existing) };
    busy.current = true;
    setSaving(true);
    setServerError(null);
    // After a successful save the form stays locked ("Saving…") until the page changes, so a late second click does nothing.
    let leaving = false;
    try {
      let savedId = existing?.id ?? "";
      if (existing !== undefined) {
        const patch = changedFields(toSend, existing);
        if (Object.keys(patch).length > 0) await patchCustomer(existing.id, patch);
      } else {
        if (companyId === null) throw new Error("Book Buddha is still loading your company. Try again in a moment.");
        if (!skipDuplicateCheck) {
          const query = filledFields(toSend);
          const matches = await findDuplicates(companyId, {
            ...(query.name !== undefined ? { name: query.name } : {}),
            ...(query.phone !== undefined ? { phone: query.phone } : {}),
            ...(query.email !== undefined ? { email: query.email } : {}),
            ...(query.gstin !== undefined ? { gstin: query.gstin } : {}),
          });
          if (matches.length > 0) {
            setDuplicates(matches);
            return;
          }
        }
        savedId = (await createCustomer({ companyId, ...filledFields(toSend) })).id;
      }
      leaving = true;
      await qc.invalidateQueries({ queryKey: ["customers"] });
      if (onSaved !== undefined) onSaved(savedId);
      else back();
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

  const [choosing, setChoosing] = useState(false);
  const [receiveFor, setReceiveFor] = useState<string | null>(null);
  const [activating, setActivating] = useState(false);
  const markActive = async (): Promise<void> => {
    if (existing === undefined) return;
    setActivating(true);
    setServerError(null);
    try {
      await setCustomerActive(existing.id, true);
      await qc.invalidateQueries({ queryKey: ["customers"] });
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
            {duplicates.length === 1 ? "A customer like this already exists:" : "Customers like this already exist:"}
          </p>
          <ul className="flex flex-col gap-1">
            {duplicates.map((d) => (
              <li key={d.id}>{`${d.customerNumber ?? "No number"} · ${d.name}`}</li>
            ))}
          </ul>
          <div className="flex gap-ds-2">
            <Button type="button" onClick={() => void save(true)} disabled={saving}>
              Save anyway
            </Button>
            <Button type="button" variant="outline" onClick={() => setDuplicates(null)} disabled={saving}>
              Change details
            </Button>
          </div>
        </section>
      )}
      {serverError !== null && <FieldError>{serverError}</FieldError>}
    </>
  );

  return (
    <>
    <PartyPanel
      title={existing !== undefined ? existing.name : "New customer"}
      dirty={dirty}
      saving={saving}
      onClose={back}
      onSubmit={onSubmit}
      banner={
        existing === undefined ? undefined : (
          <>
            {!existing.active && <InactiveBanner what="customer" busy={activating} onMarkActive={() => void markActive()} />}
            <div>
              <Button type="button" variant="outline" size="sm" onClick={() => setChoosing(true)}>
                Receive payment
              </Button>
            </div>
          </>
        )
      }
      notices={notices}
    >
      <div className="flex flex-col gap-ds-6">
        <TextField id="customer-name" label="Name" required value={values.name} onChange={(v) => set("name", v)} error={err("name")} />
        <Row>
          <Field data-invalid={err("classification") !== undefined}>
            <FieldLabel htmlFor="customer-classification">
              Classification<span aria-hidden="true">*</span>
            </FieldLabel>
            <Select
              id="customer-classification"
              value={values.classification}
              onChange={(e) => set("classification", e.target.value)}
              aria-invalid={err("classification") !== undefined}
              aria-describedby={err("classification") !== undefined ? "customer-classification-error" : undefined}
            >
              <option value="">Select…</option>
              {CUSTOMER_CLASSIFICATIONS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
            {err("classification") !== undefined && <FieldError id="customer-classification-error">{err("classification")}</FieldError>}
          </Field>
          {existing !== undefined ? (
            <TextField
              id="customer-number"
              label="Customer No."
              readOnly
              value={existing.customerNumber ?? "—"}
              onChange={() => undefined}
              hint="Given by Book Buddha. It cannot be changed."
            />
          ) : (
            <Field data-invalid={err("numberingCategory") !== undefined}>
              <FieldLabel htmlFor="customer-numbering">
                Numbering category<span aria-hidden="true">*</span>
              </FieldLabel>
              <Select
                id="customer-numbering"
                value={values.numberingCategory}
                onChange={(e) => set("numberingCategory", e.target.value)}
                aria-invalid={err("numberingCategory") !== undefined}
                aria-describedby={err("numberingCategory") !== undefined ? "customer-numbering-error" : "customer-numbering-hint"}
              >
                <option value="">Select…</option>
                {CUSTOMER_NUMBERING_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {numberingCategoryLabel(c)}
                  </option>
                ))}
              </Select>
              <FieldDescription id="customer-numbering-hint">
                Sets the start of the customer number, for example SCH0001. It cannot be changed later.
              </FieldDescription>
              {err("numberingCategory") !== undefined && <FieldError id="customer-numbering-error">{err("numberingCategory")}</FieldError>}
            </Field>
          )}
        </Row>
        <PartyFields
          prefix="customer"
          values={values}
          set={set}
          emailError={err("email")}
          billingLabel="Bill to"
          shippingLabel="Ship to"
          sameShipLabel="Ship to same as Bill to"
          sameShip={sameShip}
          onSameShip={setSameShip}
        />
      </div>
    </PartyPanel>
    {existing !== undefined && (
      <>
        <WhichInvoiceDialog
          customerId={existing.id}
          customerName={existing.name}
          open={choosing}
          onOpenChange={setChoosing}
          onPick={(invoiceId) => {
            setChoosing(false);
            setReceiveFor(invoiceId);
          }}
        />
        <ReceivePaymentPanel invoiceId={receiveFor ?? ""} open={receiveFor !== null} onOpenChange={(open) => !open && setReceiveFor(null)} />
      </>
    )}
    </>
  );
}

/** `/customers/new` and `/customers/:id/edit`. Editing finds the customer in the loaded list (there is no single-customer route yet). */
export function CustomerFormPage(): ReactElement {
  const { id } = useParams();
  const { companyId } = useCurrentBusiness();
  const customers = useCustomers(companyId);

  const navigate = useNavigate();
  const close = (): void => void navigate("/customers");

  if (id === undefined) return <CustomerForm existing={undefined} />;

  if (companyId === null || customers.isPending) {
    return (
      <PanelMessage title="Customer" onClose={close}>
        <p role="status" className="text-body text-text-muted">
          Loading customer…
        </p>
      </PanelMessage>
    );
  }
  if (customers.isError && customers.data === undefined) {
    return (
      <PanelMessage title="Couldn't load this customer" onClose={close}>
        <p role="alert" className="text-body text-text-muted">
          Check that the app is still running on this computer, then try again.
        </p>
        <Button type="button" variant="outline" onClick={() => void customers.refetch()}>
          Try again
        </Button>
      </PanelMessage>
    );
  }
  const existing = customers.data?.find((c) => c.id === id);
  if (existing === undefined) {
    return (
      <PanelMessage title="Customer not found" onClose={close}>
        <p className="text-body text-text-muted">This customer may have been deleted.</p>
        <Button asChild variant="outline">
          <Link to="/customers">Back to customers</Link>
        </Button>
      </PanelMessage>
    );
  }
  return <CustomerForm key={existing.id} existing={existing} />;
}

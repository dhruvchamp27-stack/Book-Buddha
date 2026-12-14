import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type FormEvent, type ReactElement, type ReactNode } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { AMOUNT_ERROR, AmountBox } from "@/components/ui/amount-box";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { FOCUS_RING, useCurrentBusiness } from "../../app/BusinessSwitcher.js";
import { formatRupees, parseRupees } from "../../lib/format.js";
import { DatedPrices } from "./DatedPrices.js";
import { Chip, NotTrackedPanel, PANEL, StockSummary } from "./StockSummary.js";
import {
  createItem,
  DEFAULT_UNIT,
  FREQUENCY_OPTIONS,
  findBarcodeDuplicates,
  findSameName,
  ITEM_QUERY_KEYS,
  messageOf,
  patchItem,
  setItemActive,
  useItems,
  type ItemRow,
  type IssueFrequency,
  type ItemWarning,
} from "./api.js";

type FieldKey = "name" | "unit" | "description" | "sellingPrice" | "costPrice" | "mrp" | "barcode" | "reorder";
type Values = Record<FieldKey, string> & { trackStock: boolean; issueFrequency: IssueFrequency | "" };
type Errors = Partial<Record<FieldKey, string>>;

/** Top-to-bottom order of the checked fields, and the id of each one's input. */
const FIELD_ORDER: FieldKey[] = ["name", "unit", "sellingPrice", "costPrice", "mrp", "reorder"];
const FIELD_IDS: Partial<Record<FieldKey, string>> = {
  name: "item-name",
  unit: "item-unit",
  sellingPrice: "item-selling-price",
  costPrice: "item-cost-price",
  mrp: "item-mrp",
  reorder: "item-reorder",
};

const WHOLE_NUMBER = /^\d+$/;

/** Integer paise -> the text a person would type ("1050" -> "10.50", "123450" -> "1,234.50"). */
function paiseToInput(paise: number | null | undefined): string {
  if (paise === null || paise === undefined || !Number.isSafeInteger(paise)) return "";
  return formatRupees(paise);
}

function initialValues(existing: ItemRow | undefined): Values {
  return {
    name: existing?.name ?? "",
    unit: existing?.unit ?? DEFAULT_UNIT,
    description: existing?.description ?? "",
    sellingPrice: paiseToInput(existing?.sellingPricePaise),
    costPrice: paiseToInput(existing?.costPricePaise),
    mrp: paiseToInput(existing?.mrpPaise),
    barcode: existing?.barcode ?? "",
    reorder: existing?.reorderThreshold === null || existing?.reorderThreshold === undefined ? "" : String(existing.reorderThreshold),
    trackStock: existing?.trackStock ?? true,
    issueFrequency: existing?.issueFrequency ?? "",
  };
}

function validate(values: Values): Errors {
  const errors: Errors = {};
  if (values.name.trim() === "") errors.name = "Enter the item's name.";
  if (values.unit.trim() === "") errors.unit = "Enter a unit, for example each.";
  for (const key of ["sellingPrice", "costPrice", "mrp"] as const) {
    if (values[key].trim() !== "" && parseRupees(values[key]) === null) errors[key] = AMOUNT_ERROR;
  }
  const reorder = values.reorder.trim();
  if (reorder !== "" && (!WHOLE_NUMBER.test(reorder) || !Number.isSafeInteger(Number(reorder)))) {
    errors.reorder = "Enter a whole number, like 5, or leave it blank.";
  }
  return errors;
}

/** Optional text: blank means "not set". The barcode is sent exactly as typed (the server tidies it). */
const optionalText = (text: string): string | null => (text.trim() === "" ? null : text);

/** Create body: only what was filled in. Call after validate(), so every filled price parses. */
function createBody(companyId: string, values: Values): Record<string, unknown> {
  const body: Record<string, unknown> = { companyId, name: values.name.trim(), unit: values.unit.trim() };
  if (values.trackStock) body.trackStock = true;
  const description = values.description.trim();
  if (description !== "") body.description = description;
  const prices = [
    ["sellingPricePaise", values.sellingPrice],
    ["costPricePaise", values.costPrice],
    ["mrpPaise", values.mrp],
  ] as const;
  for (const [key, text] of prices) if (text.trim() !== "") body[key] = parseRupees(text);
  const barcode = optionalText(values.barcode);
  if (barcode !== null) body.barcode = barcode;
  if (values.reorder.trim() !== "") body.reorderThreshold = Number(values.reorder.trim());
  if (values.issueFrequency !== "") body.issueFrequency = values.issueFrequency;
  return body;
}

/** Edit body: only the fields that changed. A cleared optional field goes as null. trackStock is never sent. */
function changedFields(values: Values, existing: ItemRow): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  if (values.name.trim() !== existing.name) patch.name = values.name.trim();
  if (values.unit.trim() !== existing.unit) patch.unit = values.unit.trim();
  const description = values.description.trim();
  if (description !== (existing.description ?? "")) patch.description = description === "" ? null : description;
  const prices = [
    ["sellingPricePaise", values.sellingPrice, existing.sellingPricePaise],
    ["costPricePaise", values.costPrice, existing.costPricePaise],
    ["mrpPaise", values.mrp, existing.mrpPaise],
  ] as const;
  for (const [key, text, before] of prices) {
    const next = text.trim() === "" ? null : parseRupees(text);
    if (next !== before) patch[key] = next;
  }
  if (values.barcode !== (existing.barcode ?? "")) patch.barcode = optionalText(values.barcode);
  const reorder = values.reorder.trim() === "" ? null : Number(values.reorder.trim());
  if (reorder !== existing.reorderThreshold) patch.reorderThreshold = reorder;
  const frequency = values.issueFrequency === "" ? null : values.issueFrequency;
  if (frequency !== (existing.issueFrequency ?? null)) patch.issueFrequency = frequency;
  return patch;
}

function TextField(props: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  error?: string | undefined;
  required?: boolean;
  inputMode?: "decimal" | "numeric";
  hint?: string;
  /** Width class of the whole field (the box fits its content); default fills its cell. */
  width?: string;
  /** Shown inside the box on the left (the rupee sign). */
  prefix?: string;
  /** Shown inside the box on the right (the unit). */
  suffix?: string;
  /** Right-aligned digits for amounts and counts. */
  numeric?: boolean;
}): ReactElement {
  const errorId = `${props.id}-error`;
  const inputClass = [
    props.numeric === true ? "text-right tabular-nums" : "",
    props.prefix !== undefined ? "pl-7" : "",
    props.suffix !== undefined ? "pr-14" : "",
  ].join(" ");
  return (
    <div className={`min-w-0 ${props.width ?? "w-full"}`}>
      <Field data-invalid={props.error !== undefined} className="gap-1.5">
        <FieldLabel htmlFor={props.id}>
          {props.label}
          {props.required === true && <span aria-hidden="true">*</span>}
        </FieldLabel>
        <div className="relative">
          {props.prefix !== undefined && (
            <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-body text-text-muted">
              {props.prefix}
            </span>
          )}
          <Input
            id={props.id}
            type="text"
            inputMode={props.inputMode}
            value={props.value}
            onChange={(e) => props.onChange(e.target.value)}
            onBlur={props.onBlur}
            aria-invalid={props.error !== undefined}
            aria-describedby={props.error !== undefined ? errorId : undefined}
            className={inputClass}
          />
          {props.suffix !== undefined && (
            <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-3 flex max-w-12 items-center truncate text-small text-text-muted">
              {props.suffix}
            </span>
          )}
        </div>
        {/* Helper lines keep a line of height so the form does not jump when an error appears. */}
        <div className="min-h-5">
          {props.error !== undefined ? (
            <FieldError id={errorId}>{props.error}</FieldError>
          ) : (
            props.hint !== undefined && <FieldDescription>{props.hint}</FieldDescription>
          )}
        </div>
      </Field>
    </div>
  );
}

function Section({ title, first, children }: { title: string; first?: boolean; children: ReactNode }): ReactElement {
  return (
    <FieldSet className={first === true ? "" : "border-t border-border pt-ds-6"}>
      <FieldLegend className="mb-ds-4 text-h2">{title}</FieldLegend>
      <FieldGroup className="gap-ds-4">{children}</FieldGroup>
    </FieldSet>
  );
}

interface Duplicates {
  names: ItemRow[];
  barcodes: ItemRow[];
  addAnother: boolean;
}

/** Page-to-page note: what the server said after a save that moved to the saved item's page. */
interface LocationNotices {
  notices?: string[];
}

/**
 * `list` is the loaded item list; names are compared against it, barcodes are checked on the server.
 * `embedded` is for a new item made from inside another screen (the invoice editor's "+ New item"):
 * the same fields, checks and save, but no page header, and a save calls `onSaved(id)` instead of leaving the page.
 */
export function ItemForm({
  existing,
  list,
  initialNotices,
  embedded,
}: {
  existing: ItemRow | undefined;
  list: readonly ItemRow[] | undefined;
  initialNotices: string[];
  embedded?: { onSaved: (id: string) => void; onCancel: () => void };
}): ReactElement {
  const { companyId } = useCurrentBusiness();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [values, setValues] = useState<Values>(() => initialValues(existing));
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [duplicates, setDuplicates] = useState<Duplicates | null>(null);
  const [notices, setNotices] = useState<string[]>(initialNotices);
  // Set at once (not on the next render) so a fast double click cannot start two saves.
  const busy = useRef(false);

  const set = (key: FieldKey, value: string): void => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => (prev[key] === undefined ? prev : { ...prev, [key]: undefined }));
    // The warning was about what was typed before; a changed form is checked again on Save.
    setDuplicates(null);
  };

  const back = (): void => void navigate("/items");

  const refreshAll = async (): Promise<void> => {
    await Promise.all(ITEM_QUERY_KEYS.map((queryKey) => qc.invalidateQueries({ queryKey })));
  };

  const save = async (skipDuplicateCheck: boolean, addAnother: boolean): Promise<void> => {
    if (busy.current) return;
    const found = validate(values);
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
    // After a successful save that leaves the page the form stays locked ("Saving…") until the page changes, so a late second click does nothing.
    let leaving = false;
    try {
      if (companyId === null) throw new Error("Book Buddha is still loading your company. Try again in a moment.");
      if (!skipDuplicateCheck) {
        if (list === undefined) throw new Error("Book Buddha is still loading your items. Try again in a moment.");
        const nameChanged = existing === undefined || values.name.trim().toLowerCase() !== existing.name.trim().toLowerCase();
        const barcodeChanged = existing === undefined || values.barcode !== (existing.barcode ?? "");
        const names = nameChanged ? findSameName(list, values.name, existing?.id) : [];
        const barcodes =
          barcodeChanged && values.barcode.trim() !== ""
            ? [...(await findBarcodeDuplicates(companyId, values.barcode, existing?.id))]
            : [];
        if (names.length > 0 || barcodes.length > 0) {
          setDuplicates({ names, barcodes, addAnother });
          return;
        }
      }

      // Exactly one write per save. Whatever comes back, the item is saved: a warning is shown, never retried.
      let savedId: string;
      let warnings: ItemWarning[];
      if (existing !== undefined) {
        const patch = changedFields(values, existing);
        const result = Object.keys(patch).length > 0 ? await patchItem(existing.id, patch) : undefined;
        savedId = existing.id;
        warnings = result?.warnings ?? [];
      } else {
        const result = await createItem(createBody(companyId, values));
        savedId = result.id;
        warnings = result.warnings ?? [];
      }

      await refreshAll();
      if (embedded !== undefined) {
        // Made from inside another screen: tell it which item was saved; anything the server said is shown as a note.
        leaving = true;
        for (const w of warnings) toast.info(w.message);
        embedded.onSaved(savedId);
        return;
      }
      if (existing !== undefined) toast.success("Saved.");
      // What the server stored (a valid ISBN-10 is kept as its 13-digit form).
      const stored = qc.getQueryData<ItemRow[]>(["items", companyId])?.find((i) => i.id === savedId);
      const typedBarcode = values.barcode.trim();
      const barcodeChanged = stored !== undefined && typedBarcode !== "" && stored.barcode !== typedBarcode;

      const messages: string[] = [`Saved “${stored?.name ?? values.name.trim()}”.`];
      if (barcodeChanged && stored?.barcode != null) messages.push(`The barcode was saved as ${stored.barcode}.`);
      for (const w of warnings) messages.push(w.message);

      if (messages.length > 1) {
        // Something to tell the person: stay on the saved item (or a fresh form) and show it.
        if (addAnother) {
          setValues(initialValues(undefined));
          setNotices(messages);
          document.getElementById("item-name")?.focus();
        } else if (existing === undefined) {
          leaving = true;
          void navigate(`/items/${encodeURIComponent(savedId)}`, { replace: true, state: { notices: messages } satisfies LocationNotices });
        } else {
          setValues(initialValues(stored ?? existing));
          setNotices(messages);
        }
      } else if (addAnother) {
        setValues(initialValues(undefined));
        setNotices(messages);
        document.getElementById("item-name")?.focus();
      } else {
        leaving = true;
        back();
      }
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
    void save(false, false);
  };

  const [changingActive, setChangingActive] = useState(false);
  const [activeError, setActiveError] = useState<string | null>(null);
  const changeActive = async (active: boolean): Promise<void> => {
    if (existing === undefined) return;
    setChangingActive(true);
    setActiveError(null);
    try {
      await setItemActive(existing.id, active);
      await refreshAll();
    } catch (e) {
      setActiveError(messageOf(e));
    } finally {
      setChangingActive(false);
    }
  };

  const err = (key: FieldKey): string | undefined => errors[key];
  // Blank is allowed (price not set); what is saved is always parseRupees of the text.
  const money = (key: "sellingPrice" | "costPrice" | "mrp", id: string, label: string): ReactElement => (
    <AmountBox id={id} label={label} value={values[key]} onChange={(v) => set(key, v)} error={err(key)} />
  );

  return (
    <form onSubmit={onSubmit} noValidate className="flex min-w-0 flex-col gap-ds-6">
      <header
        className={
          embedded !== undefined
            ? "flex flex-wrap items-center justify-end gap-ds-2"
            : "sticky top-0 z-20 -mx-ds-4 -mt-ds-6 flex flex-wrap items-center justify-between gap-x-ds-4 gap-y-ds-2 border-b border-border bg-bg px-ds-4 py-ds-3 md:-mx-ds-6 md:px-ds-6 xl:-mx-ds-8 xl:px-ds-8"
        }
      >
        {embedded === undefined && (
          <div className="flex min-w-0 flex-col gap-0.5">
            <Link to="/items" className={`w-fit rounded-sm text-small text-text-muted hover:text-text ${FOCUS_RING}`}>
              <span aria-hidden="true">‹ </span>Items &amp; stock
            </Link>
            <div className="flex min-w-0 flex-wrap items-center gap-ds-3">
              <h1 className="truncate text-h1">{existing !== undefined ? existing.name : "New item"}</h1>
              {existing !== undefined && (
                <>
                  {existing.active ? <Chip tone="success">Active</Chip> : <Chip tone="neutral" hollow>Inactive</Chip>}
                  {existing.trackStock ? <Chip tone="info">Tracked</Chip> : <Chip tone="neutral" hollow>Not tracked</Chip>}
                </>
              )}
            </div>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-ds-2">
          <Button type="button" variant="outline" onClick={embedded !== undefined ? embedded.onCancel : back} disabled={saving}>
            Cancel
          </Button>
          {existing === undefined && embedded === undefined && (
            <Button type="button" variant="outline" onClick={() => void save(false, true)} disabled={saving}>
              Save and add another
            </Button>
          )}
          <Button type="submit" disabled={saving} className="min-w-[96px]">
            {saving ? "Saving…" : "Save"}
          </Button>
        </div>
      </header>

      {(existing?.active === false || notices.length > 0 || duplicates !== null || serverError !== null) && (
        <div className="flex flex-col gap-ds-3">
          {existing !== undefined && !existing.active && (
            <div role="status" className="rounded-md border border-border bg-surface-sunken px-ds-4 py-ds-3 text-body">
              This item is inactive.
            </div>
          )}

          {notices.length > 0 && (
            <div role="status" aria-label="After saving" className="flex flex-col gap-1 rounded-md border border-border bg-surface-sunken px-ds-4 py-ds-3 text-body">
              {notices.map((n, i) => (
                <p key={i}>{n}</p>
              ))}
            </div>
          )}

          {duplicates !== null && (
            <section
              role="region"
              aria-label="Possible duplicates"
              className="flex flex-col gap-ds-3 rounded-md border border-warning bg-warning-tint px-ds-4 py-ds-4 text-body"
            >
              {duplicates.names.length > 0 && (
                <div className="flex flex-col gap-1">
                  <p className="text-body-medium">
                    {duplicates.names.length === 1 ? "An item with this name already exists:" : "Items with this name already exist:"}
                  </p>
                  <ul className="flex flex-col gap-1">
                    {duplicates.names.map((d) => (
                      <li key={d.id}>{d.barcode !== null ? `${d.name} · ${d.barcode}` : d.name}</li>
                    ))}
                  </ul>
                </div>
              )}
              {duplicates.barcodes.length > 0 && (
                <div className="flex flex-col gap-1">
                  <p className="text-body-medium">
                    {duplicates.barcodes.length === 1 ? "Another item already has this barcode:" : "Other items already have this barcode:"}
                  </p>
                  <ul className="flex flex-col gap-1">
                    {duplicates.barcodes.map((d) => (
                      <li key={d.id}>{d.barcode !== null ? `${d.name} · ${d.barcode}` : d.name}</li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="flex gap-ds-2">
                <Button type="button" onClick={() => void save(true, duplicates.addAnother)} disabled={saving}>
                  Save anyway
                </Button>
                <Button type="button" variant="outline" onClick={() => setDuplicates(null)} disabled={saving}>
                  Cancel
                </Button>
              </div>
            </section>
          )}

          {serverError !== null && <FieldError>{serverError}</FieldError>}
        </div>
      )}

      <div className={`grid min-w-0 items-start gap-ds-6 ${embedded === undefined ? "lg:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]" : ""}`}>
        <section aria-label="Item details" className={`${PANEL} flex min-w-0 flex-col gap-ds-6`}>
          <Section title="Basics" first>
            <div className="flex flex-wrap items-start gap-x-ds-4 gap-y-ds-4">
              <div className="min-w-[200px] flex-1">
                <TextField id="item-name" label="Name" required value={values.name} onChange={(v) => set("name", v)} error={err("name")} />
              </div>
              <TextField
                id="item-unit"
                label="Unit"
                required
                width="w-36"
                value={values.unit}
                onChange={(v) => set("unit", v)}
                error={err("unit")}
                hint="Like each, box or kg."
              />
            </div>
            <TextField
              id="item-barcode"
              label="Barcode / ISBN"
              width="w-[260px]"
              numeric
              value={values.barcode}
              onChange={(v) => set("barcode", v)}
              error={err("barcode")}
              hint="Optional. Spaces and hyphens are ignored."
            />
            <Field className="w-[200px] gap-1.5">
              <FieldLabel htmlFor="item-frequency">Issue frequency</FieldLabel>
              <Select
                id="item-frequency"
                value={values.issueFrequency}
                onChange={(e) => {
                  const next = e.target.value as IssueFrequency | "";
                  setValues((prev) => ({ ...prev, issueFrequency: next }));
                  setDuplicates(null);
                }}
              >
                {FREQUENCY_OPTIONS.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field className="gap-1.5">
              <FieldLabel htmlFor="item-description">Description</FieldLabel>
              <Textarea id="item-description" rows={3} value={values.description} onChange={(e) => set("description", e.target.value)} />
            </Field>
          </Section>

          <Section title="Prices">
            <div className="flex flex-wrap items-start gap-x-ds-4 gap-y-ds-4">
              {money("sellingPrice", "item-selling-price", "Selling price")}
              {money("mrp", "item-mrp", "MRP")}
              {money("costPrice", "item-cost-price", "Cost price")}
            </div>
            {existing !== undefined && embedded === undefined && <DatedPrices item={existing} />}
          </Section>

          <Section title="Stock">
            <Field className="gap-1.5">
              <div className="flex items-center gap-ds-3">
                <input
                  id="item-track-stock"
                  type="checkbox"
                  role="switch"
                  checked={values.trackStock}
                  disabled={existing !== undefined}
                  onChange={(e) => {
                    const on = e.target.checked;
                    setValues((prev) => ({ ...prev, trackStock: on }));
                  }}
                  aria-describedby="item-track-stock-hint"
                  className={`size-5 accent-primary ${FOCUS_RING}`}
                />
                <FieldLabel htmlFor="item-track-stock">Track stock</FieldLabel>
              </div>
              <FieldDescription id="item-track-stock-hint">
                Can't be changed later.
              </FieldDescription>
            </Field>
            <TextField
              id="item-reorder"
              label="Reorder level"
              inputMode="numeric"
              numeric
              width="w-[120px]"
              suffix={values.unit.trim()}
              value={values.reorder}
              onChange={(v) => set("reorder", v)}
              error={err("reorder")}
            />
          </Section>
        </section>

        {embedded === undefined && <aside className="flex min-w-0 flex-col gap-ds-4">
          {existing === undefined ? null : existing.trackStock ? <StockSummary item={existing} /> : <NotTrackedPanel />}

          {existing !== undefined && (
            <section aria-labelledby="item-record" className={PANEL}>
              <h2 id="item-record" className="mb-ds-3 text-h2">
                Item record
              </h2>
              <dl className="text-body">
                <div className="flex items-baseline justify-between gap-ds-3 border-b border-border py-ds-2">
                  <dt className="text-small text-text-muted">Barcode</dt>
                  <dd className="break-all text-right tabular-nums">{existing.barcode ?? "None"}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-ds-3 py-ds-2">
                  <dt className="text-small text-text-muted">Status</dt>
                  <dd>{existing.active ? "Active" : "Inactive"}</dd>
                </div>
              </dl>
              <Button type="button" variant="outline" size="sm" className="mt-ds-2" onClick={() => void changeActive(!existing.active)} disabled={changingActive}>
                {changingActive ? "Working…" : existing.active ? "Make inactive" : "Make active"}
              </Button>
              {activeError !== null && (
                <p role="alert" className="mt-ds-2 text-small text-danger">
                  {activeError}
                </p>
              )}
            </section>
          )}
        </aside>}
      </div>
    </form>
  );
}

/** `/items/new` and `/items/:id`. Editing finds the item in the loaded list (there is no single-item route). */
export function ItemFormPage(): ReactElement {
  const { id } = useParams();
  const { companyId } = useCurrentBusiness();
  const items = useItems(companyId);
  const location = useLocation();
  const carried = (location.state as LocationNotices | null)?.notices ?? [];

  if (id === undefined) return <ItemForm existing={undefined} list={items.data} initialNotices={carried} />;

  if (companyId === null || items.isPending) {
    return (
      <p role="status" className="text-body text-text-muted">
        Loading item…
      </p>
    );
  }
  if (items.isError && items.data === undefined) {
    return (
      <div role="alert" className="flex flex-col items-start gap-ds-3">
        <h1 className="text-h1">Couldn't load this item</h1>
        <p className="text-body text-text-muted">Check that the app is still running on this computer, then try again.</p>
        <Button type="button" variant="outline" onClick={() => void items.refetch()}>
          Try again
        </Button>
      </div>
    );
  }
  const existing = items.data?.find((i) => i.id === id);
  if (existing === undefined) {
    return (
      <div className="flex flex-col items-start gap-ds-3">
        <h1 className="text-h1">Item not found</h1>
        <p className="text-body text-text-muted">This item may not exist any more.</p>
        <Button asChild variant="outline">
          <Link to="/items">Back to items</Link>
        </Button>
      </div>
    );
  }
  return <ItemForm key={existing.id} existing={existing} list={items.data} initialNotices={carried} />;
}

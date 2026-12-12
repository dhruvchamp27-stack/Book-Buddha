import { useEffect, useState, type ReactElement } from "react";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { CustomerForm } from "../../customers/CustomerFormPage.js";
import type { CustomerOption } from "./editor-api.js";

const SEARCH_FROM = 10;
/** The value of the "+ New customer" choice. Never stored; it only opens the form. */
const NEW = "__new__";

/** After the form closes, put focus back on the list. Radix's own restore points at nothing here (the form was opened from code), so this runs after it. */
export function refocus(id: string): void {
  window.setTimeout(() => document.getElementById(id)?.focus(), 50);
}

/** Picks a customer. Inactive customers are hidden (the one already chosen stays visible). A search box shows when the list is long. */
export function PartyPicker(props: {
  id: string;
  customers: readonly CustomerOption[];
  value: string;
  onChange: (id: string) => void;
  disabled?: boolean;
  error?: string | undefined;
  note?: string | undefined;
  /** Who is being picked. Default "customer"; the bill editor passes "supplier". */
  noun?: "customer" | "supplier";
  /** Adds a first "+ New customer" choice that opens the customer form. Customers only. */
  allowNew?: boolean;
}): ReactElement {
  const noun = props.noun ?? "customer";
  const Noun = noun === "supplier" ? "Supplier" : "Customer";
  const [search, setSearch] = useState("");
  const canAdd = props.allowNew === true && noun === "customer";
  const [creating, setCreating] = useState(false);
  // The id just saved: chosen once the refreshed list has it.
  const [justAdded, setJustAdded] = useState<string | null>(null);
  const { customers, onChange } = props;
  useEffect(() => {
    if (justAdded !== null && customers.some((c) => c.id === justAdded)) {
      onChange(justAdded);
      setSearch("");
      setJustAdded(null);
    }
  }, [justAdded, customers, onChange]);
  const q = search.trim().toLowerCase();
  const options = props.customers.filter(
    (c) => (c.active || c.id === props.value) && (q === "" || c.name.toLowerCase().includes(q) || c.id === props.value),
  );
  const errorId = `${props.id}-error`;
  const noteId = `${props.id}-note`;
  const describedBy = [props.error !== undefined ? errorId : null, props.note !== undefined ? noteId : null].filter(Boolean).join(" ");
  return (
    <div className="flex min-w-[240px] flex-col gap-1">
      <label htmlFor={props.id} className="text-small text-text-muted">
        {Noun} <span aria-hidden="true" className="text-danger">*</span>
      </label>
      {props.customers.length > SEARCH_FROM && props.disabled !== true && (
        <Input aria-label={`Search ${noun}s`} placeholder={`Search ${noun}s`} value={search} onChange={(e) => setSearch(e.target.value)} />
      )}
      <Select
        id={props.id}
        value={props.value}
        disabled={props.disabled === true}
        required
        aria-required={true}
        aria-invalid={props.error !== undefined}
        aria-describedby={describedBy === "" ? undefined : describedBy}
        onChange={(e) => {
          // The select never stays on "+ New customer": it is still showing the previous choice (the value is ours).
          if (e.target.value === NEW) setCreating(true);
          else props.onChange(e.target.value);
        }}
      >
        {canAdd && <option value={NEW}>+ New customer</option>}
        <option value="">{`Choose a ${noun}`}</option>
        {options.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
            {c.active ? "" : " (inactive)"}
          </option>
        ))}
      </Select>
      {props.note !== undefined && (
        <p id={noteId} className="text-small text-text-muted">
          {props.note}
        </p>
      )}
      {props.error !== undefined && (
        <p id={errorId} className="text-small text-danger">
          {props.error}
        </p>
      )}
      {creating && (
        <CustomerForm
          existing={undefined}
          onClose={() => {
            setCreating(false);
            refocus(props.id);
          }}
          onSaved={(id) => {
            setCreating(false);
            refocus(props.id);
            setJustAdded(id);
          }}
        />
      )}
    </div>
  );
}

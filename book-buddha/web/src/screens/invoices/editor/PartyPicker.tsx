import { useState, type ReactElement } from "react";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { CustomerOption } from "./editor-api.js";

const SEARCH_FROM = 10;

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
}): ReactElement {
  const noun = props.noun ?? "customer";
  const Noun = noun === "supplier" ? "Supplier" : "Customer";
  const [search, setSearch] = useState("");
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
        onChange={(e) => props.onChange(e.target.value)}
      >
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
    </div>
  );
}

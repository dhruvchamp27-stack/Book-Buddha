import { Link } from "react-router";
import { useMemo, useState, type ReactElement } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { formatDate, formatRupees } from "../../lib/format.js";
import { useCustomers } from "../customers/api.js";
import { useSuppliers } from "../suppliers/api.js";
import {
  saveRecord,
  type OpeningCustomerBalance,
  type OpeningCustomerCredit,
  type OpeningSupplierBalance,
  type OpeningSupplierCredit,
  type RouteKey,
} from "./api.js";
import { AmountBox, checkAmount } from "@/components/ui/amount-box";
import { MONEY_BUTTON_WORDS, MoneyPanel } from "./MoneyPanel.js";
import { ReverseButton, SectionCard, StatusChip, TD, TDR, TH, THR } from "./fields.js";
import { useWriter } from "./writer.js";

/** One table row, in the server's own figures. */
interface ViewRow {
  id: string;
  partyId: string;
  asAt: string;
  amountPaise: number;
  usedPaise: number;
  leftPaise: number;
  reversed: boolean;
}

interface Party {
  id: string;
  name: string;
}

interface SectionProps {
  title: string;
  route: RouteKey;
  partyWord: "Customer" | "Supplier";
  partyField: "customerId" | "supplierId";
  usedHeader: string;
  rows: readonly ViewRow[];
  /** Everyone (names for the table). */
  parties: readonly Party[] | undefined;
  /** Active people only (what the picker offers). */
  pickable: readonly Party[] | undefined;
  partiesFailed: boolean;
  businessId: string;
  requireDate: () => string | null;
  emptyText: string;
  /** Accessible names, so the two sections on a tab are told apart. */
  amountLabel: string;
  addLabel: string;
  /** Where to add the first one, and what to call it ("supplier"). */
  newHref: string;
  /** "receive" / "pay" puts a money button on each open row (customer / supplier balances only). */
  money?: "receive" | "pay";
}

/** The money button for one row; the panel is mounted only while open, so each opening starts fresh. */
function MoneyCell({ direction, row, name }: { direction: "receive" | "pay"; row: ViewRow; name: string }): ReactElement | null {
  const [open, setOpen] = useState(false);
  if (row.reversed || row.leftPaise <= 0) return null;
  const label = direction === "receive" ? `Receive payment from ${name}` : `Pay ${name}`;
  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)} aria-label={label}>
        {MONEY_BUTTON_WORDS[direction]}
      </Button>
      {open && (
        <MoneyPanel key={row.id} direction={direction} target={{ id: row.id, partyName: name, leftPaise: row.leftPaise }} open={open} onOpenChange={setOpen} />
      )}
    </>
  );
}

function PartySection(p: SectionProps): ReactElement {
  const writer = useWriter();
  const [partyId, setPartyId] = useState("");
  const [amount, setAmount] = useState("");
  const [shown, setShown] = useState(false);
  const names = useMemo(() => new Map((p.parties ?? []).map((x) => [x.id, x.name])), [p.parties]);
  const noParties = p.parties !== undefined && p.parties.length === 0;
  const idBase = `op-${p.route}`;

  const checked = checkAmount(amount);
  const partyError = shown && partyId === "" ? `Pick a ${p.partyWord.toLowerCase()}.` : undefined;
  const amountError = shown && "error" in checked ? checked.error : undefined;

  const add = (): void => {
    setShown(true);
    if (partyId === "" || !("paise" in checked)) return;
    const asAt = p.requireDate();
    if (asAt === null) return;
    const body = { businessId: p.businessId, [p.partyField]: partyId, asAt, amountPaise: checked.paise };
    writer.run({
      send: (flags) => saveRecord(p.route, { ...body, ...flags }),
      onDone: () => {
        setPartyId("");
        setAmount("");
        setShown(false);
      },
      doneText: "Saved.",
    });
  };

  return (
    <SectionCard title={p.title}>
      {noParties ? (
        <p className="text-body text-text-muted">
          {`No ${p.partyWord.toLowerCase()}s yet. `}
          <Link to={p.newHref} className="text-primary underline">{`Add a ${p.partyWord.toLowerCase()}`}</Link>
        </p>
      ) : (
      <div className="flex flex-wrap items-start gap-ds-3">
        <div className="flex min-w-[220px] flex-1 flex-col gap-1">
          <label htmlFor={`${idBase}-party`} className="text-small text-text-muted">
            {p.partyWord}
          </label>
          <Select
            id={`${idBase}-party`}
            value={partyId}
            onChange={(e) => setPartyId(e.target.value)}
            aria-invalid={partyError !== undefined}
            disabled={p.parties === undefined}
          >
            <option value="">{p.parties === undefined ? (p.partiesFailed ? "Couldn't load the list" : "Loading…") : `Select a ${p.partyWord.toLowerCase()}…`}</option>
            {(p.pickable ?? []).map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </Select>
          {partyError !== undefined && <p className="text-small text-danger">{partyError}</p>}
        </div>
        <AmountBox id={`${idBase}-amount`} label="Amount" accessibleName={p.amountLabel} value={amount} onChange={setAmount} error={amountError} />
        <div className="flex flex-col gap-1">
          <span aria-hidden="true" className="text-small">&nbsp;</span>
          <Button type="button" onClick={add} disabled={writer.busy} aria-label={p.addLabel}>
            Add
          </Button>
        </div>
      </div>
      )}

      {p.rows.length === 0 ? (
        <p className="text-body text-text-muted">{p.emptyText}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse" aria-label={p.title}>
            <thead>
              <tr className="border-b border-border">
                <th scope="col" className={TH}>{p.partyWord}</th>
                <th scope="col" className={TH}>As at</th>
                <th scope="col" className={THR}>Amount</th>
                <th scope="col" className={THR}>{p.usedHeader}</th>
                <th scope="col" className={THR}>Left</th>
                <th scope="col" className={TH}>Status</th>
                <th scope="col" className={THR}>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {p.rows.map((r) => {
                const name = names.get(r.partyId) ?? "Unknown " + p.partyWord.toLowerCase();
                return (
                  <tr key={r.id} className="border-b border-border">
                    <td className={TD}>{name}</td>
                    <td className={TD}>{formatDate(r.asAt)}</td>
                    <td className={TDR}>{formatRupees(r.amountPaise)}</td>
                    <td className={TDR}>{formatRupees(r.usedPaise)}</td>
                    <td className={TDR}>{formatRupees(r.leftPaise)}</td>
                    <td className={TD}>
                      <StatusChip reversed={r.reversed} />
                    </td>
                    <td className={TDR}>
                      <div className="flex justify-end gap-ds-2">
                        {p.money !== undefined && <MoneyCell direction={p.money} row={r} name={name} />}
                        {!r.reversed && <ReverseButton route={p.route} id={r.id} what={`the opening figure for ${name}`} />}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </SectionCard>
  );
}

interface TabProps {
  businessId: string;
  companyId: string | null;
  requireDate: () => string | null;
}

/** Only active people are offered; a record for someone made inactive since still shows their name. */
function useParties(rows: readonly { id: string; name: string; active: boolean }[] | undefined): Party[] | undefined {
  return useMemo(() => rows?.filter((r) => r.active).map((r) => ({ id: r.id, name: r.name })), [rows]);
}

export function CustomersTab({
  businessId,
  companyId,
  requireDate,
  balances,
  credits,
}: TabProps & { balances: readonly OpeningCustomerBalance[]; credits: readonly OpeningCustomerCredit[] }): ReactElement {
  const customers = useCustomers(companyId);
  const active = useParties(customers.data);
  // Names for every record, active or not.
  const all = useMemo(() => customers.data?.map((c) => ({ id: c.id, name: c.name })), [customers.data]);
  const balanceRows: ViewRow[] = balances.map((b) => ({
    id: b.id,
    partyId: b.customerId,
    asAt: b.asAt,
    amountPaise: b.amountPaise,
    usedPaise: b.receivedPaise,
    // One row's own subtraction, in whole paise. The server sends no "left" for these (reported as a backend ask).
    leftPaise: b.reversedAt !== null ? 0 : b.amountPaise - b.receivedPaise,
    reversed: b.reversedAt !== null,
  }));
  const creditRows: ViewRow[] = credits.map((c) => ({
    id: c.id,
    partyId: c.customerId,
    asAt: c.asAt,
    amountPaise: c.amountPaise,
    usedPaise: c.refundedPaise + c.appliedPaise,
    leftPaise: c.outstandingPaise,
    reversed: c.reversedAt !== null,
  }));
  const common = { partyWord: "Customer", partyField: "customerId", businessId, requireDate, partiesFailed: customers.isError } as const;
  return (
    <div className="flex min-w-0 flex-col gap-ds-6">
      <PartySection
        {...common}
        title="Customers who owed you"
        route="customerBalances"
        money="receive"
        usedHeader="Received so far"
        rows={balanceRows}
        parties={all}
        pickable={active}
        amountLabel="Amount a customer owed you"
        addLabel="Add customer who owed you"
        newHref="/customers/new"
        emptyText="No opening balances yet."
      />
      <PartySection
        {...common}
        title="Customers you owed (in credit)"
        route="customerCredits"
        usedHeader="Used so far"
        rows={creditRows}
        parties={all}
        pickable={active}
        amountLabel="Amount you owed a customer"
        addLabel="Add customer in credit"
        newHref="/customers/new"
        emptyText="No opening balances yet."
      />
    </div>
  );
}

export function SuppliersTab({
  businessId,
  companyId,
  requireDate,
  balances,
  credits,
}: TabProps & { balances: readonly OpeningSupplierBalance[]; credits: readonly OpeningSupplierCredit[] }): ReactElement {
  const suppliers = useSuppliers(companyId);
  const active = useParties(suppliers.data);
  const all = useMemo(() => suppliers.data?.map((s) => ({ id: s.id, name: s.name })), [suppliers.data]);
  const balanceRows: ViewRow[] = balances.map((b) => ({
    id: b.id,
    partyId: b.supplierId,
    asAt: b.asAt,
    amountPaise: b.amountPaise,
    usedPaise: b.paidPaise,
    leftPaise: b.reversedAt !== null ? 0 : b.amountPaise - b.paidPaise,
    reversed: b.reversedAt !== null,
  }));
  const creditRows: ViewRow[] = credits.map((c) => ({
    id: c.id,
    partyId: c.supplierId,
    asAt: c.asAt,
    amountPaise: c.amountPaise,
    usedPaise: c.receivedPaise + c.appliedPaise,
    leftPaise: c.outstandingPaise,
    reversed: c.reversedAt !== null,
  }));
  const common = { partyWord: "Supplier", partyField: "supplierId", businessId, requireDate, partiesFailed: suppliers.isError } as const;
  return (
    <div className="flex min-w-0 flex-col gap-ds-6">
      <PartySection
        {...common}
        title="Suppliers you owed"
        route="supplierBalances"
        money="pay"
        usedHeader="Paid so far"
        rows={balanceRows}
        parties={all}
        pickable={active}
        amountLabel="Amount you owed a supplier"
        addLabel="Add supplier you owed"
        newHref="/suppliers/new"
        emptyText="No opening balances yet."
      />
      <PartySection
        {...common}
        title="Suppliers who owed you (in credit)"
        route="supplierCredits"
        usedHeader="Used so far"
        rows={creditRows}
        parties={all}
        pickable={active}
        amountLabel="Amount a supplier owed you"
        addLabel="Add supplier in credit"
        newHref="/suppliers/new"
        emptyText="No opening balances yet."
      />
    </div>
  );
}

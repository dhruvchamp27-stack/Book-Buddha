import { useMemo, type ReactElement } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { MoneyText } from "@/components/ui/money-text";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FOCUS_RING, useCurrentBusiness } from "../../../app/BusinessSwitcher.js";
import { formatDateShort } from "../../../lib/date-entry.js";
import { PlusIcon, RetryIcon } from "../../../ui/icons.js";
import { useAccountNames, useTransfers, useVouchers, type TransferRecord, type VoucherKind, type VoucherRecord } from "./api.js";
import { BAR, StatusChip, TD, TH } from "./parts.js";

type TabKey = "receipts" | "payments" | "transfers";
const TABS: ReadonlyArray<readonly [TabKey, string]> = [
  ["receipts", "Receipt vouchers"], ["payments", "Payment vouchers"], ["transfers", "Transfers"],
];
const NEW_LABEL: Record<TabKey, string> = { receipts: "New receipt voucher", payments: "New payment voucher", transfers: "New transfer" };
const NEW_PATH: Record<TabKey, string> = {
  receipts: "/banking/vouchers/new?kind=RECEIPT",
  payments: "/banking/vouchers/new?kind=PAYMENT",
  transfers: "/banking/transfers/new",
};

const newest = <T extends { createdAt: string }>(a: T, b: T, da: string, db: string): number => (da === db ? b.createdAt.localeCompare(a.createdAt) : db.localeCompare(da));

/** /banking/movements: receipt vouchers, payment vouchers and transfers, one list each. */
export function MoneyMovementsPage(): ReactElement {
  const { businessId } = useCurrentBusiness();
  return <Movements key={businessId ?? "all"} />;
}

function Movements(): ReactElement {
  const { companyId, businessId } = useCurrentBusiness();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const asked = params.get("tab");
  const tab: TabKey = asked === "payments" || asked === "transfers" ? asked : "receipts";
  const vouchers = useVouchers(companyId, businessId);
  const transfers = useTransfers(companyId, businessId);
  const nameOf = useAccountNames(companyId);

  const receipts = useMemo(() => (Array.isArray(vouchers.data) ? vouchers.data : []).filter((v) => v.kind === "RECEIPT").sort((a, b) => newest(a, b, a.voucherDate, b.voucherDate)), [vouchers.data]);
  const payments = useMemo(() => (Array.isArray(vouchers.data) ? vouchers.data : []).filter((v) => v.kind === "PAYMENT").sort((a, b) => newest(a, b, a.voucherDate, b.voucherDate)), [vouchers.data]);
  const moves = useMemo(() => (Array.isArray(transfers.data) ? [...transfers.data] : []).sort((a, b) => newest(a, b, a.transferDate, b.transferDate)), [transfers.data]);

  return (
    <div className="flex min-w-0 flex-col gap-ds-6">
      <div className="flex flex-wrap items-end gap-ds-4">
        <div className="flex min-w-0 flex-[1_1_240px] flex-col gap-1">
          <h1 className="text-h1">Transfers and vouchers</h1>
          <p className="text-body text-text-muted">Money in or out that is not on an invoice or bill, and money moved between your own accounts.</p>
        </div>
        <button
          type="button" onClick={() => void navigate(NEW_PATH[tab])}
          className={`inline-flex h-9 items-center gap-2 rounded-md bg-primary px-ds-4 text-body-medium text-primary-contrast shadow-sm hover:bg-primary-hover ${FOCUS_RING}`}
        >
          <PlusIcon size={16} />
          {NEW_LABEL[tab]}
        </button>
      </div>

      <Tabs value={tab} onValueChange={(v) => setParams({ tab: v }, { replace: true })}>
        <TabsList aria-label="Kinds of money movement">
          {TABS.map(([key, label]) => <TabsTrigger key={key} value={key}>{label}</TabsTrigger>)}
        </TabsList>
        <TabsContent value="receipts">
          <VoucherTable kind="RECEIPT" rows={receipts} state={vouchers} nameOf={nameOf} />
        </TabsContent>
        <TabsContent value="payments">
          <VoucherTable kind="PAYMENT" rows={payments} state={vouchers} nameOf={nameOf} />
        </TabsContent>
        <TabsContent value="transfers">
          <TransferTable rows={moves} state={transfers} nameOf={nameOf} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

interface QueryState { isPending: boolean; isError: boolean; refetch: () => unknown }

function Frame(props: { label: string; state: QueryState; empty: ReactElement | null; children: ReactElement }): ReactElement {
  const { state } = props;
  let body: ReactElement;
  if (state.isPending) {
    body = (
      <div>
        <span role="status" className="sr-only">Loading</span>
        <div aria-hidden="true" className="flex flex-col gap-ds-2 p-ds-4">
          {Array.from({ length: 6 }, (_, i) => <div key={i} className={`h-9 ${BAR}`} />)}
        </div>
      </div>
    );
  } else if (state.isError) {
    body = (
      <div role="alert" className="mx-auto flex max-w-[520px] flex-col items-center gap-ds-4 px-ds-4 py-ds-8 text-center">
        <h2 className="text-h2">Couldn't load this list</h2>
        <p className="text-body text-text-muted">Your records are safe. Book Buddha couldn't read them just now. Try again.</p>
        <button type="button" onClick={() => void state.refetch()} className={`inline-flex h-9 items-center gap-2 rounded-md border border-border-strong bg-surface px-ds-4 text-body-medium shadow-sm hover:bg-surface-sunken ${FOCUS_RING}`}>
          <RetryIcon size={16} />
          Try again
        </button>
      </div>
    );
  } else if (props.empty !== null) {
    body = props.empty;
  } else {
    body = <div className="overflow-x-auto">{props.children}</div>;
  }
  return (
    <section aria-label={props.label} aria-busy={state.isPending} className="overflow-hidden rounded-md border border-border bg-surface shadow-md">
      {body}
    </section>
  );
}

function Empty({ title, text }: { title: string; text: string }): ReactElement {
  return (
    <div className="mx-auto flex max-w-[520px] flex-col items-center gap-ds-2 px-ds-4 py-ds-8 text-center">
      <h2 className="text-h2">{title}</h2>
      <p className="text-body text-text-muted">{text}</p>
    </div>
  );
}

function VoucherTable(props: { kind: VoucherKind; rows: VoucherRecord[]; state: QueryState; nameOf: (code: string) => string }): ReactElement {
  const navigate = useNavigate();
  const receipt = props.kind === "RECEIPT";
  const label = receipt ? "Receipt vouchers" : "Payment vouchers";
  return (
    <Frame
      label={label} state={props.state}
      empty={props.rows.length === 0
        ? <Empty
            title={receipt ? "No receipt vouchers yet" : "No payment vouchers yet"}
            text={receipt ? "Money that came in without an invoice (interest, a refund, a gift) is recorded here." : "Money that went out without a bill (bank charges, a tip, a small cash spend) is recorded here."}
          />
        : null}
    >
      <table className="w-full min-w-[760px] border-collapse">
        <caption className="sr-only">{label}</caption>
        <thead>
          <tr>
            <th scope="col" className={`${TH} w-[110px]`}>No.</th>
            <th scope="col" className={`${TH} w-[96px]`}>Date</th>
            <th scope="col" className={`${TH} w-[170px]`}>{receipt ? "Paid into" : "Paid from"}</th>
            <th scope="col" className={TH}>{receipt ? "Received from" : "Paid to"}</th>
            <th scope="col" className={`${TH} w-[130px] text-right`}>Amount</th>
            <th scope="col" className={`${TH} w-[110px]`}>Status</th>
          </tr>
        </thead>
        <tbody>
          {props.rows.map((v) => (
            <tr
              key={v.id} onClick={() => void navigate(`/banking/vouchers/${encodeURIComponent(v.id)}`)}
              className={`cursor-pointer hover:bg-surface-sunken ${v.status === "CANCELLED" ? "text-text-muted" : ""}`}
            >
              <td className={TD}><Link to={`/banking/vouchers/${encodeURIComponent(v.id)}`} className={`text-primary underline ${FOCUS_RING}`}>{v.number}</Link></td>
              <td className={`${TD} tabular-nums`}>{formatDateShort(v.voucherDate)}</td>
              <td className={`${TD} truncate`}>{props.nameOf(v.moneyAccount)}</td>
              <td className={`${TD} max-w-0 truncate`}>{v.partyName ?? "—"}</td>
              <td className={`${TD} text-right`}><MoneyText paise={v.totalPaise} /></td>
              <td className={TD}><StatusChip status={v.status} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </Frame>
  );
}

function TransferTable(props: { rows: TransferRecord[]; state: QueryState; nameOf: (code: string) => string }): ReactElement {
  const navigate = useNavigate();
  return (
    <Frame
      label="Transfers" state={props.state}
      empty={props.rows.length === 0 ? <Empty title="No transfers yet" text="Money you move between your own bank and cash accounts is recorded here. It does not change your profit." /> : null}
    >
      <table className="w-full min-w-[760px] border-collapse">
        <caption className="sr-only">Transfers</caption>
        <thead>
          <tr>
            <th scope="col" className={`${TH} w-[110px]`}>No.</th>
            <th scope="col" className={`${TH} w-[96px]`}>Date</th>
            <th scope="col" className={`${TH} w-[160px]`}>From</th>
            <th scope="col" className={`${TH} w-[160px]`}>To</th>
            <th scope="col" className={TH}>Memo</th>
            <th scope="col" className={`${TH} w-[130px] text-right`}>Amount</th>
            <th scope="col" className={`${TH} w-[110px]`}>Status</th>
          </tr>
        </thead>
        <tbody>
          {props.rows.map((t) => (
            <tr
              key={t.id} onClick={() => void navigate(`/banking/transfers/${encodeURIComponent(t.id)}`)}
              className={`cursor-pointer hover:bg-surface-sunken ${t.status === "CANCELLED" ? "text-text-muted" : ""}`}
            >
              <td className={TD}><Link to={`/banking/transfers/${encodeURIComponent(t.id)}`} className={`text-primary underline ${FOCUS_RING}`}>{t.number}</Link></td>
              <td className={`${TD} tabular-nums`}>{formatDateShort(t.transferDate)}</td>
              <td className={`${TD} truncate`}>{props.nameOf(t.fromAccount)}</td>
              <td className={`${TD} truncate`}>{props.nameOf(t.toAccount)}</td>
              <td className={`${TD} max-w-0 truncate`}>{t.memo ?? "—"}</td>
              <td className={`${TD} text-right`}><MoneyText paise={t.amountPaise} /></td>
              <td className={TD}><StatusChip status={t.status} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </Frame>
  );
}

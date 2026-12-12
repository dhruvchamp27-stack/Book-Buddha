// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { findReport } from "../catalogue.js";
import type { ReportParams } from "../viewer/types.js";
import { BalanceSheetRenderer } from "./BalanceSheetRenderer.js";
import { CashFlowRenderer } from "./CashFlowRenderer.js";
import { TrialBalanceRenderer } from "./TrialBalanceRenderer.js";

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const params: ReportParams = { fromDate: "2025-10-01", toDate: "2025-10-31", asAtDate: "2025-10-31", businessId: null, projectId: null, customerId: null, supplierId: null, itemId: null, basis: "ACCRUAL", nonZeroOnly: false };
const names = new Map([["1000", "Bank"], ["2000", "Payables"], ["3000", "Capital"], ["4000", "Sales"], ["5100", "Rent"]]);

const BS = (over: Record<string, unknown> = {}) => ({
  assets: [{ account: "1000", debitPaise: 10211000, creditPaise: 0, balancePaise: 10211000 }],
  liabilities: [{ account: "2000", debitPaise: 0, creditPaise: 36000, balancePaise: 36000 }],
  equity: [
    { account: "3000", debitPaise: 0, creditPaise: 9000000, balancePaise: 9000000 },
    { account: "RETAINED_EARNINGS", debitPaise: 0, creditPaise: 1175000, balancePaise: 1175000 },
  ],
  totalAssetsPaise: 10211000,
  totalLiabilitiesPaise: 36000,
  totalEquityPaise: 10175000,
  retainedEarnings: { totalPaise: 1175000, split: { broughtForwardPaise: 175000, profitForYearPaise: 1000000 }, unsplitReason: null },
  ...over,
});

const CF = (over: Record<string, unknown> = {}) => ({
  from: "2025-10-01",
  to: "2025-10-31",
  openingCashPaise: 7000000,
  sections: {
    operating: [{ label: "Receipts from customers", inflowPaise: 2000000, outflowPaise: 0, netPaise: 2000000 }, { label: "Payments to suppliers", inflowPaise: 0, outflowPaise: 948400, netPaise: -948400 }],
    investing: [],
    financing: [],
  },
  totals: {
    operating: { inflowPaise: 2000000, outflowPaise: 948400, netPaise: 1051600 },
    investing: { inflowPaise: 0, outflowPaise: 0, netPaise: 0 },
    financing: { inflowPaise: 0, outflowPaise: 0, netPaise: 0 },
  },
  netChangePaise: 1051600,
  closingCashPaise: 8051600,
  tie: { closingFromLedgerPaise: 8051600, ok: true },
  ...over,
});

function mount(body: unknown, Comp: typeof BalanceSheetRenderer): void {
  vi.stubGlobal("fetch", vi.fn(async () => json(body)));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const def = findReport("balance-sheet");
  if (def === undefined) throw new Error("catalogue");
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <Comp def={def} params={params} expandSignal={{ mode: "expand", n: 0 }} accountNames={names} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => undefined);
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Balance Sheet", () => {
  it("shows the October figures, credit-side rows without brackets, retained earnings split and the tick", async () => {
    mount(BS(), BalanceSheetRenderer);
    expect(await screen.findByText("Bank")).toBeTruthy();
    expect(screen.getByText("Total for Assets").closest("tr")?.textContent).toContain("₹ 1,02,110.00");
    expect(screen.getByText("Total for Liabilities").closest("tr")?.textContent).toContain("₹ 360.00");
    expect(screen.getByText("Total for Equity").closest("tr")?.textContent).toContain("₹ 1,01,750.00");
    expect(screen.getByText("Payables").closest("tr")?.textContent).toBe("Payables360.00");
    expect(screen.getByText("Capital").closest("tr")?.textContent).not.toContain("(");
    expect(screen.getByText("Retained earnings brought forward").closest("tr")?.textContent).toContain("1,750.00");
    expect(screen.getByText("Profit for the year").closest("tr")?.textContent).toContain("10,000.00");
    expect(screen.queryByText("RETAINED_EARNINGS")).toBeNull();
    const check = screen.getByTestId("balance-check");
    expect(check.getAttribute("role")).toBe("status");
    expect(check.textContent).toContain("Assets = Liabilities + Equity");
    expect(check.textContent).toContain("₹ 1,02,110.00 = ₹ 360.00 + ₹ 1,01,750.00");
  });
  it("warns in plain words when the totals differ", async () => {
    mount(BS({ totalEquityPaise: 10175100 }), BalanceSheetRenderer);
    const check = await screen.findByTestId("balance-check");
    expect(check.getAttribute("role")).toBe("alert");
    expect(check.textContent).toContain("do not equal");
  });
  it("shows one retained earnings row when the year cannot be split", async () => {
    mount(BS({ retainedEarnings: { totalPaise: 1175000, split: null, unsplitReason: "No financial year." } }), BalanceSheetRenderer);
    expect((await screen.findByText("Retained earnings")).closest("tr")?.textContent).toContain("11,750.00");
  });
});

const TB_ROWS = [
  { account: "1000", debitPaise: 10211000, creditPaise: 0 },
  { account: "4000", debitPaise: 0, creditPaise: 5000000 },
];

/** Rows from /reports/trial-balance, the server's sums from /reports/trial-balance/totals. */
function mountTb(totals: unknown, urls: string[] = [], totalsStatus = 200): void {
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    urls.push(url);
    return url.startsWith("/api/reports/trial-balance/totals") ? json(totals, totalsStatus) : json(TB_ROWS);
  }));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const def = findReport("trial-balance");
  if (def === undefined) throw new Error("catalogue");
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <TrialBalanceRenderer def={def} params={params} expandSignal={{ mode: "expand", n: 0 }} accountNames={names} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("Trial Balance", () => {
  it("shows the server's Total row and a green 'Debits = Credits' line when balanced", async () => {
    const urls: string[] = [];
    mountTb({ totalDebitPaise: 10211000, totalCreditPaise: 10211000, balanced: true }, urls);
    const total = (await screen.findByRole("row", { name: /^Total/ })).textContent ?? "";
    expect(total).toContain("1,02,110.00");
    const status = await screen.findByRole("status");
    expect(status.textContent).toContain("Debits = Credits");
    expect(status.className).toContain("text-success");
    expect(screen.queryByRole("alert")).toBeNull();
    // Same query as the report (as-at date), so the figures cannot disagree.
    expect(urls).toContain("/api/reports/trial-balance/totals?asAtDate=2025-10-31");
  });

  it("warns in plain words (no tick) when the server says the sides differ", async () => {
    mountTb({ totalDebitPaise: 10211000, totalCreditPaise: 5000000, balanced: false });
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("do not match");
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByRole("row", { name: /^Total/ }).textContent).toContain("50,000.00");
  });

  it("still shows the accounts, without a Total row, when the totals could not be fetched", async () => {
    mountTb({ message: "Something broke." }, [], 500);
    expect(await screen.findByText("Bank")).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole("row", { name: /^Total/ })).toBeNull());
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("lists account names with debit and credit sides", async () => {
    mountTb({ totalDebitPaise: 10211000, totalCreditPaise: 10211000, balanced: true });
    const bank = (await screen.findByText("Bank")).closest("tr");
    expect(bank?.textContent).toContain("1,02,110.00");
    const sales = screen.getByText("Sales").closest("tr");
    expect(sales?.textContent).toContain("50,000.00");
    expect(sales?.textContent).not.toContain("(");
    expect(screen.getAllByRole("columnheader").map((c) => c.textContent)).toEqual(["Account", "Debit", "Credit"]);
  });
});

describe("Cash Flow", () => {
  it("runs opening 70,000.00 to closing 80,516.00 and says it ties", async () => {
    mount(CF(), CashFlowRenderer);
    expect(await screen.findByText("Receipts from customers")).toBeTruthy();
    expect(screen.getByText("Opening cash").closest("tr")?.textContent).toContain("₹ 70,000.00");
    expect(screen.getByText("Net change in cash").closest("tr")?.textContent).toContain("₹ 10,516.00");
    expect(screen.getByText("Closing cash").closest("tr")?.textContent).toContain("₹ 80,516.00");
    expect(screen.getByText("Total for Operating activities").closest("tr")?.textContent).toContain("₹ 10,516.00");
    expect(screen.getByTestId("cash-tie").textContent).toContain("Ties to the cash accounts");
  });
  it("shows the ledger figure when it does not tie", async () => {
    mount(CF({ tie: { closingFromLedgerPaise: 8000000, ok: false } }), CashFlowRenderer);
    const tie = await screen.findByTestId("cash-tie");
    expect(tie.getAttribute("role")).toBe("alert");
    expect(tie.textContent).toContain("₹ 80,000.00");
  });
});

// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessProvider } from "../../../app/BusinessSwitcher.js";
import { REPORTS, reportPath } from "../catalogue.js";
import { ReportViewerPage } from "./ReportViewerPage.js";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const PLAIN_PNL = {
  income: [{ account: "4000", debitPaise: 0, creditPaise: 5000000, balancePaise: -5000000 }],
  expenses: [{ account: "5100", debitPaise: 3615000, creditPaise: 0, balancePaise: 3615000 }],
  totalIncomePaise: 5000000,
  totalExpensesPaise: 3615000,
  netProfitPaise: 1385000,
  basis: "ACCRUAL",
};

const COLS = [
  { key: "month:2025-09", label: "Sep 2025", fromDate: "2025-09-01", toDate: "2025-09-30", kind: "period" },
  { key: "month:2025-10", label: "Oct 2025", fromDate: "2025-10-01", toDate: "2025-10-31", kind: "period" },
  { key: "total", label: "Total", fromDate: "2025-04-01", toDate: "2026-03-31", kind: "total" },
];

/** Server figures: income 40,000 + 50,000, rent 30,000 + 36,150; net 10,000 + 13,850 = 23,850. Income on its natural (positive) side. */
const PNL_BY_MONTH = {
  columns: COLS,
  sections: [
    { id: "income", title: "Income", rows: [{ account: "4000", accountName: "Sales", values: { "month:2025-09": 4000000, "month:2025-10": 5000000, total: 9000000 } }], totals: { "month:2025-09": 4000000, "month:2025-10": 5000000, total: 9000000 } },
    { id: "other-expenses", title: "Other expenses", rows: [{ account: "5100", accountName: "Rent", values: { "month:2025-09": 3000000, "month:2025-10": 3615000, total: 6615000 } }], totals: { "month:2025-09": 3000000, "month:2025-10": 3615000, total: 6615000 } },
  ],
  grossProfit: { "month:2025-09": 4000000, "month:2025-10": 5000000, total: 9000000 },
  netProfit: { "month:2025-09": 1000000, "month:2025-10": 1385000, total: 2385000 },
  basis: "ACCRUAL", columnsBy: "month", compare: "none", percent: "none",
};

const PNL_PERCENT = {
  columns: [COLS[1], COLS[2]].map((c) => ({ ...c })),
  sections: [
    {
      id: "income", title: "Income",
      rows: [
        { account: "4000", accountName: "Sales", values: { "month:2025-10": 5000000, total: 5000000 }, percents: { "month:2025-10": 10000, total: 10000 } },
        { account: "4100", accountName: "Other income", values: { "month:2025-10": 0, total: 0 }, percents: { "month:2025-10": null, total: null } },
      ],
      totals: { "month:2025-10": 5000000, total: 5000000 }, totalPercents: { "month:2025-10": 10000, total: 10000 },
    },
  ],
  grossProfit: { "month:2025-10": 5000000, total: 5000000 },
  netProfit: { "month:2025-10": 1385000, total: 1385000 },
  netProfitPercents: { "month:2025-10": 3890, total: 3890 },
  basis: "ACCRUAL", columnsBy: "month", compare: "none", percent: "income",
};

const BS_COMPARE = {
  columns: [
    { key: "total", label: "As at 31 Oct 2025", fromDate: null, toDate: "2025-10-31", kind: "total" },
    { key: "compare", label: "Previous year (as at 31 Oct 2024)", fromDate: null, toDate: "2024-10-31", kind: "compare" },
    { key: "change", label: "Change", fromDate: null, toDate: null, kind: "change" },
  ],
  sections: [
    { id: "assets", title: "Assets", rows: [{ account: "1000", accountName: "Bank", values: { total: 10211000, compare: 8000000, change: 2211000 }, changePercentBasisPoints: 2764 }], totals: { total: 10211000, compare: 8000000, change: 2211000 }, totalChangePercentBasisPoints: 2764 },
    { id: "liabilities", title: "Liabilities", rows: [], totals: { total: 36000, compare: 0, change: 36000 }, totalChangePercentBasisPoints: null },
    { id: "equity", title: "Equity", rows: [{ account: "3000", accountName: "Capital", values: { total: 10175000, compare: 8000000, change: 2175000 }, changePercentBasisPoints: 2719 }], totals: { total: 10175000, compare: 8000000, change: 2175000 }, totalChangePercentBasisPoints: 2719 },
  ],
  totalLiabilitiesAndEquity: { total: 10211000, compare: 8000000, change: 2211000 },
  totalLiabilitiesAndEquityChangePercentBasisPoints: 2764,
  columnsBy: "total", compare: "previous-year",
};

const TB_BY_MONTH = {
  columns: [
    { key: "month:2025-10", label: "Oct 2025", fromDate: null, toDate: "2025-10-31", kind: "period" },
    { key: "total", label: "Total", fromDate: null, toDate: "2025-10-31", kind: "total" },
  ],
  rows: [{ account: "1000", accountName: "Bank", type: "ASSET", debit: { "month:2025-10": 10211000, total: 10211000 }, credit: { "month:2025-10": 0, total: 0 }, net: {} }],
  totals: { debit: { "month:2025-10": 10211000, total: 10211000 }, credit: { "month:2025-10": 10211000, total: 10211000 } },
  balanced: { "month:2025-10": true, total: true },
  columnsBy: "month", compare: "none",
};

let urls: string[];
let columnsBody: unknown;

beforeEach(() => {
  localStorage.clear();
  urls = [];
  columnsBody = PNL_BY_MONTH;
  Object.assign(URL, { createObjectURL: () => "blob:x", revokeObjectURL: () => undefined });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    urls.push(url);
    if (url.startsWith("/api/companies")) return json([{ id: "co1", name: "Lotus Books", accountingBasis: "accrual" }]);
    if (url.startsWith("/api/businesses")) return json([{ id: "b1", companyId: "co1", name: "Main Store" }]);
    if (url.startsWith("/api/settings/today")) return json({ today: "2025-10-31", source: "test" });
    if (url.startsWith("/api/accounts")) return json([{ code: "4000", name: "Sales", type: "INCOME", companyId: null, role: null, parentCode: null, active: true, system: true }, { code: "5100", name: "Rent", type: "EXPENSE", companyId: null, role: null, parentCode: null, active: true, system: true }, { code: "1000", name: "Bank", type: "ASSET", companyId: null, role: null, parentCode: null, active: true, system: true }]);
    if (url.startsWith("/api/projects")) return json([]);
    if (url.includes("/columns")) return json(columnsBody);
    if (url.startsWith("/api/reports/profit-and-loss")) return json(PLAIN_PNL);
    if (url.includes("/pdf-check")) return json({ ok: true, count: 0, samples: [] });
    if (url.startsWith("/api/exports/")) return new Response("data", { status: 200, headers: { "content-disposition": 'attachment; filename="x.csv"' } });
    return json({}, 404);
  }));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function Where(): React.ReactElement {
  const l = useLocation();
  return <p data-testid="where">{l.pathname + l.search}</p>;
}

function renderAt(path: string): void {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <BusinessProvider>
        <MemoryRouter initialEntries={[path]}>
          <Where />
          <Routes>
            <Route path="/reports/account/:code" element={<p>entries page</p>} />
            <Route path="/reports/:key" element={<ReportViewerPage />} />
          </Routes>
        </MemoryRouter>
      </BusinessProvider>
    </QueryClientProvider>,
  );
}

const colUrls = (stem: string): URLSearchParams[] => urls.filter((u) => u.startsWith(`/api/reports/${stem}/columns`)).map((u) => new URL(u, "http://x").searchParams);
const where = (): string => screen.getByTestId("where").textContent ?? "";
const T = { timeout: 5000 };

describe("Statement columns view", () => {
  it("P&L by month: one column per month plus Total, with the server's figures untouched", async () => {
    renderAt("/reports/profit-and-loss?columnsBy=month&preset=this-fy");
    const net = await screen.findByRole("row", { name: /Net profit/ }, T);
    for (const h of ["Sep 2025", "Oct 2025", "Total"]) expect(screen.getByRole("columnheader", { name: new RegExp(h) })).toBeTruthy();
    expect(net.textContent).toContain("10,000.00");
    expect(net.textContent).toContain("13,850.00");
    expect(net.textContent).toContain("23,850.00");
    expect(screen.getByText("Sales").closest("tr")?.textContent).toContain("50,000.00");
    expect(screen.getByText("Sales").closest("tr")?.textContent).not.toContain("(");
    const q = colUrls("profit-and-loss").at(-1);
    expect(q?.get("columnsBy")).toBe("month");
    expect(q?.get("fromDate")).toBe("2025-04-01");
    expect(q?.get("toDate")).toBe("2026-03-31");
    expect(q?.get("basis")).toBe("ACCRUAL");
    // the strict query takes no other keys
    for (const key of q?.keys() ?? []) expect(["businessId", "projectId", "fromDate", "toDate", "basis", "columnsBy", "compare", "percent", "account", "accountType"]).toContain(key);
    expect((screen.getByLabelText("Display columns by") as HTMLSelectElement).value).toBe("month");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Profit and Loss");
  });

  it("keeps the plain report when every option is plain (no /columns call)", async () => {
    renderAt("/reports/profit-and-loss");
    await screen.findByText("Total for Income", {}, T);
    expect(urls.some((u) => u.includes("/columns"))).toBe(false);
    expect(screen.queryByTestId("columns-scroll")).toBeNull();
    expect(where()).toBe("/reports/profit-and-loss");
  });

  it("the choices and the page address stay in step (replace, round trip)", async () => {
    const user = userEvent.setup();
    renderAt("/reports/profit-and-loss?columnsBy=month&preset=this-fy");
    await screen.findByRole("row", { name: /Net profit/ }, T);
    expect(where()).toBe("/reports/profit-and-loss?columnsBy=month&preset=this-fy"); // already in step: left alone
    await user.selectOptions(screen.getByLabelText("Display columns by"), "quarter");
    await waitFor(() => expect(where()).toContain("columnsBy=quarter"));
    await user.selectOptions(screen.getByLabelText("Display columns by"), "total");
    await waitFor(() => expect(where()).toBe("/reports/profit-and-loss?preset=this-fy"));
  });

  it("Compare to and Display columns by exclude each other, with a note only when one is set back", async () => {
    const user = userEvent.setup();
    renderAt("/reports/profit-and-loss?columnsBy=month&preset=this-fy");
    await screen.findByRole("row", { name: /Net profit/ }, T);
    const columnsBy = screen.getByLabelText("Display columns by") as HTMLSelectElement;
    const compare = screen.getByLabelText("Compare to") as HTMLSelectElement;
    expect(screen.queryByText(/Compare to works with the Total column only/)).toBeNull();
    await user.selectOptions(compare, "previous-year");
    expect(screen.getByText("Columns set back to Total.")).toBeTruthy();
    expect(columnsBy.value).toBe("total");
    expect(compare.value).toBe("previous-year");
    await waitFor(() => expect(colUrls("profit-and-loss").some((p) => p.get("compare") === "previous-year" && !p.has("columnsBy"))).toBe(true));
    await user.selectOptions(columnsBy, "quarter");
    expect(screen.getByText("Compare to set back to none.")).toBeTruthy();
    expect(compare.value).toBe("none");
    expect(columnsBy.value).toBe("quarter");
    // there is no 'by customer' column choice
    expect(within(columnsBy).queryByRole("option", { name: /customer/i })).toBeNull();
  });

  it("% of income: 3,890 basis points shows 38.90 %, a null shows a dash", async () => {
    columnsBody = PNL_PERCENT;
    renderAt("/reports/profit-and-loss?percent=income&columnsBy=month&preset=this-fy");
    const net = await screen.findByRole("row", { name: /Net profit/ }, T);
    expect(net.textContent).toContain("38.90 %");
    expect(screen.getByText("Sales").closest("tr")?.textContent).toContain("100.00 %");
    const other = screen.getByText("Other income").closest("tr");
    expect(other?.textContent).toContain("—");
    expect(other?.textContent).not.toContain("%");
    expect(screen.getAllByRole("columnheader", { name: /% of income/ }).length).toBe(2);
    expect(colUrls("profit-and-loss").at(-1)?.get("percent")).toBe("income");
  });

  it("clicking an Oct figure opens that account's entries for Oct's dates only", async () => {
    const user = userEvent.setup();
    renderAt("/reports/profit-and-loss?columnsBy=month&preset=this-fy");
    await screen.findByRole("row", { name: /Net profit/ }, T);
    await user.click(screen.getByRole("button", { name: "See the entries behind Sales, Oct 2025" }));
    expect(await screen.findByText("entries page")).toBeTruthy();
    expect(where()).toBe("/reports/account/4000?from=2025-10-01&to=2025-10-31");
  });

  it("Customize: % columns and the Account and Account type filters go to the server on Apply changes", async () => {
    const user = userEvent.setup();
    renderAt("/reports/profit-and-loss?columnsBy=month&preset=this-fy");
    await screen.findByRole("row", { name: /Net profit/ }, T);
    await user.click(screen.getByRole("button", { name: "Customize" }));
    const panel = await screen.findByRole("dialog");
    await user.click(within(panel).getByRole("radio", { name: "% of income" }));
    await user.click(within(panel).getByRole("checkbox", { name: "Income" }));
    await user.click(within(panel).getByRole("checkbox", { name: /4000 Sales/ }));
    expect(within(panel).queryByRole("checkbox", { name: /1000 Bank/ })).toBeNull(); // only income and expense accounts
    await user.click(within(panel).getByRole("button", { name: "Apply changes" }));
    await waitFor(() => expect(colUrls("profit-and-loss").some((p) => p.get("percent") === "income" && p.getAll("accountType").join() === "INCOME" && p.getAll("account").join() === "4000")).toBe(true));
    await waitFor(() => expect(where()).toContain("account=4000"));
    expect(where()).toContain("accountType=INCOME");
    expect(where()).toContain("percent=income");
  });

  it("the Balance Sheet has no % columns, no filters and no business or project columns", async () => {
    const user = userEvent.setup();
    columnsBody = BS_COMPARE;
    renderAt("/reports/balance-sheet?compare=previous-year");
    await screen.findByRole("row", { name: /Total liabilities and equity/ }, T);
    await user.click(screen.getByRole("button", { name: "Customize" }));
    const panel = await screen.findByRole("dialog");
    expect(within(panel).queryByRole("radio", { name: "% of income" })).toBeNull();
    expect(within(panel).queryByText("Filter")).toBeNull();
    // Balance Sheet has no business/project columns
    await user.keyboard("{Escape}");
    expect(within(screen.getByLabelText("Display columns by")).queryByRole("option", { name: "Business" })).toBeNull();
  });

  it("Balance Sheet comparison: Change and Change % come from the server; liabilities and equity total shown", async () => {
    columnsBody = BS_COMPARE;
    renderAt("/reports/balance-sheet?compare=previous-year");
    const total = await screen.findByRole("row", { name: /Total liabilities and equity/ }, T);
    expect(total.textContent).toContain("22,110.00");
    expect(total.textContent).toContain("27.64 %");
    const liabilities = screen.getByText("Total for Liabilities").closest("tr");
    expect(liabilities?.textContent).toContain("—"); // change % was null
    const q = colUrls("balance-sheet").at(-1);
    expect(q?.get("compare")).toBe("previous-year");
    expect(q?.get("asAtDate")).toBe("2025-10-31");
    expect(q?.has("columnsBy")).toBe(false);
  });

  it("Trial Balance columns: debit and credit under every column, a Total row and a balanced mark", async () => {
    columnsBody = TB_BY_MONTH;
    renderAt("/reports/trial-balance?columnsBy=month");
    const total = await screen.findByRole("row", { name: /^Total/ }, T);
    expect(screen.getAllByRole("columnheader", { name: /Debit/ }).length).toBe(2);
    expect(screen.getAllByRole("columnheader", { name: /Credit/ }).length).toBe(2);
    expect(total.textContent?.match(/1,02,110\.00/g)?.length).toBe(4); // debit and credit, month and Total
    expect(screen.getAllByText(/Debits = Credits/).length).toBe(2);
    expect(colUrls("trial-balance").at(-1)?.get("columnsBy")).toBe("month");
  });

  it("the columns view exports the matching *-columns dataset with the same choices", async () => {
    const user = userEvent.setup();
    renderAt("/reports/profit-and-loss?columnsBy=month&preset=this-fy");
    await screen.findByRole("row", { name: /Net profit/ }, T);
    await user.click(screen.getByRole("button", { name: /Export/ }));
    await user.click(screen.getByRole("menuitem", { name: "Excel" }));
    await waitFor(() => expect(urls.some((u) => u.startsWith("/api/exports/profit-and-loss-columns"))).toBe(true));
    const sent = new URL(urls.find((u) => u.startsWith("/api/exports/profit-and-loss-columns")) ?? "", "http://x").searchParams;
    expect(sent.get("columnsBy")).toBe("month");
    expect(sent.get("fromDate")).toBe("2025-04-01");
    expect(sent.get("basis")).toBe("ACCRUAL");
    expect(sent.get("format")).toBe("xlsx");
  });

  it("with 12 columns the sheet is wide and the table scrolls inside it", async () => {
    renderAt("/reports/profit-and-loss?columnsBy=month&preset=this-fy");
    await screen.findByRole("row", { name: /Net profit/ }, T);
    const sheet = screen.getByRole("article", { name: "Profit and Loss" });
    expect(sheet.className).toContain("max-w-full");
    expect(sheet.className).not.toContain("860px");
    expect(screen.getByTestId("columns-scroll").className).toContain("overflow-x-auto");
    expect(screen.getByText("Sales").closest("td")?.className).toContain("sticky");
  });

  it("Expand all / Collapse all still work on the columns view", async () => {
    const user = userEvent.setup();
    renderAt("/reports/profit-and-loss?columnsBy=month&preset=this-fy");
    await screen.findByRole("row", { name: /Net profit/ }, T);
    await user.click(screen.getByRole("button", { name: "Collapse all" }));
    expect(screen.queryByText("Sales")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Expand all" }));
    expect(screen.getByText("Sales")).toBeTruthy();
  });
});

describe("Hub presets", () => {
  const preset = (key: string) => REPORTS.find((r) => r.key === key)!;

  it("are in the catalogue with the choices the plan names, and no 'by Customer'", () => {
    const titles = REPORTS.filter((r) => r.presetOf !== undefined).map((r) => r.title);
    expect(titles).toEqual([
      "Profit and Loss by Month", "Profit and Loss by Quarter", "Profit and Loss Comparison", "Profit and Loss % of Income",
      "Profit and Loss Year-to-Date Comparison", "Profit and Loss by Project", "Profit and Loss by Business",
      "Balance Sheet Comparison", "Balance Sheet by Month",
    ]);
    expect(preset("profit-and-loss-comparison").choices).toEqual({ compare: "previous-year", preset: "this-fy" });
    expect(preset("profit-and-loss-percent-of-income").choices?.percent).toBe("income");
    expect(preset("profit-and-loss-ytd-comparison").choices?.compare).toBe("previous-ytd");
    expect(reportPath(preset("profit-and-loss-by-month"))).toBe("/reports/profit-and-loss-by-month?preset=this-fy&columnsBy=month");
    expect(new Set(REPORTS.map((r) => r.key)).size).toBe(REPORTS.length);
  });

  it("a preset link opens the viewer with its choices applied and its own title above the sheet", async () => {
    renderAt(reportPath(preset("profit-and-loss-by-month")));
    await screen.findByRole("row", { name: /Net profit/ }, T);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Profit and Loss by Month");
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Profit and Loss by Month");
    expect((screen.getByLabelText("Display columns by") as HTMLSelectElement).value).toBe("month");
    expect(colUrls("profit-and-loss").at(-1)?.get("columnsBy")).toBe("month");
  });

  it("the title goes back to the statement's own name once the person changes the columns", async () => {
    const user = userEvent.setup();
    renderAt(reportPath(preset("profit-and-loss-by-month")));
    await screen.findByRole("row", { name: /Net profit/ }, T);
    await user.selectOptions(screen.getByLabelText("Display columns by"), "quarter");
    await waitFor(() => expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Profit and Loss"));
  });

  it("Balance Sheet Comparison opens with Compare to = previous year", async () => {
    columnsBody = BS_COMPARE;
    renderAt(reportPath(preset("balance-sheet-comparison")));
    await screen.findByRole("row", { name: /Total liabilities and equity/ }, T);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Balance Sheet Comparison");
    expect((screen.getByLabelText("Compare to") as HTMLSelectElement).value).toBe("previous-year");
  });
});

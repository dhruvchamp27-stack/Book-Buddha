// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessProvider } from "../../../../app/BusinessSwitcher.js";
import { ReportViewerPage } from "../ReportViewerPage.js";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const json = (body: unknown): Response => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });

const PNL = {
  income: [
    { account: "4000", debitPaise: 0, creditPaise: 5000000, balancePaise: -5000000 },
    { account: "4100", debitPaise: 0, creditPaise: 0, balancePaise: 0 },
  ],
  expenses: [{ account: "5100", debitPaise: 3615000, creditPaise: 0, balancePaise: 3615000 }],
  totalIncomePaise: 5000000,
  totalExpensesPaise: 3615000,
  netProfitPaise: 1385000,
  basis: "ACCRUAL",
};

let inactive4100: boolean;
let urls: string[];

beforeEach(() => {
  localStorage.clear();
  urls = [];
  inactive4100 = false;
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    urls.push(url);
    const acc = (code: string, name: string, active = true) => ({ code, name, type: "INCOME", companyId: null, role: null, parentCode: null, active, system: true });
    if (url.startsWith("/api/companies")) return json([{ id: "co1", name: "Lotus Books", accountingBasis: "accrual" }]);
    if (url.startsWith("/api/businesses")) return json([{ id: "b1", companyId: "co1", name: "Main Store" }]);
    if (url.startsWith("/api/settings/today")) return json({ today: "2025-10-31", source: "test" });
    if (url.startsWith("/api/accounts")) return json([acc("4000", "Sales"), acc("4100", "Old sales", !inactive4100), acc("5100", "Rent")]);
    if (url.startsWith("/api/projects")) return json([]);
    if (url.startsWith("/api/reports/profit-and-loss")) return json(PNL);
    return json({});
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderAt(path = "/reports/profit-and-loss"): void {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <BusinessProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/reports/:key" element={<ReportViewerPage />} />
          </Routes>
        </MemoryRouter>
      </BusinessProvider>
    </QueryClientProvider>,
  );
}

const openPanel = async (user: ReturnType<typeof userEvent.setup>): Promise<void> => {
  await user.click(await screen.findByRole("button", { name: "Customize" }));
};
const apply = (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole("button", { name: "Apply changes" }));

describe("Customize panel", () => {
  it("opens with Data and Visual tabs and the PDF note", async () => {
    const user = userEvent.setup();
    renderAt();
    await screen.findByText("Sales");
    await openPanel(user);
    expect(screen.getByRole("tab", { name: "Data" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Visual" })).toBeTruthy();
    expect(screen.getByText("PDF follows these choices; colours, bands and gridlines show on screen only.")).toBeTruthy();
    await user.click(screen.getByRole("tab", { name: "Visual" }));
    expect(screen.queryByText(/logo/i)).toBeNull();
    expect(screen.getByRole("checkbox", { name: "Company name" })).toBeTruthy();
  });

  it("Apply changes the sheet; no refetch, figures come from the server", async () => {
    const user = userEvent.setup();
    renderAt();
    await screen.findByText("Sales");
    const before = urls.filter((u) => u.startsWith("/api/reports")).length;
    expect(screen.getByRole("row", { name: /Net profit/ }).textContent).toContain("₹ 13,850.00");
    await openPanel(user);
    await user.click(screen.getByRole("checkbox", { name: "Divide by 1000" }));
    await apply(user);
    expect(screen.getByRole("row", { name: /Net profit/ }).textContent).toContain("₹ 13.85");
    expect(screen.getByText(/Figures rounded/)).toBeTruthy();
    expect(urls.filter((u) => u.startsWith("/api/reports")).length).toBe(before);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("Cancel and Esc keep nothing", async () => {
    const user = userEvent.setup();
    renderAt();
    await screen.findByText("Sales");
    await openPanel(user);
    await user.click(screen.getByRole("checkbox", { name: "Divide by 1000" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("row", { name: /Net profit/ }).textContent).toContain("13,850.00");
    expect(screen.queryByText(/Figures rounded/)).toBeNull();
    await openPanel(user);
    await user.click(screen.getByRole("checkbox", { name: "Divide by 1000" }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("row", { name: /Net profit/ }).textContent).toContain("13,850.00");
    expect(localStorage.length).toBe(0);
  });

  it("is kept on this PC: a fresh load of the same report still has it", async () => {
    const user = userEvent.setup();
    renderAt();
    await screen.findByText("Sales");
    await openPanel(user);
    await user.click(screen.getByRole("radio", { name: "100-" }));
    await apply(user);
    expect(localStorage.getItem("bb.reports.customize.profit-and-loss")).toContain("trailing");
    cleanup();
    renderAt();
    await screen.findByText("Sales");
    expect(screen.getByTestId("customize-dot")).toBeTruthy();
  });

  it("the green dot shows only when something differs from the defaults", async () => {
    const user = userEvent.setup();
    renderAt();
    await screen.findByText("Sales");
    expect(screen.queryByTestId("customize-dot")).toBeNull();
    await openPanel(user);
    await user.click(screen.getByRole("checkbox", { name: "Show negatives in red" }));
    await apply(user);
    expect(screen.getByTestId("customize-dot")).toBeTruthy();
  });

  it("Clear all resets one section only", async () => {
    const user = userEvent.setup();
    renderAt();
    await screen.findByText("Sales");
    await openPanel(user);
    await user.click(screen.getByRole("checkbox", { name: "Divide by 1000" }));
    await user.click(screen.getByRole("radio", { name: "Non-zero" }));
    const section = screen.getByRole("region", { name: "Number format" });
    await user.click(within(section).getByRole("button", { name: "Clear all" }));
    expect((screen.getByRole("checkbox", { name: "Divide by 1000" }) as HTMLElement).getAttribute("aria-checked")).toBe("false");
    expect((screen.getByRole("radio", { name: "Non-zero" }) as HTMLInputElement).checked).toBe(true);
  });

  it("a renamed section title shows on the sheet, and its Total follows", async () => {
    const user = userEvent.setup();
    renderAt();
    await screen.findByText("Sales");
    await openPanel(user);
    await user.type(screen.getByRole("textbox", { name: "Income" }), "Takings");
    await apply(user);
    expect(screen.getByText("Takings")).toBeTruthy();
    expect(screen.getByText("Total for Takings")).toBeTruthy();
    expect(screen.queryByText("Total for Income")).toBeNull();
  });

  it("Show rows Non-zero hides a 0 row; Active hides it only for an inactive account", async () => {
    const user = userEvent.setup();
    renderAt();
    await screen.findByText("Sales");
    expect(screen.getByText("Old sales")).toBeTruthy();
    await openPanel(user);
    await user.click(screen.getByRole("radio", { name: "Non-zero" }));
    await apply(user);
    expect(screen.queryByText("Old sales")).toBeNull();
    cleanup();
    localStorage.clear();
    inactive4100 = true;
    renderAt();
    await screen.findByText("Sales");
    expect(screen.queryByText("Old sales")).toBeNull();
    await openPanel(user);
    await user.click(screen.getByRole("radio", { name: "All" }));
    await apply(user);
    expect(screen.getByText("Old sales")).toBeTruthy();
  });

  it("footer 'Figures rounded' also appears for whole rupees; header and footer ticks apply", async () => {
    const user = userEvent.setup();
    renderAt();
    await screen.findByText("Sales");
    expect(screen.getByText(/Accrual basis · prepared/)).toBeTruthy();
    await openPanel(user);
    await user.click(screen.getByRole("radio", { name: "Whole rupees" }));
    await user.click(screen.getByRole("tab", { name: "Visual" }));
    await user.click(screen.getByRole("checkbox", { name: "Company name" }));
    await user.click(screen.getByRole("checkbox", { name: "Time prepared" }));
    await apply(user);
    expect(screen.getByText(/Figures rounded/)).toBeTruthy();
    expect(screen.getByRole("row", { name: /Net profit/ }).textContent).toContain("₹ 13,850");
    expect(screen.queryByText("Lotus Books")).toBeNull();
    expect(screen.getByText(/Accrual basis · prepared 31 Oct 2025 ·/)).toBeTruthy();
  });
});

// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessProvider } from "../../../app/BusinessSwitcher.js";
import { REPORTS } from "../catalogue.js";
import { buildReportExportQuery } from "./ExportMenu.js";
import { choicesToSearch, searchToChoices } from "./choices.js";
import { DEFAULT_FORMAT } from "./customize/format.js";
import { PDF_DISPLAY_KEYS, pdfDisplay } from "./pdfDisplay.js";
import { ReportViewerPage } from "./ReportViewerPage.js";
import type { ReportParams } from "./types.js";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const PLAIN_PNL = {
  income: [{ account: "4000", debitPaise: 0, creditPaise: 5000000, balancePaise: -5000000 }],
  expenses: [{ account: "5100", debitPaise: 3615000, creditPaise: 0, balancePaise: 3615000 }],
  totalIncomePaise: 5000000, totalExpensesPaise: 3615000, netProfitPaise: 1385000, basis: "ACCRUAL",
};
const COLUMNS = {
  columns: [{ key: "month:2025-10", label: "Oct 2025", fromDate: "2025-10-01", toDate: "2025-10-31", kind: "period" }, { key: "total", label: "Total", fromDate: "2025-04-01", toDate: "2026-03-31", kind: "total" }],
  sections: [{ id: "income", title: "Income", rows: [{ account: "4000", accountName: "Sales", values: { "month:2025-10": 5000000, total: 5000000 } }], totals: { "month:2025-10": 5000000, total: 5000000 } }],
  grossProfit: { "month:2025-10": 5000000, total: 5000000 }, netProfit: { "month:2025-10": 5000000, total: 5000000 },
};
const SAVED = {
  id: "s1", name: "Monthly P&L", reportKey: "profit-and-loss",
  choices: { columnsBy: "month", preset: "this-fy", format: { gridlines: "full" } },
  createdAt: "2026-12-12", updatedAt: "2026-12-12",
};

let urls: string[];
let calls: Array<{ method: string; url: string; body: unknown }>;
let saved: unknown[];
let postStatus: number;

beforeEach(() => {
  localStorage.clear();
  urls = [];
  calls = [];
  saved = [SAVED];
  postStatus = 201;
  vi.mocked(toast.success).mockClear();
  Object.assign(URL, { createObjectURL: () => "blob:x", revokeObjectURL: () => undefined });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    urls.push(url);
    const method = init?.method ?? "GET";
    calls.push({ method, url, body: init?.body === undefined ? undefined : JSON.parse(String(init.body)) });
    if (url.startsWith("/api/companies")) return json([{ id: "co1", name: "Lotus Books", accountingBasis: "accrual" }]);
    if (url.startsWith("/api/businesses")) return json([{ id: "b1", companyId: "co1", name: "Main Store" }]);
    if (url.startsWith("/api/settings/today")) return json({ today: "2025-10-31", source: "test" });
    if (url.startsWith("/api/accounts")) return json([]);
    if (url.startsWith("/api/projects")) return json([]);
    if (url.startsWith("/api/saved-reports?")) return json({ reports: saved });
    if (url === "/api/saved-reports" && method === "POST") {
      if (postStatus === 409) return json({ error: "A saved report called Monthly P&L already exists." }, 409);
      const body = JSON.parse(String(init?.body)) as { name: string; reportKey: string; choices: unknown };
      return json({ id: "new1", name: body.name, reportKey: body.reportKey, choices: body.choices, createdAt: "x", updatedAt: "x" }, 201);
    }
    if (url.startsWith("/api/saved-reports/") && method === "PATCH") return json(SAVED);
    if (url.includes("/columns")) return json(COLUMNS);
    if (url.startsWith("/api/reports/profit-and-loss")) return json(PLAIN_PNL);
    if (url.startsWith("/api/reports/inventory-valuation") || url.startsWith("/api/reports/low-stock")) return json([]);
    if (url.includes("/pdf-check")) return json({ ok: true, count: 0, samples: [] });
    if (url.startsWith("/api/exports/")) return new Response("data", { status: 200, headers: { "content-disposition": 'attachment; filename="x.pdf"' } });
    return json({}, 404);
  }));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function renderAt(path: string): void {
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
const T = { timeout: 5000 };
const exportCalls = (): URLSearchParams[] => urls.filter((u) => u.startsWith("/api/exports/") && !u.includes("/pdf-check")).map((u) => new URL(u, "http://x").searchParams);

describe("Save customization", () => {
  it("POSTs the BASE report key and the full choices, then shows the saved name as the title", async () => {
    const user = userEvent.setup();
    renderAt("/reports/profit-and-loss-by-month?preset=this-fy&columnsBy=month");
    await screen.findByRole("row", { name: /Net profit/ }, T);
    await user.click(screen.getByRole("button", { name: "Save customization" }));
    const dialog = await screen.findByRole("dialog");
    const box = within(dialog).getByLabelText("Name") as HTMLInputElement;
    expect(box.value).toBe("Profit and Loss by Month");
    await user.clear(box);
    await user.type(box, "My months");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(calls.some((c) => c.method === "POST" && c.url === "/api/saved-reports")).toBe(true));
    const post = calls.find((c) => c.method === "POST")?.body as { companyId: string; name: string; reportKey: string; choices: Record<string, unknown> };
    expect(post.companyId).toBe("co1");
    expect(post.name).toBe("My months");
    expect(post.reportKey).toBe("profit-and-loss");
    expect(post.choices["columnsBy"]).toBe("month");
    expect(post.choices["preset"]).toBe("this-fy");
    expect(post.choices["format"]).toEqual(DEFAULT_FORMAT); // the whole format
    expect("saved" in post.choices).toBe(false);
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Saved as My months"));
    await waitFor(() => expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("My months"));
    // now it is a saved report: Save and Save as new
    expect(screen.getByRole("button", { name: "Save" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Save as new…" })).toBeTruthy();
  });

  it("a duplicate name shows the server's message inline and keeps the dialog open", async () => {
    postStatus = 409;
    const user = userEvent.setup();
    renderAt("/reports/profit-and-loss");
    await screen.findByText("Total for Income", {}, T);
    await user.click(screen.getByRole("button", { name: "Save customization" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    const alert = await within(dialog).findByRole("alert");
    expect(alert.textContent).toBe("A saved report called Monthly P&L already exists.");
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1, hidden: true }).textContent).toBe("Profit and Loss");
  });
});

describe("Opening a saved report", () => {
  const link = (): string => `/reports/profit-and-loss?${choicesToSearch({ saved: "s1", preset: "this-fy", columnsBy: "month", format: { gridlines: "full" } }).toString()}`;

  it("applies the choices, shows the saved title, and Save writes over it with PATCH", async () => {
    const user = userEvent.setup();
    renderAt(link());
    await screen.findByRole("row", { name: /Net profit/ }, T);
    await waitFor(() => expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Monthly P&L"));
    expect((screen.getByLabelText("Display columns by") as HTMLSelectElement).value).toBe("month");
    expect(screen.getByRole("article").getAttribute("data-grid")).toBe("full");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(calls.some((c) => c.method === "PATCH" && c.url === "/api/saved-reports/s1")).toBe(true));
    const patch = calls.find((c) => c.method === "PATCH")?.body as { choices: Record<string, unknown>; name?: string };
    expect(patch.name).toBeUndefined();
    expect(patch.choices["columnsBy"]).toBe("month");
    expect("saved" in patch.choices).toBe(false);
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Saved Monthly P&L"));
    expect(screen.getByRole("button", { name: "Save as new…" })).toBeTruthy();
  });

  it("Customize inside a saved report does not change the plain report's look on this PC", async () => {
    const user = userEvent.setup();
    localStorage.removeItem("bb.reports.customize.profit-and-loss");
    renderAt(link());
    await screen.findByRole("row", { name: /Net profit/ }, T);
    await user.click(screen.getByRole("button", { name: "Customize" }));
    await user.click(await screen.findByLabelText("Divide by 1000"));
    await user.click(screen.getByRole("button", { name: "Apply changes" }));
    await waitFor(() => expect(screen.getByRole("article").textContent).toContain("Figures in thousands"));
    expect(localStorage.getItem("bb.reports.customize.profit-and-loss")).toBeNull();
  });

  it("an id the server does not know opens the plain report with a small note", async () => {
    saved = [];
    renderAt("/reports/profit-and-loss?saved=gone");
    expect(await screen.findByText(/That saved report was not found/, {}, T)).toBeTruthy();
    await screen.findByText("Total for Income", {}, T);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Profit and Loss");
    expect(screen.getByRole("button", { name: "Save customization" })).toBeTruthy();
  });

  it("the saved id is never sent to a report or export route", async () => {
    const user = userEvent.setup();
    renderAt(link());
    await screen.findByRole("row", { name: /Net profit/ }, T);
    await user.click(screen.getByRole("button", { name: /Export/ }));
    await user.click(screen.getByRole("menuitem", { name: "Excel" }));
    await waitFor(() => expect(exportCalls().length).toBe(1));
    for (const u of urls.filter((x) => x.startsWith("/api/reports/") || x.startsWith("/api/exports/"))) expect(u).not.toContain("saved");
    expect(searchToChoices(link().split("?")[1] ?? "").saved).toBe("s1");
  });
});

describe("PDF follows Customize", () => {
  it("format=pdf carries display with every PDF key and none of the screen-only keys; csv and xlsx carry none", async () => {
    const user = userEvent.setup();
    renderAt("/reports/profit-and-loss");
    await screen.findByText("Total for Income", {}, T);
    await user.click(screen.getByRole("button", { name: /Export/ }));
    await user.click(screen.getByRole("menuitem", { name: "PDF" }));
    await waitFor(() => expect(exportCalls().length).toBe(1));
    const pdf = exportCalls()[0];
    const display = JSON.parse(pdf?.get("display") ?? "null") as Record<string, unknown>;
    expect(Object.keys(display).sort()).toEqual([...PDF_DISPLAY_KEYS].sort());
    for (const k of ["negativeRed", "bandedRows", "gridlines", "showRows"]) expect(k in display).toBe(false);
    expect(display["negativeStyle"]).toBe("brackets");
    expect(display["headerOrder"]).toBe("company-first");
    // the pdf-check sees the same options
    expect(urls.some((u) => u.includes("/pdf-check") && u.includes("display="))).toBe(true);
    await user.click(screen.getByRole("button", { name: /Export/ }));
    await user.click(screen.getByRole("menuitem", { name: "Excel" }));
    await user.click(screen.getByRole("button", { name: /Export/ }));
    await user.click(screen.getByRole("menuitem", { name: "CSV" }));
    await waitFor(() => expect(exportCalls().length).toBe(3));
    for (const q of exportCalls().slice(1)) expect(q.has("display")).toBe(false);
  });

  it("the columns datasets get display too, and typed section titles go along (blank ones do not)", async () => {
    const user = userEvent.setup();
    renderAt("/reports/profit-and-loss?columnsBy=month&preset=this-fy&format=" + encodeURIComponent(JSON.stringify({ negativeStyle: "minus", sectionTitles: { income: " Sales ", "other-expenses": "  " } })));
    await screen.findByRole("row", { name: /Net profit/ }, T);
    await user.click(screen.getByRole("button", { name: /Export/ }));
    await user.click(screen.getByRole("menuitem", { name: "PDF" }));
    await waitFor(() => expect(exportCalls().length).toBe(1));
    expect(urls.some((u) => u.startsWith("/api/exports/profit-and-loss-columns"))).toBe(true);
    const display = JSON.parse(exportCalls()[0]?.get("display") ?? "{}") as Record<string, unknown>;
    expect(display["negativeStyle"]).toBe("minus");
    expect(display["sectionTitles"]).toEqual({ income: "Sales" });
  });

  it("pdfDisplay limits section titles to 80 characters and 20 titles", () => {
    const titles = Object.fromEntries(Array.from({ length: 25 }, (_, i) => [`s${i}`, "x".repeat(100)]));
    const d = pdfDisplay({ ...DEFAULT_FORMAT, sectionTitles: titles }).sectionTitles as Record<string, string>;
    expect(Object.keys(d).length).toBe(20);
    expect(Object.values(d).every((t) => t.length === 80)).toBe(true);
  });
});

describe("Reports with no date (current stock)", () => {
  const everything: ReportParams = { fromDate: "2025-10-01", toDate: "2025-10-31", asAtDate: "2025-10-31", businessId: "b1", projectId: "p1", customerId: null, supplierId: null, itemId: null, basis: "ACCRUAL", nonZeroOnly: false };

  it.each([["inventory-valuation"], ["low-stock"]])("%s has no date control, says 'As of now', and exports without a date", async (key) => {
    const user = userEvent.setup();
    renderAt(`/reports/${key}`);
    await screen.findByRole("heading", { level: 1 }, T);
    expect(screen.queryByLabelText("As at")).toBeNull();
    expect(screen.queryByLabelText("Period")).toBeNull();
    expect((await screen.findByText("As of now, 31 Oct 2025", {}, T))).toBeTruthy();
    const def = REPORTS.find((r) => r.key === key)!;
    const q = buildReportExportQuery(def, everything, null);
    for (const d of ["asAtDate", "fromDate", "toDate"]) expect(q[d]).toBeUndefined();
    await user.click(screen.getByRole("button", { name: /Export/ }));
    await user.click(screen.getByRole("menuitem", { name: "Excel" }));
    await waitFor(() => expect(exportCalls().length).toBe(1));
    const sent = exportCalls()[0];
    for (const d of ["asAtDate", "fromDate", "toDate", "display"]) expect(sent?.has(d)).toBe(false);
    for (const u of urls.filter((x) => x.startsWith("/api/reports/"))) expect(u).not.toMatch(/asAtDate|fromDate|toDate/);
  });

  it("Inventory Valuation Detail keeps its As at date", async () => {
    renderAt("/reports/inventory-valuation-detail");
    expect(await screen.findByLabelText("As at", {}, T)).toBeTruthy();
    expect(await screen.findByText("As at 31 Oct 2025", {}, T)).toBeTruthy();
  });
});

// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessProvider } from "../../../app/BusinessSwitcher.js";
import { ExportSection } from "./ExportSection.js";

const toastSuccess = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({ toast: { success: toastSuccess, error: vi.fn() } }));

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

let urls: string[];
let pdfCheck: { ok: boolean; count: number; samples: unknown[] };
let clicked: string[];

beforeEach(() => {
  localStorage.clear();
  urls = [];
  clicked = [];
  pdfCheck = { ok: true, count: 0, samples: [] };
  Object.assign(URL, { createObjectURL: () => "blob:x", revokeObjectURL: () => undefined });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    clicked.push(this.download);
  });
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    urls.push(url);
    if (url.startsWith("/api/companies")) return json([{ id: "co1", name: "Lotus Books", accountingBasis: "accrual" }]);
    if (url.startsWith("/api/businesses")) return json([{ id: "b1", companyId: "co1", name: "Main Store" }]);
    if (url.startsWith("/api/settings/today")) return json({ today: "2026-12-10", source: "test" });
    if (url.startsWith("/api/customers")) return json([{ id: "c1", name: "Pune School" }]);
    if (url.startsWith("/api/projects")) return json([]);
    if (url.startsWith("/api/items")) return json([]);
    if (url.includes("/pdf-check")) return json(pdfCheck);
    if (url.startsWith("/api/exports/")) {
      const name = url.split("?")[0]?.split("/").pop() ?? "x";
      const ext = new URL(url, "http://x").searchParams.get("format") ?? "csv";
      return new Response("data", { status: 200, headers: { "content-disposition": `attachment; filename="${name}-2026-12-10.${ext}"` } });
    }
    return json({}, 404);
  }));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function renderPage(): void {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <BusinessProvider>
        <ExportSection />
      </BusinessProvider>
    </QueryClientProvider>,
  );
}

const exportUrls = (): string[] => urls.filter((u) => u.startsWith("/api/exports/"));
const params = (url: string): URLSearchParams => new URL(url, "http://x").searchParams;

describe("Export section", () => {
  it("downloads a list as CSV with only the company and business, and toasts the file name", async () => {
    const user = userEvent.setup();
    renderPage();
    expect(screen.getByRole("heading", { level: 1, name: "Export" })).toBeTruthy();
    await screen.findByRole("option", { name: "Customers" });
    // A list takes no filters, and PDF is for reports only.
    expect(screen.queryByText("Narrow it down")).toBeNull();
    expect(screen.queryByLabelText("PDF")).toBeNull();
    await waitFor(() => expect(urls.some((u) => u.startsWith("/api/companies"))).toBe(true));
    await user.click(screen.getByRole("button", { name: "Download" }));
    await waitFor(() => expect(exportUrls()).toHaveLength(1));
    const url = exportUrls()[0] ?? "";
    expect(url.startsWith("/api/exports/customers?")).toBe(true);
    expect(Object.fromEntries(params(url))).toMatchObject({ format: "csv", companyId: "co1" });
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith("Downloaded customers-2026-12-10.csv"));
    expect(clicked).toEqual(["customers-2026-12-10.csv"]);
  });

  it("sends only the filters a report accepts (profit and loss: project, dates, basis; no customer)", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole("option", { name: "Customers" });
    await user.selectOptions(screen.getByLabelText("What"), "profit-and-loss");
    expect(screen.queryByLabelText("Customer")).toBeNull();
    expect(screen.getByLabelText("From")).toBeTruthy();
    await user.selectOptions(screen.getByLabelText("Count income and costs"), "CASH");
    await user.click(screen.getByLabelText("Excel"));
    await user.click(screen.getByRole("button", { name: "Download" }));
    await waitFor(() => expect(exportUrls()).toHaveLength(1));
    const url = exportUrls()[0] ?? "";
    expect(url.startsWith("/api/exports/profit-and-loss?")).toBe(true);
    expect(Object.fromEntries(params(url))).toEqual({ format: "xlsx", companyId: "co1", basis: "CASH" });
  });

  it("needs a customer for a customer statement and sends it", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole("option", { name: "Customers" });
    await user.selectOptions(screen.getByLabelText("What"), "customer-statement");
    expect((screen.getByRole("button", { name: "Download" }) as HTMLButtonElement).disabled).toBe(true);
    await screen.findByRole("option", { name: "Pune School" });
    await user.selectOptions(screen.getByLabelText(/^Customer/), "c1");
    await user.click(screen.getByRole("button", { name: "Download" }));
    await waitFor(() => expect(exportUrls()).toHaveLength(1));
    expect(params(exportUrls()[0] ?? "").get("customerId")).toBe("c1");
  });

  it("checks a PDF first and shows the ? warning, with Excel offered, when characters may not print", async () => {
    const user = userEvent.setup();
    pdfCheck = { ok: false, count: 1, samples: [{ column: "Customer", row: 2, text: "आशा", characters: ["आ"] }] };
    renderPage();
    await screen.findByRole("option", { name: "Customers" });
    await user.selectOptions(screen.getByLabelText("What"), "trial-balance");
    await user.click(screen.getByLabelText("PDF"));
    await user.click(screen.getByRole("button", { name: "Download" }));
    const warning = await screen.findByRole("alert");
    expect(warning.textContent).toContain("“?”");
    expect(warning.textContent).toContain("आशा");
    // The check ran, and no PDF was fetched.
    expect(urls.some((u) => u.startsWith("/api/exports/trial-balance/pdf-check"))).toBe(true);
    expect(exportUrls().filter((u) => !u.includes("/pdf-check"))).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Download Excel instead" }));
    await waitFor(() => expect(exportUrls().filter((u) => !u.includes("/pdf-check"))).toHaveLength(1));
    expect(params(exportUrls().filter((u) => !u.includes("/pdf-check"))[0] ?? "").get("format")).toBe("xlsx");
  });

  it("downloads the PDF straight away when the check is fine", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole("option", { name: "Customers" });
    await user.selectOptions(screen.getByLabelText("What"), "balance-sheet");
    await user.click(screen.getByLabelText("PDF"));
    await user.click(screen.getByRole("button", { name: "Download" }));
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith("Downloaded balance-sheet-2026-12-10.pdf"));
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

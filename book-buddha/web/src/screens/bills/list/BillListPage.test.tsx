// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessProvider } from "../../../app/BusinessSwitcher.js";
import type { PurchaseBill } from "../api.js";
import { BillListPage } from "./BillListPage.js";

const toast = vi.hoisted(() => ({ success: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

function bill(over: Partial<PurchaseBill> & Pick<PurchaseBill, "id" | "number">): PurchaseBill {
  return {
    businessId: "b1",
    supplierId: "s1",
    supplierInvoiceNumber: null,
    billDate: "2025-10-10",
    dueDate: "2025-11-30",
    notes: null,
    taxType: "NONE",
    taxRateBasisPoints: 0,
    paymentAccount: "PAYABLES",
    status: "FINALIZED",
    lines: [],
    subtotalPaise: 0,
    discountPaise: 0,
    extraChargePaise: 0,
    taxablePaise: 0,
    taxPaise: 0,
    roundOffPaise: 0,
    totalPaise: 0,
    paidPaise: 0,
    moneyAccount: null,
    paymentMode: null,
    paymentReference: null,
    beforeOpening: false,
    cancellationReason: null,
    ...over,
  };
}

// App "today" is 24/11/2025. Figures are the hand-worked ones: PB-001 18,000 and PB-002 2,500 + 450 GST = 2,950.
const BILLS: PurchaseBill[] = [
  bill({ id: "p1", number: "PB-001", supplierInvoiceNumber: "OM-77", totalPaise: 1800000, paidPaise: 1800000, supplierId: "s1" }),
  bill({ id: "p2", number: "PB-002", totalPaise: 295000, paidPaise: 295000, supplierId: "s2" }),
  bill({ id: "p3", number: "PB-003", status: "DRAFT", totalPaise: 50000, dueDate: null }),
  bill({ id: "p4", number: "PB-004", totalPaise: 120000, paidPaise: 20000, dueDate: "2025-11-01", supplierId: "s2" }),
  bill({ id: "p5", number: "PB-005", status: "CANCELLED", totalPaise: 70000 }),
  bill({ id: "p6", number: "PB-006", totalPaise: 90000, dueDate: "2025-12-30" }),
];

let list: unknown;
let listStatus: number;
/** Balances the fake server sends; by default what the real one works out for a posted bill (total less paid). */
let balanceOverride: Record<string, number>;
let finalizeResults: Array<{ status: number; body: unknown }>;
let calls: Array<{ method: string; url: string; body?: unknown }>;

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

beforeEach(() => {
  localStorage.clear();
  calls = [];
  list = BILLS;
  listStatus = 200;
  balanceOverride = {};
  finalizeResults = [{ status: 200, body: { journalEntry: {} } }];
  toast.success.mockClear();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ method: init?.method ?? "GET", url, ...(init?.body ? { body: JSON.parse(String(init.body)) } : {}) });
      if (url.startsWith("/api/companies")) return json([{ id: "co1", name: "Lotus Books", accountingBasis: "accrual" }]);
      if (url.startsWith("/api/businesses")) return json([{ id: "b1", companyId: "co1", name: "Main Store" }]);
      if (url.startsWith("/api/suppliers")) return json([{ id: "s1", companyId: "co1", name: "Om Publishers" }, { id: "s2", companyId: "co1", name: "Paper Mart" }]);
      if (url.startsWith("/api/settings/today")) return json({ today: "2025-11-24", source: "system" });
      if (url.includes("/finalize")) {
        const next = finalizeResults.length > 1 ? finalizeResults.shift() : finalizeResults[0];
        return json(next?.body, next?.status);
      }
      if (url.startsWith("/api/purchase-bills/balances")) {
        return json(
          (list as PurchaseBill[]).map((b) => ({
            id: b.id,
            paidPaise: b.paidPaise,
            returnedPaise: 0,
            creditUsedPaise: 0,
            balanceDuePaise: balanceOverride[b.id] ?? (b.status === "FINALIZED" ? b.totalPaise - b.paidPaise : 0),
          })),
        );
      }
      if (url.startsWith("/api/purchase-bills")) return json(listStatus === 200 ? list : { message: "boom" }, listStatus);
      return json({}, 404);
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function Where(): null {
  const loc = useLocation();
  (globalThis as { __where?: string }).__where = loc.pathname;
  return null;
}
const where = (): string => (globalThis as { __where?: string }).__where ?? "";

function renderPage(): void {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/bills"]}>
        <BusinessProvider>
          <Where />
          <BillListPage />
        </BusinessProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const tab = (name: string): HTMLElement => screen.getByRole("tab", { name: new RegExp(`^${name}\\s*\\d+$`) });
const rowFor = (no: string): HTMLElement => screen.getByRole("button", { name: no }).closest("tr") as HTMLElement;
const ready = async (): Promise<void> => {
  await screen.findByRole("tab", { name: /^All/ });
  await screen.findAllByText("Om Publishers", { selector: "td span" });
};

describe("Bill list: tabs and counts", () => {
  it("counts each tab from the rows and the app's date", async () => {
    renderPage();
    await ready();
    expect(tab("All").textContent).toBe("All6");
    expect(tab("Draft").textContent).toBe("Draft1");
    expect(tab("Unpaid").textContent).toBe("Unpaid2"); // PB-004 (part paid) and PB-006
    expect(tab("Overdue").textContent).toBe("Overdue1"); // PB-004: due 01/11/25, today 24/11/25
    expect(tab("Paid").textContent).toBe("Paid2"); // PB-001 and PB-002
    expect(tab("Cancelled").textContent).toBe("Cancelled1");
  });

  it("shows only the rows of the chosen tab", async () => {
    const user = userEvent.setup();
    renderPage();
    await ready();
    await user.click(tab("Paid"));
    expect(screen.getByRole("button", { name: "PB-001" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "PB-002" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "PB-004" })).toBeNull();
    await user.click(tab("Overdue"));
    expect(screen.getAllByRole("row")).toHaveLength(2); // header + PB-004
    expect(screen.getByRole("button", { name: "PB-004" })).toBeTruthy();
  });

  it("search and the supplier filter narrow the rows and the counts", async () => {
    const user = userEvent.setup();
    renderPage();
    await ready();
    await user.type(screen.getByRole("searchbox", { name: "Search bills" }), "om-77");
    expect(tab("All").textContent).toBe("All1");
    await user.clear(screen.getByRole("searchbox", { name: "Search bills" }));
    expect(screen.getByRole("combobox", { name: "Filter by supplier" }).getAttribute("data-slot")).toBe("select");
    await user.selectOptions(screen.getByRole("combobox", { name: "Filter by supplier" }), "s2");
    expect(tab("All").textContent).toBe("All2"); // PB-002 and PB-004
    await user.type(screen.getByRole("searchbox", { name: "Search bills" }), "zzz");
    expect(screen.getByText("No bills match these filters.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(tab("All").textContent).toBe("All6");
  });
});

describe("Bill list: rows", () => {
  it("shows the figures with Indian grouping and the server's balance", async () => {
    renderPage();
    await ready();
    const pb1 = within(rowFor("PB-001"));
    expect(pb1.getAllByText("18,000.00", { selector: "td" })).toHaveLength(2); // total and paid
    expect(pb1.getByText("Paid", { selector: "[data-slot=status]" })).toBeTruthy();
    expect(pb1.getByText("0.00")).toBeTruthy();
    expect(pb1.getByText("OM-77")).toBeTruthy();
    expect(pb1.getByText("Om Publishers")).toBeTruthy();
    expect(pb1.getByText("10/10/25")).toBeTruthy();
    const pb2 = within(rowFor("PB-002"));
    expect(pb2.getAllByText("2,950.00")).toHaveLength(2); // total and paid
    expect(pb2.getByText("Paid", { selector: "[data-slot=status]" })).toBeTruthy();
    const pb4 = within(rowFor("PB-004"));
    expect(pb4.getByText("1,000.00")).toBeTruthy(); // 1,200 - 200
    expect(pb4.getByText("Partly paid")).toBeTruthy();
    expect(pb4.getByText(/Overdue 23 days/)).toBeTruthy();
  });

  it("a bill paid at once shows Paid = its total in the list", async () => {
    list = [bill({ id: "p9", number: "PB-009", paymentAccount: "CASH", totalPaise: 295000, paidPaise: 0, supplierId: "s1" })];
    balanceOverride = { p9: 0 };
    renderPage();
    await ready();
    expect(within(rowFor("PB-009")).getAllByText("2,950.00", { selector: "td" })).toHaveLength(2); // total and paid
  });

  it("keeps Supplier on a narrow screen: the supplier's invoice no. column only shows from 1440px and Paid from 1280px", async () => {
    renderPage();
    await ready();
    const th = screen.getByRole("columnheader", { name: "Supplier's invoice no.", hidden: true });
    expect(th.className).toContain("hidden");
    expect(th.className).toContain("min-[1440px]:table-cell");
    expect(screen.getByRole("table", { hidden: true }).className).toContain("min-w-[696px]");
    const paid = screen.getByRole("columnheader", { name: "Paid (₹)", hidden: true });
    expect(paid.className).toContain("min-[1280px]:table-cell");
  });

  it("shows the server's balance even when it differs from total minus paid", async () => {
    balanceOverride = { p4: 777700 }; // total 1,200.00 less paid 200.00 would be 1,000.00
    renderPage();
    await ready();
    const pb4 = within(rowFor("PB-004"));
    expect(pb4.getByText("7,777.00")).toBeTruthy();
    expect(pb4.queryByText("1,000.00")).toBeNull();
    expect(calls.some((c) => c.url.startsWith("/api/purchase-bills/balances"))).toBe(true);
  });

  it("offers Post on a draft, Pay on what is owed, View on paid and cancelled", async () => {
    renderPage();
    await ready();
    expect(within(rowFor("PB-003")).getByRole("button", { name: "Post PB-003" }).textContent).toBe("Post");
    expect(within(rowFor("PB-004")).getByRole("button", { name: "Pay PB-004" }).textContent).toBe("Pay");
    expect(within(rowFor("PB-006")).getByRole("button", { name: "Pay PB-006" })).toBeTruthy();
    expect(within(rowFor("PB-001")).getByRole("button", { name: "View PB-001" })).toBeTruthy();
    expect(within(rowFor("PB-002")).getByRole("button", { name: "View PB-002" })).toBeTruthy();
    expect(within(rowFor("PB-005")).getByRole("button", { name: "View PB-005" })).toBeTruthy();
  });

  it("goes to the pay route, the view and the new-bill page", async () => {
    const user = userEvent.setup();
    renderPage();
    await ready();
    await user.click(screen.getByRole("button", { name: "Pay PB-004" }));
    expect(where()).toBe("/bills/p4/pay");
  });

  it("opens the bill from its number", async () => {
    const user = userEvent.setup();
    renderPage();
    await ready();
    await user.click(screen.getByRole("button", { name: "PB-001" }));
    expect(where()).toBe("/bills/p1");
  });

  it("New bill goes to /bills/new", async () => {
    const user = userEvent.setup();
    renderPage();
    await ready();
    await user.click(screen.getByRole("button", { name: "New bill" }));
    expect(where()).toBe("/bills/new");
  });
});

describe("Bill list: Post", () => {
  it("posts a draft once and refreshes", async () => {
    const user = userEvent.setup();
    renderPage();
    await ready();
    await user.click(screen.getByRole("button", { name: "Post PB-003" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("PB-003 posted."));
    expect(calls.filter((c) => c.url === "/api/purchase-bills/p3/finalize")).toHaveLength(1);
  });

  it("asks once for a confirmation and retries with the flag", async () => {
    finalizeResults = [
      { status: 409, body: { code: "CONFIRMATION_REQUIRED", message: "confirm", details: { needs: ["BACKDATED_MONTH"] } } },
      { status: 200, body: { journalEntry: {} } },
    ];
    const user = userEvent.setup();
    renderPage();
    await ready();
    await user.click(screen.getByRole("button", { name: "Post PB-003" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("checkbox"));
    await user.click(within(dialog).getByRole("button", { name: "Post anyway" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    const posts = calls.filter((c) => c.url === "/api/purchase-bills/p3/finalize");
    expect(posts).toHaveLength(2);
    expect(posts[0]?.body).toEqual({});
    expect(posts[1]?.body).toEqual({ confirmBackdatedMonth: true });
  });

  it("shows the server's refusal in place", async () => {
    finalizeResults = [{ status: 400, body: { message: "The bill has no lines." } }];
    const user = userEvent.setup();
    renderPage();
    await ready();
    await user.click(screen.getByRole("button", { name: "Post PB-003" }));
    expect((await screen.findByRole("alert")).textContent).toBe("The bill has no lines.");
  });
});

describe("Bill list: states", () => {
  it("shows the empty state with a New bill button when there are none", async () => {
    list = [];
    renderPage();
    expect(await screen.findByRole("heading", { name: "No bills yet" })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "New bill" })).toHaveLength(1);
  });

  it("shows fixed words when the list cannot load, and retries", async () => {
    listStatus = 500;
    const user = userEvent.setup();
    renderPage();
    expect(await screen.findByRole("heading", { name: "Couldn't load your bills" })).toBeTruthy();
    expect(screen.queryByText("boom")).toBeNull();
    listStatus = 200;
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("tab", { name: /^All/ })).toBeTruthy();
  });

  it("has one h1 and real column headers", async () => {
    renderPage();
    await ready();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toContain("Supplier's invoice no.");
  });
});

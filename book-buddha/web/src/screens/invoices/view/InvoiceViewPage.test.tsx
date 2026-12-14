// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessProvider } from "../../../app/BusinessSwitcher.js";
import { InvoiceViewPage } from "./InvoiceViewPage.js";
import type { InvoiceDetail } from "./api.js";

const toast = vi.hoisted(() => ({ success: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

// Figures are deliberately NOT qty x rate: the page must show the server's numbers, never work its own.
const TOTALS = {
  subtotalPaise: 1234567,
  discountPaise: 10000,
  extraChargePaise: 5000,
  taxablePaise: 1229567,
  taxType: "CGST_SGST" as const,
  lines: [{ amountPaise: 777700 }, { amountPaise: 456867 }],
  groups: [{ rateBasisPoints: 1800, taxablePaise: 1229567, taxPaise: 221322, cgstPaise: 110661, sgstPaise: 110661, igstPaise: 0 }],
  taxPaise: 221322,
  preRoundTotalPaise: 1450889,
  roundOffPaise: 11,
  totalPaise: 1450900,
};

function make(over: Partial<InvoiceDetail> = {}): InvoiceDetail {
  return {
    id: "i1",
    number: "INV-004/25-26",
    businessId: "b1",
    customerId: "c1",
    invoiceDate: "2025-10-22",
    dueDate: "2025-11-21",
    discountPaise: 10000,
    extraChargePaise: 5000,
    notes: "Thank you for your order.",
    paymentTerms: "Net 30",
    taxType: "CGST_SGST",
    taxRateBasisPoints: 1800,
    roundOffPaise: 11,
    projectId: "f1",
    buyerName: "Asha",
    buyerContact: "98765",
    paymentAccount: "RECEIVABLES",
    moneyAccount: "CASH",
    paymentMode: null,
    paymentReference: null,
    status: "FINALIZED",
    lines: [
      { id: "l1", description: "Maths book", quantity: 3, unitPricePaise: 25000, taxRateBasisPoints: 1800 },
      { id: "l2", description: "Atlas", quantity: 2, unitPricePaise: 10000 },
    ],
    totals: TOTALS,
    paidPaise: 123400,
    creditedPaise: 5600,
    balanceDuePaise: 1321900,
    listStatus: "PARTLY_PAID",
    ...over,
  };
}

let invoice: InvoiceDetail | { status: number; body: unknown };
let payments: unknown;
let creditNotes: unknown;
let cancelResult: { status: number; body: unknown };
let calls: Array<{ method: string; url: string }>;
let deliveries: unknown;

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

beforeEach(() => {
  localStorage.clear();
  calls = [];
  deliveries = [];
  invoice = make();
  payments = [];
  creditNotes = [];
  cancelResult = { status: 200, body: { reversalEntry: {} } };
  toast.success.mockClear();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      calls.push({ method, url });
      if (url.startsWith("/api/companies")) return json([{ id: "co1", name: "Lotus Books", accountingBasis: "accrual" }]);
      if (url.startsWith("/api/businesses")) return json([{ id: "b1", companyId: "co1", name: "Main Store" }]);
      if (url.startsWith("/api/customers")) return json([{ id: "c1", companyId: "co1", name: "Sunrise Public School" }]);
      if (url.startsWith("/api/projects")) return json([{ id: "f1", companyId: "co1", name: "Book fair Oct" }]);
      if (url.startsWith("/api/settings/today")) return json({ today: "2025-11-24", source: "system" });
      if (url.startsWith("/api/bank-accounts")) return json({ bankAccounts: [{ code: "HDFC", name: "HDFC Current" }] });
      if (url.startsWith("/api/payment-modes")) return json({ paymentModes: [{ code: "UPI", label: "UPI" }] });
      if (url.startsWith("/api/invoices/i1/payments")) return json(payments);
      if (url.startsWith("/api/invoices/i1/returnable")) return json([]);
      if (url.startsWith("/api/invoices/i1/subscription")) return json(deliveries);
      if (url.startsWith("/api/invoices/i1/cancel")) return json(cancelResult.body, cancelResult.status);
      if (url.startsWith("/api/invoices/")) {
        if ("totals" in invoice || "number" in invoice) return json(invoice);
        return json((invoice as { body: unknown }).body, (invoice as { status: number }).status);
      }
      if (url.startsWith("/api/credit-notes")) return json(creditNotes);
      if (url.startsWith("/api/attachments")) return json([]);
      if (url.startsWith("/api/audit-events")) return json([{ action: "INVOICE_FINALIZED", entityId: "i1", occurredAt: "2025-10-22T09:30:00.000Z" }]);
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
  (globalThis as { __where?: string }).__where = loc.pathname + loc.search;
  return null;
}
const where = (): string => (globalThis as { __where?: string }).__where ?? "";

function renderPage(): void {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/invoices/i1"]}>
        <BusinessProvider>
          <Where />
          <Routes>
            <Route path="/invoices/:id" element={<InvoiceViewPage />}>
              <Route path="pay" element={null} />
            </Route>
            <Route path="/invoices/:id/edit" element={<p>Editor page</p>} />
            <Route path="/quotations/:id/edit" element={<p>Quotation editor page</p>} />
            <Route path="/invoices" element={<p>Invoice list page</p>} />
            <Route path="/challans/new" element={<p>New challan page</p>} />
            <Route path="/challans/:id" element={<p>Challan page</p>} />
            <Route path="/credit-notes/new" element={<p>New credit note page</p>} />
          </Routes>
        </BusinessProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const loaded = (): Promise<HTMLElement> => screen.findByRole("heading", { name: "INV-004/25-26" });
const button = (name: string | RegExp): HTMLElement | null => screen.queryByRole("button", { name });

describe("Invoice view: figures", () => {
  it("leads back to the Invoices list (11.3)", async () => {
    renderPage();
    await loaded();
    expect(screen.getByRole("link", { name: "Invoices" }).getAttribute("href")).toBe("/invoices");
  });

  it("shows the server's lines, totals, paid, credited and balance without working any out", async () => {
    renderPage();
    await loaded();
    const doc = screen.getByRole("article");
    expect(within(doc).getByText("7,777.00")).toBeTruthy(); // not 3 x 250 = 750
    expect(within(doc).getByText("4,568.67")).toBeTruthy();
    const totals = within(doc).getByRole("region", { name: "Totals" });
    const row = (label: string): string => totals.textContent?.match(new RegExp(`${label}([-()\\d,.]+)`))?.[1] ?? "";
    expect(row("Subtotal")).toBe("12,345.67");
    expect(row("Discount")).toBe("(100.00)");
    expect(row("Extra charge")).toBe("50.00");
    expect(row("CGST 9%")).toBe("1,106.61");
    expect(row("SGST 9%")).toBe("1,106.61");
    expect(row("Round off")).toBe("0.11");
    expect(row("Total")).toBe("14,509.00");
    expect(row("Paid")).toBe("1,234.00");
    expect(row("Credited")).toBe("56.00");
    expect(row("Balance due")).toBe("13,219.00");
    expect(await within(doc).findByText("Sunrise Public School")).toBeTruthy();
    expect(await within(doc).findByText("Book fair Oct")).toBeTruthy();
    expect(within(doc).getByText("Asha · 98765")).toBeTruthy();
    expect(within(doc).getByText("22/10/25")).toBeTruthy();
    expect(within(doc).getByText("Thank you for your order.")).toBeTruthy();
  });

  it("shows the status chip and an overdue note", async () => {
    renderPage();
    await loaded();
    expect(screen.getByText("Partly paid")).toBeTruthy();
    await screen.findByText("Overdue by 3 days");
  });

  it("marks the document for print and gives a PAID mark when paid", async () => {
    invoice = make({ listStatus: "PAID", balanceDuePaise: 0, paidPaise: 1450900 });
    renderPage();
    await loaded();
    const doc = screen.getByRole("article");
    expect(doc.classList.contains("invoice-print-doc")).toBe(true);
    expect(doc.querySelector(".invoice-print-mark")?.textContent).toBe("PAID");
    expect(document.querySelector(".invoice-view-page")).not.toBeNull();
  });
});

describe("Invoice view: previous subscription balance", () => {
  const SETTLED = {
    lines: [],
    totals: { ...TOTALS, subtotalPaise: 0, discountPaise: 0, extraChargePaise: 0, taxablePaise: 0, taxType: "NONE" as const, lines: [], groups: [], taxPaise: 0, preRoundTotalPaise: 12000, subscriptionSettlementsPaise: 12000, roundOffPaise: 0, totalPaise: 12000 },
    discountPaise: 0, extraChargePaise: 0, paidPaise: 0, creditedPaise: 0, balanceDuePaise: 12000, listStatus: "ISSUED" as const,
    subscriptionSettlements: [{ invoiceLineId: 9, amountPaise: 12000, invoiceNumber: "INV-004/25-26", itemName: "Sunrise Monthly" }],
  };

  it("shows a row naming the settled invoice and magazine with the server's amount, and a totals row", async () => {
    invoice = make(SETTLED);
    renderPage();
    await loaded();
    const doc = screen.getByRole("article");
    const table = within(doc).getByRole("table");
    const row = within(table).getByText("Previous subscription balance — INV-004/25-26 · Sunrise Monthly").closest("tr") as HTMLElement;
    expect(within(row).getByText("120.00")).toBeTruthy();
    const totals = within(doc).getByRole("region", { name: "Totals" });
    expect(totals.textContent).toMatch(/Previous subscription balance120\.00/);
    expect(totals.textContent).toMatch(/Balance due120\.00/);
  });

  it("shows a give-back as a negative amount", async () => {
    invoice = make({
      ...SETTLED,
      subscriptionSettlements: [{ invoiceLineId: 9, amountPaise: -6000, invoiceNumber: "INV-004/25-26", itemName: "Sunrise Monthly" }],
      totals: { ...SETTLED.totals, subscriptionSettlementsPaise: -6000, preRoundTotalPaise: -6000, totalPaise: -6000 },
    });
    renderPage();
    await loaded();
    const row = within(screen.getByRole("table")).getByText("Previous subscription balance — INV-004/25-26 · Sunrise Monthly").closest("tr") as HTMLElement;
    expect(row.textContent).toContain("(60.00)");
  });

  it("shows nothing extra when the invoice has no such rows", async () => {
    renderPage();
    await loaded();
    expect(screen.queryByText(/Previous subscription balance/)).toBeNull();
  });
});

describe("Invoice view: actions by state", () => {
  it("issued: receive payment, new credit note, cancel", async () => {
    invoice = make({ listStatus: "ISSUED", paidPaise: 0, creditedPaise: 0, balanceDuePaise: 1450900 });
    renderPage();
    await loaded();
    expect(button("Receive payment")).not.toBeNull();
    expect(button("New credit note")).not.toBeNull();
    expect(button("Cancel invoice…")).not.toBeNull();
  });

  it("partly paid: same three", async () => {
    renderPage();
    await loaded();
    expect(button("Receive payment")).not.toBeNull();
    expect(button("New credit note")).not.toBeNull();
    expect(button("Cancel invoice…")).not.toBeNull();
  });

  it("paid: no receive payment", async () => {
    invoice = make({ listStatus: "PAID", balanceDuePaise: 0 });
    renderPage();
    await loaded();
    expect(button("Receive payment")).toBeNull();
    expect(button("New credit note")).not.toBeNull();
    expect(button("Cancel invoice…")).not.toBeNull();
  });

  it("cancelled: read-only with the reversal note and only Print", async () => {
    invoice = make({ status: "CANCELLED", listStatus: "CANCELLED", balanceDuePaise: 0 });
    renderPage();
    await loaded();
    expect(button("Receive payment")).toBeNull();
    expect(button("New credit note")).toBeNull();
    expect(button("Cancel invoice…")).toBeNull();
    expect(button("More")).toBeNull();
    expect(button("Print")).not.toBeNull();
    expect(screen.getAllByText("Cancelled — a reversal was posted.").length).toBeGreaterThan(0);
    expect(screen.getByRole("article").querySelector(".invoice-print-mark")?.textContent).toBe("CANCELLED");
  });

  it("paid in cash at the time: shows the note with account, mode and reference", async () => {
    invoice = make({ paymentAccount: "CASH", moneyAccount: "HDFC", paymentMode: "UPI", paymentReference: "UTR123", listStatus: "PAID", balanceDuePaise: 0 });
    renderPage();
    await loaded();
    expect(screen.getByText("Paid in cash/bank at the time")).toBeTruthy();
    await screen.findByText(/Account: HDFC Current · Mode: UPI · Reference: UTR123/);
  });

  it("Receive payment opens the side panel at /invoices/:id/pay", async () => {
    renderPage();
    await loaded();
    await userEvent.click(button("Receive payment")!);
    expect(await screen.findByRole("dialog", { name: "Receive payment" })).toBeTruthy();
    expect(where()).toBe("/invoices/i1/pay");
  });

  it("New credit note goes to the new credit note page for this invoice", async () => {
    renderPage();
    await loaded();
    await userEvent.click(button("New credit note")!);
    await screen.findByText("New credit note page");
    expect(where()).toBe("/credit-notes/new?invoiceId=i1");
  });

  it("offers 'Return goods and refund now' only on an issued, paid-at-once (cash) invoice", async () => {
    invoice = make({ paymentAccount: "CASH", listStatus: "PAID", balanceDuePaise: 0 });
    renderPage();
    await loaded();
    expect(button("Return goods and refund now")).not.toBeNull();
    cleanup();
    invoice = make({ paymentAccount: "RECEIVABLES" });
    renderPage();
    await loaded();
    expect(button("Return goods and refund now")).toBeNull();
    cleanup();
    invoice = make({ paymentAccount: "CASH", status: "CANCELLED", listStatus: "CANCELLED", balanceDuePaise: 0 });
    renderPage();
    await loaded();
    expect(button("Return goods and refund now")).toBeNull();
  });

  it("'Return goods and refund now' opens the side panel", async () => {
    invoice = make({ paymentAccount: "CASH", listStatus: "PAID", balanceDuePaise: 0 });
    renderPage();
    await loaded();
    await userEvent.click(button("Return goods and refund now")!);
    expect(await screen.findByText("Invoice INV-004/25-26 (paid at the time)")).toBeTruthy();
  });
});

describe("Invoice view: cancel", () => {
  it("asks first, posts the cancel, then names the number", async () => {
    renderPage();
    await loaded();
    await userEvent.click(button("Cancel invoice…")!);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Cancel INV-004/25-26?")).toBeTruthy();
    expect(within(dialog).getByText("This posts a reversal dated today. The invoice number is kept and never reused.")).toBeTruthy();
    expect(calls.some((c) => c.url.includes("/cancel"))).toBe(false);
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel invoice" }));
    await waitFor(() => expect(calls.filter((c) => c.method === "POST" && c.url === "/api/invoices/i1/cancel")).toHaveLength(1));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("INV-004/25-26 cancelled. A reversal was posted."));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("shows the server's refusal text inside the dialog and posts nothing else", async () => {
    cancelResult = { status: 400, body: { error: "An invoice with recorded payments or applied credits cannot be cancelled.", code: "BAD_REQUEST" } };
    renderPage();
    await loaded();
    await userEvent.click(button("Cancel invoice…")!);
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel invoice" }));
    expect((await within(dialog).findByRole("alert")).textContent).toBe("An invoice with recorded payments or applied credits cannot be cancelled.");
    expect(toast.success).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole("button", { name: "Keep invoice" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});

describe("Invoice view: tabs", () => {
  it("counts payments, credit notes and attachments, shows cancelled receipts marked", async () => {
    payments = [
      { id: "p1", invoiceId: "i1", amountPaise: 100000, paidAt: "2025-10-25", cancelledAt: null, moneyAccount: "HDFC", paymentMode: "UPI", paymentReference: "R1" },
      { id: "p2", invoiceId: "i1", amountPaise: 23400, paidAt: "2025-10-26", cancelledAt: "2025-10-31", moneyAccount: "CASH", paymentMode: null, paymentReference: null },
    ];
    creditNotes = [{ id: "cn1", number: "CN-001/25-26", status: "FINALIZED", createdAt: "2025-10-23", totalPaise: 5600 }];
    renderPage();
    await loaded();
    const paymentsTab = await screen.findByRole("tab", { name: "Payments (2)" });
    expect(paymentsTab).toBeTruthy();
    expect(await screen.findByRole("tab", { name: "Credit notes (1)" })).toBeTruthy();
    expect(await screen.findByRole("tab", { name: "Attachments (0)" })).toBeTruthy();
    expect(screen.getByText("Cancelled 31/10/25")).toBeTruthy();
    expect(screen.getByText("HDFC Current")).toBeTruthy();
    await userEvent.click(screen.getByRole("tab", { name: "Credit notes (1)" }));
    const link = await screen.findByRole("link", { name: "CN-001/25-26" });
    expect(link.getAttribute("href")).toBe("/credit-notes/cn1");
    await userEvent.click(screen.getByRole("tab", { name: "History" }));
    expect(await screen.findByText("Invoice finalized")).toBeTruthy();
  });
});

describe("Invoice view: other states", () => {
  it("a draft goes to the editor", async () => {
    invoice = make({ status: "DRAFT", listStatus: "DRAFT" });
    renderPage();
    await screen.findByText("Editor page");
    expect(where()).toBe("/invoices/i1/edit");
  });

  it("a quotation goes to the quotation editor", async () => {
    invoice = make({ status: "QUOTATION", listStatus: "QUOTATION" });
    renderPage();
    await screen.findByText("Quotation editor page");
  });

  it("an unknown id shows not found with a link back", async () => {
    invoice = { status: 404, body: { error: "Invoice i1 was not found.", code: "NOT_FOUND" } };
    renderPage();
    expect(await screen.findByText("This invoice was not found.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Back to Invoices" }).getAttribute("href")).toBe("/invoices");
  });

  it("shows a loading status first", () => {
    renderPage();
    expect(screen.getByText("Loading invoice")).toBeTruthy();
  });
});

describe("Invoice view: subscription deliveries", () => {
  beforeEach(() => {
    invoice = make({ subscriptionFrom: "2026-04-01", subscriptionTo: "2027-03-31", discountPaise: 0, extraChargePaise: 0, taxType: "NONE", taxRateBasisPoints: 0 });
    deliveries = [
      {
        invoiceLineId: 1, itemId: "it2", itemName: "Wisdom Monthly", ordered: 24, delivered: 7, pending: 17,
        challans: [
          { id: "ch1", number: "CH-001/26-27", challanDate: "2026-05-02", copies: 4, status: "FINALIZED" },
          { id: "ch2", number: "CH-002/26-27", challanDate: "2026-06-02", copies: 3, status: "DRAFT" },
        ],
      },
    ];
  });

  it("shows Ordered, Delivered and Pending from the subscription route, each challan as a link, and New challan", async () => {
    renderPage();
    await loaded();
    const table = await screen.findByRole("table", { name: "Deliveries" });
    const row = within(table).getByText("Wisdom Monthly").closest("tr")!;
    const cells = Array.from(row.querySelectorAll("td")).map((c) => c.textContent);
    expect(cells).toEqual(["Wisdom Monthly", "24", "7", "17"]);
    expect(calls.some((c) => c.url.startsWith("/api/invoices/i1/subscription"))).toBe(true);
    const link = screen.getByRole("link", { name: "CH-001/26-27" });
    expect(link.getAttribute("href")).toBe("/challans/ch1");
    expect(screen.getByRole("link", { name: "CH-002/26-27" }).getAttribute("href")).toBe("/challans/ch2");
    expect(screen.getByText("Finalized")).toBeTruthy();
    expect(screen.getByText("Draft")).toBeTruthy();
    expect(screen.getByRole("link", { name: "New challan" }).getAttribute("href")).toBe("/challans/new?invoiceId=i1");
  });

  it("New challan is offered only on a finalised invoice", async () => {
    invoice = make({ status: "CANCELLED", listStatus: "CANCELLED", subscriptionFrom: "2026-04-01", subscriptionTo: "2027-03-31" });
    renderPage();
    await loaded();
    await screen.findByRole("table", { name: "Deliveries" });
    expect(screen.queryByRole("link", { name: "New challan" })).toBeNull();
  });

  it("an ordinary invoice never asks for deliveries and shows no Deliveries table", async () => {
    invoice = make();
    renderPage();
    await loaded();
    expect(screen.queryByRole("table", { name: "Deliveries" })).toBeNull();
    expect(calls.some((c) => c.url.includes("/subscription"))).toBe(false);
  });
});

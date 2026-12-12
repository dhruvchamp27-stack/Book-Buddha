// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessProvider } from "../../../app/BusinessSwitcher.js";
import { InvoiceEditorPage } from "./InvoiceEditorPage.js";

// jsdom's AbortSignal is not the one Node's Request accepts; a real navigation builds a Request.
const NodeRequest = globalThis.Request;
beforeAll(() => {
  globalThis.Request = class extends NodeRequest {
    constructor(input: RequestInfo | URL, init?: RequestInit) {
      super(input, init ? { ...init, signal: null } : init);
    }
  } as typeof Request;
});
afterAll(() => {
  globalThis.Request = NodeRequest;
});

interface Call { method: string; path: string; body: Record<string, unknown> | undefined }
interface Fake {
  calls: Call[];
  stored: Record<string, unknown> | undefined;
  previewStatus: number;
  finalize: Array<{ status: number; body: Record<string, unknown> }>;
  invoices: Record<string, Record<string, unknown>>;
}
let fake: Fake;
// Lists the fake serves; "+ New customer" and "+ New item" add to them, like the real server.
let customerList: Array<Record<string, unknown>>;
let itemList: Array<Record<string, unknown>>;

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const TOTALS = {
  subtotalPaise: 200000, discountPaise: 0, extraChargePaise: 0, taxablePaise: 200000, taxType: "CGST_SGST",
  groups: [{ rateBasisPoints: 1800, taxablePaise: 200000, taxPaise: 36000, cgstPaise: 18000, sgstPaise: 18000, igstPaise: 0 }],
  taxPaise: 36000, preRoundTotalPaise: 236000, roundOffPaise: 0, totalPaise: 236000, lines: [{ amountPaise: 200000 }],
};

beforeEach(() => {
  localStorage.clear();
  fake = { calls: [], stored: undefined, previewStatus: 200, finalize: [], invoices: {} };
  customerList = [
    { id: "c1", name: "Raman", active: true }, { id: "c2", name: "Sunrise School", active: true }, { id: "c3", name: "Old Co", active: false },
  ];
  itemList = [{ id: "it1", name: "Atlas of India", description: null, sellingPricePaise: 45000, defaultTaxRateBasisPoints: 1200, active: true }];
  vi.stubGlobal("fetch", vi.fn(async (input: string, init?: RequestInit) => {
    const url = new URL(input, "http://x");
    const path = url.pathname.replace(/^\/api/, "");
    const method = init?.method ?? "GET";
    const body = init?.body === undefined ? undefined : (JSON.parse(String(init.body)) as Record<string, unknown>);
    fake.calls.push({ method, path: path + url.search, body });
    if (method === "GET") {
      if (path === "/companies") return json([{ id: "co1", name: "Lotus Books", accountingBasis: "ACCRUAL" }]);
      if (path === "/businesses") return json([{ id: "b1", companyId: "co1", name: "Lotus Books" }]);
      if (path === "/settings/today") return json({ today: "2025-10-22", source: "setting" });
      if (path === "/customers/duplicates") return json([]);
      if (path === "/customers") return json(customerList);
      if (path === "/projects") return json([{ id: "f1", name: "Book fair Oct", customerId: "c2", active: true }]);
      if (path === "/items") return json(itemList);
      if (path === "/bank-accounts") return json({ bankAccounts: [{ code: "BANK", name: "Bank", type: "ASSET", active: true }] });
      if (path === "/payment-modes") return json({ paymentModes: [{ code: "UPI", label: "UPI", active: true }] });
      const m = /^\/invoices\/([^/]+)$/.exec(path);
      if (m !== null) {
        const inv = fake.invoices[m[1]!] ?? (m[1] === "i1" || m[1] === "q1" ? fake.stored : undefined);
        return inv === undefined ? json({ error: "not found" }, 404) : json(inv);
      }
      return json({}, 404);
    }
    if (method === "POST" && path === "/customers") {
      customerList.push({ id: "c9", name: String(body?.name), active: true });
      return json({ id: "c9" }, 201);
    }
    if (method === "POST" && path === "/items") {
      itemList.push({
        id: "it9", name: String(body?.name), description: null, sellingPricePaise: body?.sellingPricePaise ?? null,
        defaultTaxRateBasisPoints: null, active: true,
      });
      return json({ id: "it9" }, 201);
    }
    if (path === "/invoices/preview") return fake.previewStatus === 200 ? json(TOTALS) : json({ error: "gone" }, fake.previewStatus);
    if (method === "POST" && path === "/invoices") {
      fake.stored = { ...body, id: String(body?.id ?? "i1"), number: "INV-001/25-26", roundOffPaise: 0, beforeOpening: false };
      return json({ id: "i1", number: "INV-001/25-26" }, 201);
    }
    if (method === "POST" && path === "/quotations") {
      // Like the server: the quotation takes the id the form sent.
      fake.stored = { ...body, id: "q1", number: "QUO-001/25-26", roundOffPaise: 0, beforeOpening: false };
      return json({ id: "q1", number: "QUO-001/25-26" }, 201);
    }
    if (method === "PUT") return json({ ok: true });
    if (path.endsWith("/finalize")) {
      const next = fake.finalize.shift() ?? { status: 200, body: { journalEntry: {} } };
      return json(next.body, next.status);
    }
    return json({}, 404);
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function setup(at = "/invoices/new") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(
    [
      { path: "/invoices", element: <p>Invoice list</p> },
      { path: "/invoices/new", element: <InvoiceEditorPage /> },
      { path: "/invoices/:id/edit", element: <InvoiceEditorPage /> },
      { path: "/invoices/:id", element: <p>Invoice view</p> },
      { path: "/quotations/new", element: <InvoiceEditorPage mode="quotation" /> },
      { path: "/quotations/:id/edit", element: <InvoiceEditorPage mode="quotation" /> },
      { path: "/quotations", element: <p>Quotation list</p> },
    ],
    { initialEntries: [at] },
  );
  render(
    <QueryClientProvider client={client}>
      <BusinessProvider>
        <RouterProvider router={router} />
      </BusinessProvider>
    </QueryClientProvider>,
  );
  return router;
}

async function ready(at?: string) {
  const router = setup(at);
  const user = userEvent.setup();
  await screen.findByLabelText(/^Customer/);
  await waitFor(() => expect(within(screen.getByLabelText(/^Customer/)).queryByText("Raman")).toBeTruthy());
  await waitFor(() => expect(fake.calls.some((c) => c.path.startsWith("/businesses"))).toBe(true));
  return { router, user };
}

async function fillFirstLine(user: ReturnType<typeof userEvent.setup>, customer = "c1") {
  await user.selectOptions(screen.getByLabelText(/^Customer/), customer);
  await user.type(screen.getByLabelText("Description, line 1"), "Atlas");
  await user.clear(screen.getByLabelText("Quantity, line 1"));
  await user.type(screen.getByLabelText("Quantity, line 1"), "50");
  await user.type(screen.getByLabelText("Rate, line 1"), "40");
}

async function setupAndWaitForProject(): Promise<void> {
  setup("/invoices/new?projectId=f1");
  await waitFor(() => expect((screen.getByLabelText("Project (optional)") as HTMLSelectElement).value).toBe("f1"));
  const customer = screen.getByLabelText(/^Customer/) as HTMLSelectElement;
  await waitFor(() => expect(customer.value).toBe("c2"));
  expect(customer.disabled).toBe(true);
}

const writes = (): Call[] => fake.calls.filter((c) => c.method !== "GET" && c.path !== "/invoices/preview");

describe("Invoice editor", () => {
  it("shows the number rule, the Draft chip and hides inactive customers", async () => {
    await ready();
    expect(screen.getByText("Number: given when you first save")).toBeTruthy();
    expect(screen.getByText("Not posted yet")).toBeTruthy();
    expect(within(screen.getByLabelText(/^Customer/)).queryByText("Old Co")).toBeNull();
  });

  it("Enter in the last cell adds a line; a line can be removed", async () => {
    const { user } = await ready();
    await user.type(screen.getByLabelText("GST percent, line 1"), "{Enter}");
    expect(screen.getByLabelText("Description, line 2")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Remove line 2" }));
    expect(screen.queryByLabelText("Description, line 2")).toBeNull();
  });

  it("Terms sets the due date; editing the due date flips Terms to Custom", async () => {
    const { user } = await ready();
    await user.selectOptions(screen.getByLabelText("Terms"), "Net 30");
    expect((screen.getByLabelText("Due date") as HTMLInputElement).value).toBe("21/11/25");
    const due = screen.getByLabelText("Due date");
    await user.clear(due);
    await user.type(due, "25/11/25");
    expect((screen.getByLabelText("Terms") as HTMLSelectElement).value).toBe("CUSTOM");
  });

  it("picking a project locks the customer to the project's customer and shows the note and buyer fields", async () => {
    const { user } = await ready();
    await user.selectOptions(screen.getByLabelText("Project (optional)"), "f1");
    const customer = screen.getByLabelText(/^Customer/) as HTMLSelectElement;
    expect(customer.value).toBe("c2");
    expect(customer.disabled).toBe(true);
    expect(screen.getByText("Project invoices go to the project's customer")).toBeTruthy();
    expect(screen.getByLabelText("Buyer name")).toBeTruthy();
  });

  it("opens with the project set and the customer locked when the address has ?projectId=", async () => {
    await setupAndWaitForProject();
  });

  it("picking an item fills the description and price", async () => {
    const { user } = await ready();
    await user.selectOptions(screen.getByLabelText("Item, line 1"), "it1");
    expect((screen.getByLabelText("Description, line 1") as HTMLInputElement).value).toBe("Atlas of India");
    expect((screen.getByLabelText("Rate, line 1") as HTMLInputElement).value).toBe("450.00");
  });

  it("picking an item with a GST rate fills the line GST % and sets the tax type with a note", async () => {
    const { user } = await ready();
    await user.selectOptions(screen.getByLabelText("Item, line 1"), "it1");
    expect((screen.getByLabelText("GST percent, line 1") as HTMLInputElement).value).toBe("12");
    expect((screen.getByLabelText("GST") as HTMLSelectElement).value).toBe("CGST_SGST");
    expect(screen.getByText(/Tax type set from the item/)).toBeTruthy();
  });

  it("renders the bank list when the cache holds the wizard's wrapped shape", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    client.setQueryData(["bank-accounts", "co1"], { bankAccounts: [{ code: "HDFC", name: "HDFC Current", type: "ASSET", active: true }] });
    const router = createMemoryRouter([{ path: "/invoices/new", element: <InvoiceEditorPage /> }], { initialEntries: ["/invoices/new"] });
    render(<QueryClientProvider client={client}><BusinessProvider><RouterProvider router={router} /></BusinessProvider></QueryClientProvider>);
    const user = userEvent.setup();
    await user.click(await screen.findByLabelText("Paid now"));
    expect(await screen.findByRole("option", { name: "HDFC Current" })).toBeTruthy();
  });

  it("Save draft on a double click POSTs once, then moves to the edit page and says the number", async () => {
    const { user, router } = await ready();
    await fillFirstLine(user);
    await user.dblClick(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/invoices/i1/edit"));
    expect(writes().filter((c) => c.method === "POST")).toHaveLength(1);
    expect(typeof writes()[0]!.body!.id).toBe("string");
    expect("number" in writes()[0]!.body!).toBe(false);
    expect(await screen.findByText("Draft saved as INV-001/25-26.")).toBeTruthy();
    expect(screen.getByText("Number: INV-001/25-26")).toBeTruthy();
  });

  it("blocks bad input, shows the problem and focuses the first field", async () => {
    const { user } = await ready();
    await user.click(screen.getByRole("button", { name: "Save draft" }));
    expect(await screen.findByText("Choose a customer.")).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText(/^Customer/));
    expect(screen.getByLabelText(/^Customer/).getAttribute("aria-describedby")).toContain("inv-customer-error");
    expect(writes()).toHaveLength(0);
  });

  it("Issue on a new form is a POST then a finalize", async () => {
    const { user, router } = await ready();
    await fillFirstLine(user);
    await user.click(screen.getByRole("button", { name: "Issue invoice" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/invoices/i1"));
    expect(writes().map((c) => `${c.method} ${c.path}`)).toEqual(["POST /invoices", "POST /invoices/i1/finalize"]);
  });

  it("a CONFIRMATION_REQUIRED answer opens one dialog, then retries with the flags", async () => {
    fake.finalize.push({ status: 400, body: { error: "Confirm", code: "CONFIRMATION_REQUIRED", details: { needs: ["BACKDATED_MONTH", "BEFORE_OPENING"], openingDate: "2025-10-01" } } });
    const { user, router } = await ready();
    await fillFirstLine(user);
    await user.click(screen.getByRole("button", { name: "Issue invoice" }));
    const dialog = await screen.findByRole("dialog");
    const boxes = within(dialog).getAllByRole("checkbox");
    expect(boxes).toHaveLength(2);
    for (const b of boxes) await user.click(b);
    await user.click(within(dialog).getByRole("button", { name: "Post anyway" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/invoices/i1"));
    const finals = writes().filter((c) => c.path.endsWith("/finalize"));
    expect(finals.map((c) => c.body)).toEqual([{}, { confirmBackdatedMonth: true, confirmBeforeOpening: true }]);
  });

  it("a plain refusal shows its message and the draft moves to the edit page", async () => {
    fake.finalize.push({ status: 400, body: { error: "Not enough stock for Atlas of India." } });
    const { user, router } = await ready();
    await fillFirstLine(user);
    await user.click(screen.getByRole("button", { name: "Issue invoice" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/invoices/i1/edit"));
    expect(await screen.findByText("Not enough stock for Atlas of India.")).toBeTruthy();
    expect(screen.getByText("Draft saved as INV-001/25-26.")).toBeTruthy();
  });

  it("shows the server's figures, nothing added up here", async () => {
    const { user } = await ready();
    await fillFirstLine(user);
    expect(await screen.findByText("2,360.00", {}, { timeout: 3000 })).toBeTruthy();
    const panel = screen.getByRole("region", { name: "Totals" });
    expect(within(panel).getByText("CGST 9%")).toBeTruthy();
    expect(within(panel).getByText("2,000.00")).toBeTruthy();
    expect(within(screen.getByRole("table")).getByText("2,000.00")).toBeTruthy();
  });

  it("explains when the totals service is not there yet", async () => {
    fake.previewStatus = 404;
    const { user } = await ready();
    await fillFirstLine(user);
    expect(await screen.findByText("Figures appear here when the totals service is ready.", {}, { timeout: 3000 })).toBeTruthy();
  });

  it("asks before leaving a form with typing in it", async () => {
    const { user, router } = await ready();
    await user.type(screen.getByLabelText("Description, line 1"), "x");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(await screen.findByText("Leave without saving?")).toBeTruthy();
    expect(router.state.location.pathname).toBe("/invoices/new");
  });

  it("an issued invoice opens read-only", async () => {
    fake.invoices["i9"] = { id: "i9", number: "INV-009", status: "FINALIZED", businessId: "b1", customerId: "c1", invoiceDate: "2025-10-02", discountPaise: 0, extraChargePaise: 0, taxType: "NONE", taxRateBasisPoints: 0, paymentAccount: "RECEIVABLES", lines: [] };
    setup("/invoices/i9/edit");
    expect(await screen.findByText("This invoice is issued. To change it, cancel it and create a new one.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Save draft" })).toBeNull();
  });

  it("quotation mode has no Issue button or payment block and saves with status QUOTATION", async () => {
    const { user, router } = await ready("/quotations/new");
    expect(screen.getByRole("heading", { name: "New quotation" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Issue invoice" })).toBeNull();
    expect(screen.queryByText("Paid now")).toBeNull();
    await fillFirstLine(user);
    await user.click(screen.getByRole("button", { name: "Save quotation" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/quotations/q1/edit"));
    // The dedicated quotation route (QUO number series), never POST /invoices.
    expect(writes().map((c) => `${c.method} ${c.path}`)).toEqual(["POST /quotations"]);
    expect(writes()[0]!.body).toMatchObject({ status: "QUOTATION", paymentAccount: "RECEIVABLES" });
    expect(await screen.findByText("Quotation saved as QUO-001/25-26.")).toBeTruthy();
    expect(screen.getByText("Number: QUO-001/25-26")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Edit quotation" })).toBeTruthy();
    expect(screen.getByText("QUOTATION")).toBeTruthy();
    // A second save updates the same quotation.
    await user.click(screen.getByRole("button", { name: "Save quotation" }));
    await waitFor(() => expect(writes().map((c) => `${c.method} ${c.path}`)).toEqual(["POST /quotations", "PUT /invoices/q1"]));
    expect(writes()[1]!.body).toMatchObject({ status: "QUOTATION" });
  });

  it("names the payment radios, the Payment group and the date boxes for assistive technology", async () => {
    await ready();
    const group = screen.getByRole("group", { name: "Payment" });
    expect(within(group).getByRole("radio", { name: "On credit" })).toBeTruthy();
    expect(within(group).getByRole("radio", { name: "Paid now" })).toBeTruthy();
    expect(screen.queryByRole("radio", { name: "on" })).toBeNull();
    expect(screen.getByRole("textbox", { name: "Invoice date" })).toBeTruthy();
    expect(screen.getByRole("textbox", { name: "Due date" })).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: "DD/MM/YY" })).toBeNull();
  });

  it("names the date boxes in quotation mode too", async () => {
    await ready("/quotations/new");
    expect(screen.getByRole("textbox", { name: "Quotation date" })).toBeTruthy();
    expect(screen.getByRole("textbox", { name: "Due date" })).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Payment" })).toBeNull();
  });

  it("+ New customer opens the customer form; saving picks the new customer and keeps the lines typed", async () => {
    const { user } = await ready();
    await user.type(screen.getByLabelText("Description, line 1"), "Atlas");
    await user.selectOptions(screen.getByLabelText(/^Customer/), "__new__");
    const dialog = await screen.findByRole("dialog", { name: "New customer" });
    await user.type(within(dialog).getByLabelText(/^Name/), "Dhruv Stationers");
    await user.selectOptions(within(dialog).getByLabelText(/^Classification/), "Business");
    await user.selectOptions(within(dialog).getByLabelText(/^Numbering category/), "RET");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "New customer" })).toBeNull());
    await waitFor(() => expect((screen.getByLabelText(/^Customer/) as HTMLSelectElement).value).toBe("c9"));
    expect((screen.getByLabelText("Description, line 1") as HTMLInputElement).value).toBe("Atlas");
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText(/^Customer/)));
    expect(fake.calls.find((c) => c.method === "POST" && c.path === "/customers")?.body).toMatchObject({
      name: "Dhruv Stationers", numberingCategory: "RET",
    });
  });

  it("cancelling + New customer leaves the previous customer chosen", async () => {
    const { user } = await ready();
    await user.selectOptions(screen.getByLabelText(/^Customer/), "c1");
    await user.selectOptions(screen.getByLabelText(/^Customer/), "__new__");
    const dialog = await screen.findByRole("dialog", { name: "New customer" });
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "New customer" })).toBeNull());
    expect((screen.getByLabelText(/^Customer/) as HTMLSelectElement).value).toBe("c1");
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText(/^Customer/)));
    expect(fake.calls.some((c) => c.method === "POST" && c.path === "/customers")).toBe(false);
  });

  it("+ New item on line 2 puts the saved item and its price on line 2 only", async () => {
    const { user } = await ready();
    await user.type(screen.getByLabelText("Description, line 1"), "First");
    await user.click(screen.getByRole("button", { name: "+ Add line" }));
    await user.selectOptions(screen.getByLabelText("Item, line 2"), "__new__");
    const dialog = await screen.findByRole("dialog", { name: "New item" });
    expect(within(dialog).getByText(/set now and cannot be changed later/)).toBeTruthy();
    await user.type(within(dialog).getByLabelText(/^Name/), "Globe");
    await user.type(within(dialog).getByLabelText("Selling price"), "250");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "New item" })).toBeNull());
    await waitFor(() => expect((screen.getByLabelText("Item, line 2") as HTMLSelectElement).value).toBe("it9"));
    expect((screen.getByLabelText("Description, line 2") as HTMLInputElement).value).toBe("Globe");
    expect((screen.getByLabelText("Rate, line 2") as HTMLInputElement).value).toBe("250.00");
    expect((screen.getByLabelText("Item, line 1") as HTMLSelectElement).value).toBe("");
    expect((screen.getByLabelText("Description, line 1") as HTMLInputElement).value).toBe("First");
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText("Item, line 2")));
  });

  it("cancelling + New item changes nothing on the line", async () => {
    const { user } = await ready();
    await user.selectOptions(screen.getByLabelText("Item, line 1"), "it1");
    await user.selectOptions(screen.getByLabelText("Item, line 1"), "__new__");
    const dialog = await screen.findByRole("dialog", { name: "New item" });
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "New item" })).toBeNull());
    expect((screen.getByLabelText("Item, line 1") as HTMLSelectElement).value).toBe("it1");
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText("Item, line 1")));
    expect(fake.calls.some((c) => c.method === "POST" && c.path === "/items")).toBe(false);
  });
});

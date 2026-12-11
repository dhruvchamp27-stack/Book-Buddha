// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessProvider } from "../../../app/BusinessSwitcher.js";
import type { BankRule } from "./api.js";
import { BankRulesPage } from "./BankRulesPage.js";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function rule(over: Partial<BankRule>): BankRule {
  return {
    id: "r0", companyId: "co1", name: "Rule", priority: 1, active: true, accountScope: null, direction: "OUT", matchMode: "ALL",
    action: "ADD", targetAccount: "PRINTING", businessId: null, projectId: null, partyName: null, memo: null,
    conditions: [{ field: "DESCRIPTION", operator: "CONTAINS", valueText: "UPI", valuePaise: null }], ...over,
  };
}

let rules: BankRule[];
let saveReply: { status: number; body: unknown };
let calls: { method: string; url: string; body: unknown }[];

beforeEach(() => {
  localStorage.clear();
  calls = [];
  saveReply = { status: 201, body: { rule: rule({ id: "r9" }) } };
  rules = [
    rule({ id: "r1", name: "UPI", priority: 1 }),
    rule({ id: "r2", name: "Courier", priority: 2, accountScope: "HDFC", direction: "IN", conditions: [{ field: "AMOUNT", operator: "GREATER_THAN", valueText: null, valuePaise: 50000 }], targetAccount: "COURIER", partyName: "Om Couriers", memo: "Freight" }),
    rule({ id: "r3", name: "Bank charges", priority: 3, targetAccount: "CHARGES", matchMode: "ANY", conditions: [{ field: "DESCRIPTION", operator: "CONTAINS", valueText: "SMS", valuePaise: null }, { field: "DESCRIPTION", operator: "CONTAINS", valueText: "AMC", valuePaise: null }] }),
  ];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
    calls.push({ method, url, body });
    if (url.startsWith("/api/companies")) return json([{ id: "co1", name: "Lotus Books", accountingBasis: "accrual" }]);
    if (url.startsWith("/api/businesses")) return json([]);
    if (url.startsWith("/api/bank-accounts")) return json({ bankAccounts: [{ code: "HDFC", name: "HDFC Current", type: "ASSET", active: true }] });
    if (url.startsWith("/api/accounts")) {
      return json([
        { code: "PRINTING", name: "Printing", type: "EXPENSE", role: null, active: true },
        { code: "COURIER", name: "Courier", type: "EXPENSE", role: null, active: true },
        { code: "CHARGES", name: "Bank charges", type: "EXPENSE", role: null, active: true },
        { code: "SALES", name: "Sales", type: "INCOME", role: null, active: true },
        { code: "CASH", name: "Cash in hand", type: "ASSET", role: "CASH", active: true },
      ]);
    }
    if (url === "/api/bank-rules/test") return json({ lines: [{ id: "l1" }] });
    if (url === "/api/bank-rules/reorder") {
      const ids = (body as { orderedIds: string[] }).orderedIds;
      rules = ids.map((id, i) => ({ ...(rules.find((r) => r.id === id) as BankRule), priority: i + 1 }));
      return json({ rules });
    }
    if (url.startsWith("/api/bank-rules") && method === "DELETE") return json({ deleted: true });
    if (url === "/api/bank-rules" && method === "POST") return json(saveReply.body, saveReply.status);
    if (url.startsWith("/api/bank-rules")) return json({ rules });
    return json({}, 404);
  }));
});
afterEach(cleanup);

function show(): void {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <BusinessProvider>
        <BankRulesPage />
      </BusinessProvider>
    </QueryClientProvider>,
  );
}

const names = (): string[] => screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent ?? "");

describe("BankRulesPage", () => {
  it("lists the rules in priority order, with their words", async () => {
    show();
    await screen.findByRole("heading", { name: "Courier" });
    expect(names()).toEqual(["UPI", "Courier", "Bank charges"]);
    const second = screen.getAllByRole("listitem")[1] as HTMLElement;
    expect(within(second).getByText("HDFC Current")).toBeTruthy();
    expect(within(second).getByText(/Amount is more than ₹500.00/)).toBeTruthy();
    expect(within(second).getByText("Om Couriers")).toBeTruthy();
    const third = screen.getAllByRole("listitem")[2] as HTMLElement;
    expect(within(third).getByText(/"SMS" or bank text contains "AMC"/)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Move UPI up" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Move Bank charges down" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("creates a UPI rule that suggests Printing, with a live match count, and posts the right body", async () => {
    const user = userEvent.setup();
    show();
    await screen.findByRole("heading", { name: "Courier" });
    await user.click(screen.getByRole("button", { name: "New rule" }));
    const drawer = await screen.findByRole("dialog");
    expect(within(drawer).getByText("Rules only fill in suggestions for lines waiting for review. They never post anything.")).toBeTruthy();
    await user.type(within(drawer).getByLabelText("Rule name"), "UPI");
    await user.type(within(drawer).getByLabelText(/Condition 1: text to look for/), "UPI");
    await waitFor(() => expect(within(drawer).getByRole("combobox", { name: "Category" })).toBeTruthy());
    await waitFor(() => expect((within(drawer).getByRole("option", { name: "Printing" }) as HTMLOptionElement).value).toBe("PRINTING"));
    // Only income and expense accounts are offered, never a cash account.
    expect(within(drawer).queryByRole("option", { name: "Cash in hand" })).toBeNull();
    await user.selectOptions(within(drawer).getByRole("combobox", { name: "Category" }), "PRINTING");

    await waitFor(() => expect(within(drawer).getByText("This rule matches 1 line waiting for review.")).toBeTruthy(), { timeout: 3000 });
    const test = calls.find((c) => c.url === "/api/bank-rules/test");
    expect(test?.body).toMatchObject({ companyId: "co1", accountCode: "HDFC", rule: { name: "UPI", targetAccount: "PRINTING" } });

    await user.click(within(drawer).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const post = calls.find((c) => c.method === "POST" && c.url === "/api/bank-rules");
    expect(post?.body).toEqual({
      companyId: "co1",
      name: "UPI",
      accountScope: null,
      direction: "OUT",
      matchMode: "ALL",
      action: "ADD",
      targetAccount: "PRINTING",
      partyName: null,
      memo: null,
      conditions: [{ field: "DESCRIPTION", operator: "CONTAINS", valueText: "UPI", valuePaise: null }],
    });
    // Focus is back on the button that opened the drawer.
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "New rule" })));
  });

  it("has no auto-post control anywhere in the drawer", async () => {
    const user = userEvent.setup();
    show();
    await screen.findByRole("heading", { name: "Courier" });
    await user.click(screen.getByRole("button", { name: "New rule" }));
    const drawer = await screen.findByRole("dialog");
    expect(within(drawer).queryByRole("switch")).toBeNull();
    expect(within(drawer).queryByRole("checkbox")).toBeNull();
    expect(within(drawer).queryByText(/auto-?post|automatically/i)).toBeNull();
  });

  it("Move down sends the new order to /bank-rules/reorder", async () => {
    const user = userEvent.setup();
    show();
    await screen.findByRole("heading", { name: "Courier" });
    await user.click(screen.getByRole("button", { name: "Move UPI down" }));
    await waitFor(() => expect(names()).toEqual(["Courier", "UPI", "Bank charges"]));
    const call = calls.find((c) => c.url === "/api/bank-rules/reorder");
    expect(call?.body).toEqual({ companyId: "co1", orderedIds: ["r2", "r1", "r3"] });
    expect(screen.getByText("UPI moved to position 2 of 3.")).toBeTruthy();
  });

  it("asks before deleting, and deletes only after the person confirms", async () => {
    const user = userEvent.setup();
    show();
    await screen.findByRole("heading", { name: "Courier" });
    await user.click(screen.getByRole("button", { name: "Delete rule Courier" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/Delete the rule "Courier"\?/)).toBeTruthy();
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);
    await user.click(within(dialog).getByRole("button", { name: "Delete rule" }));
    await waitFor(() => expect(calls.some((c) => c.method === "DELETE" && c.url === "/api/bank-rules/r2?companyId=co1")).toBe(true));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("explains what a rule does when there are none", async () => {
    rules = [];
    show();
    await screen.findByText("No bank rules yet");
    expect(screen.getByText(/A rule never posts anything/)).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "New rule" }).length).toBe(2);
  });

  it("shows the server's refusal text when saving is refused", async () => {
    saveReply = { status: 400, body: { error: 'A bank rule named "UPI" already exists. Names are not case-sensitive; pick another.', code: "VALIDATION" } };
    const user = userEvent.setup();
    show();
    await screen.findByRole("heading", { name: "Courier" });
    await user.click(screen.getByRole("button", { name: "New rule" }));
    const drawer = await screen.findByRole("dialog");
    await user.type(within(drawer).getByLabelText("Rule name"), "UPI");
    await user.type(within(drawer).getByLabelText(/Condition 1: text to look for/), "UPI");
    await waitFor(() => expect(within(drawer).getByRole("option", { name: "Printing" })).toBeTruthy());
    await user.selectOptions(within(drawer).getByRole("combobox", { name: "Category" }), "PRINTING");
    await user.click(within(drawer).getByRole("button", { name: "Save" }));
    expect((await within(drawer).findByRole("alert")).textContent).toContain('A bank rule named "UPI" already exists.');
    expect(screen.getByRole("dialog")).toBeTruthy();
  });
});

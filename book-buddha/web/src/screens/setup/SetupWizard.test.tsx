// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SetupGate } from "../../app/SetupGate.js";
import { financialYearContaining, formatDate } from "./financialYear.js";
import { installFakeApi, newFakeApi, type FakeApi } from "./testApi.js";

let api: FakeApi;

beforeEach(() => {
  api = newFakeApi();
  installFakeApi(api);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderGate(): void {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <SetupGate>
        <p>The app</p>
      </SetupGate>
    </QueryClientProvider>,
  );
}

const company = { id: "c1", name: "Lotus Books", accountingBasis: "ACCRUAL" };
const year = (businessId: string) => ({ id: `y-${businessId}`, businessId, startsOn: "2025-04-01", endsOn: "2026-03-31" });
const click = (name: string | RegExp) => userEvent.click(screen.getByRole("button", { name }));
const postsTo = (path: string) => api.posts.filter((p) => p.path === path).map((p) => p.body);

describe("financial year arithmetic", () => {
  it("takes the April-March year that contains the date", () => {
    expect(financialYearContaining("2025-06-15")).toEqual({ label: "2025-26", startsOn: "2025-04-01", endsOn: "2026-03-31" });
    expect(financialYearContaining("2026-02-10")).toEqual({ label: "2025-26", startsOn: "2025-04-01", endsOn: "2026-03-31" });
    expect(financialYearContaining("2026-04-01")?.label).toBe("2026-27");
    expect(financialYearContaining("2026-03-31")?.label).toBe("2025-26");
    expect(financialYearContaining("")).toBeNull();
    expect(formatDate("2025-04-01")).toBe("1 Apr 2025");
  });
});

describe("step 1: company", () => {
  it("needs a name and sends nothing without one", async () => {
    renderGate();
    await screen.findByText("Step 1 of 5");
    await click("Continue");
    expect((await screen.findByRole("alert")).textContent).toBe("Enter the company name.");
    expect(api.posts).toEqual([]);
  });

  it("sends ACCRUAL by default, on a trimmed name", async () => {
    renderGate();
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText("Company name"), "  Lotus Books ");
    expect((screen.getByLabelText(/accrual/) as HTMLInputElement).checked).toBe(true);
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await screen.findByText("Step 2 of 5");
    expect(postsTo("/companies")).toEqual([{ name: "Lotus Books", accountingBasis: "ACCRUAL" }]);
  });

  it("names its two radio buttons by their visible text, not 'on'", async () => {
    renderGate();
    await screen.findByLabelText("Company name");
    const accrual = screen.getByRole("radio", { name: "When you invoice or are billed (accrual) — recommended" });
    const cash = screen.getByRole("radio", { name: "When money is received or paid (cash)" });
    expect((accrual as HTMLInputElement).checked).toBe(true);
    expect((cash as HTMLInputElement).checked).toBe(false);
    expect(screen.queryByRole("radio", { name: "on" })).toBeNull();
  });

  it("sends CASH when chosen", async () => {
    renderGate();
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText("Company name"), "Lotus Books");
    await user.click(screen.getByLabelText(/\(cash\)/));
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await screen.findByText("Step 2 of 5");
    expect(postsTo("/companies")).toEqual([{ name: "Lotus Books", accountingBasis: "CASH" }]);
  });

  it("shows the server's own text when it refuses", async () => {
    api.failPost["/companies"] = { status: 400, message: "That company name is taken." };
    renderGate();
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText("Company name"), "Lotus Books");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect((await screen.findByRole("alert")).textContent).toBe("That company name is taken.");
    expect(screen.getByText("Step 1 of 5")).toBeTruthy();
  });
});

describe("step 2: businesses", () => {
  beforeEach(() => {
    api.companies = [company];
  });

  it("refuses an empty name", async () => {
    renderGate();
    await screen.findByText("Step 2 of 5");
    await click("Continue");
    expect((await screen.findByRole("alert")).textContent).toBe("Enter at least one business name.");
    expect(api.posts).toEqual([]);
  });

  it("refuses duplicate names, ignoring case and spaces", async () => {
    renderGate();
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText("Business name"), "Books");
    await user.click(screen.getByRole("button", { name: "Add another business" }));
    await user.type(screen.getByLabelText("Business name 2"), " books ");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/more than once/);
    expect(api.posts).toEqual([]);
  });

  it("posts one business per new name, and an extra field can be removed", async () => {
    renderGate();
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText("Business name"), "Books");
    await user.click(screen.getByRole("button", { name: "Add another business" }));
    await user.type(screen.getByLabelText("Business name 2"), "Magazines");
    await user.click(screen.getByRole("button", { name: "Add another business" }));
    await user.click(screen.getByRole("button", { name: "Remove business name 3" }));
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await screen.findByText("Step 3 of 5");
    expect(postsTo("/businesses")).toEqual([
      { companyId: "c1", name: "Books" },
      { companyId: "c1", name: "Magazines" },
    ]);
  });

  it("moves focus to a newly added field, so typing goes there", async () => {
    renderGate();
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText("Business name"), "Books");
    await user.click(screen.getByRole("button", { name: "Add another business" }));
    await user.keyboard("Magazines");
    expect((screen.getByLabelText("Business name") as HTMLInputElement).value).toBe("Books");
    expect((screen.getByLabelText("Business name 2") as HTMLInputElement).value).toBe("Magazines");
  });

  it("on resume lists existing businesses and counts them toward the minimum", async () => {
    api.businesses = [{ id: "b1", companyId: "c1", name: "Books" }];
    renderGate();
    // gate sees a business without a year, so it opens at step 3; go Back to step 2
    await screen.findByText("Step 3 of 5");
    await click("Back");
    await screen.findByText("Step 2 of 5");
    expect(screen.getByRole("list", { name: "Businesses already created" }).textContent).toBe("Books");
    await click("Continue");
    await screen.findByText("Step 3 of 5");
    expect(api.posts).toEqual([]);
  });
});

describe("step 3: financial year", () => {
  beforeEach(() => {
    api.companies = [company];
    api.businesses = [
      { id: "b1", companyId: "c1", name: "Books" },
      { id: "b2", companyId: "c1", name: "Magazines" },
    ];
  });

  it("defaults to 1 April of the year containing today (from /settings/today)", async () => {
    api.today = "2026-12-07";
    renderGate();
    const input = (await screen.findByLabelText("When do your books start?")) as HTMLInputElement;
    expect(input.value).toBe("2026-04-01");
    expect(screen.getByText("Financial year 2026-27: 1 Apr 2026 to 31 Mar 2027")).toBeTruthy();
  });

  it("shows the live year for 15 Jun 2025 and for 10 Feb 2026", async () => {
    renderGate();
    const input = await screen.findByLabelText("When do your books start?");
    fireEvent.change(input, { target: { value: "2025-06-15" } });
    expect(screen.getByText("Financial year 2025-26: 1 Apr 2025 to 31 Mar 2026")).toBeTruthy();
    fireEvent.change(input, { target: { value: "2026-02-10" } });
    expect(screen.getByText("Financial year 2025-26: 1 Apr 2025 to 31 Mar 2026")).toBeTruthy();
  });

  it("posts a year for every business that has none", async () => {
    renderGate();
    const input = await screen.findByLabelText("When do your books start?");
    fireEvent.change(input, { target: { value: "2025-06-15" } });
    await click("Continue");
    await screen.findByText("Step 4 of 5");
    expect(postsTo("/financial-years")).toEqual([
      { businessId: "b1", startsOn: "2025-04-01", endsOn: "2026-03-31" },
      { businessId: "b2", startsOn: "2025-04-01", endsOn: "2026-03-31" },
    ]);
  });

  it("skips a business that already has a year", async () => {
    api.years = { b1: [year("b1")] };
    renderGate();
    await screen.findByLabelText("When do your books start?");
    await click("Continue");
    await screen.findByText("Step 4 of 5");
    expect(postsTo("/financial-years").map((b) => b.businessId)).toEqual(["b2"]);
  });
});

describe("steps 4 and 5", () => {
  beforeEach(() => {
    api.companies = [company];
    api.businesses = [{ id: "b1", companyId: "c1", name: "Books" }];
    api.accounts = [
      { code: "1000", name: "Cash", type: "ASSET" },
      { code: "2000", name: "Payables", type: "LIABILITY" },
      { code: "4000", name: "Sales", type: "INCOME" },
      { code: "1100", name: "Bank", type: "ASSET" },
    ];
    api.banks = [{ code: "1100", name: "Bank", kind: null }];
  });

  async function toStep4(): Promise<void> {
    renderGate();
    await screen.findByLabelText("When do your books start?");
    await click("Continue");
    await screen.findByText("Step 4 of 5");
  }

  it("step 4 lists the accounts grouped by type, then Continue moves on", async () => {
    await toStep4();
    const assets = await screen.findByRole("region", { name: "Assets" });
    expect(assets.textContent).toContain("Cash");
    expect(assets.textContent).toContain("Bank");
    expect(screen.getByRole("region", { name: "Liabilities" }).textContent).toContain("Payables");
    expect(screen.getByRole("region", { name: "Income" }).textContent).toContain("Sales");
    expect(screen.queryByRole("region", { name: "Expenses" })).toBeNull();
    await click("Continue");
    expect(await screen.findByText("Step 5 of 5")).toBeTruthy();
  });

  it("step 4 says so plainly when there are no accounts", async () => {
    api.accounts = [];
    await toStep4();
    expect(await screen.findByText("There are no accounts yet.")).toBeTruthy();
    await click("Continue");
    expect(await screen.findByText("Step 5 of 5")).toBeTruthy();
  });

  it("step 5 adds a bank account with the right body, then Finish shows the app", async () => {
    await toStep4();
    await click("Continue");
    await screen.findByText("Step 5 of 5");
    const user = userEvent.setup();
    expect(await screen.findByRole("list", { name: "Bank accounts" })).toBeTruthy();
    await user.type(screen.getByLabelText("Bank account name"), "HDFC Current");
    expect(screen.getByLabelText("Kind").getAttribute("data-slot")).toBe("select");
    await user.selectOptions(screen.getByLabelText("Kind"), "SAVINGS");
    await user.click(screen.getByRole("button", { name: "Add bank account" }));
    expect(await screen.findByText("HDFC Current")).toBeTruthy();
    expect(postsTo("/bank-accounts")).toEqual([{ companyId: "c1", name: "HDFC Current", kind: "SAVINGS" }]);
    // today is 7 Dec 2026, so the default year chosen in step 3 is 2026-27
    expect(screen.getByText("Documents are numbered for you, for example INV-001/26-27.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Finish" }));
    expect(await screen.findByText("The app")).toBeTruthy();
    expect(screen.queryByText(/Step \d of 5/)).toBeNull();
  });

  it("step 5 uses the year of the chosen financial year in the numbering example", async () => {
    await toStep4();
    await click("Continue");
    await screen.findByText("Step 5 of 5");
    expect(await screen.findByText(/for example INV-001\/26-27\./)).toBeTruthy();
  });

  it("step 5 shows the server's text when a bank account is refused", async () => {
    api.failPost["/bank-accounts"] = { status: 400, message: "That bank account name is already used." };
    await toStep4();
    await click("Continue");
    await screen.findByText("Step 5 of 5");
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText("Bank account name"), "Bank");
    await user.click(screen.getByRole("button", { name: "Add bank account" }));
    expect((await screen.findByRole("alert")).textContent).toBe("That bank account name is already used.");
  });
});

// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installFakeApi, newFakeApi, type FakeApi } from "../screens/setup/testApi.js";
import { SetupGate } from "./SetupGate.js";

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

describe("SetupGate", () => {
  it("shows 'Checking your books…' while it asks", () => {
    renderGate();
    expect(screen.getByText("Checking your books…")).toBeTruthy();
  });

  it("no company: wizard from step 1", async () => {
    renderGate();
    expect(await screen.findByText("Step 1 of 5")).toBeTruthy();
    expect(screen.queryByText("The app")).toBeNull();
  });

  it("company without a business: wizard from step 2", async () => {
    api.companies = [company];
    renderGate();
    expect(await screen.findByText("Step 2 of 5")).toBeTruthy();
  });

  it("a business without a financial year: wizard from step 3", async () => {
    api.companies = [company];
    api.businesses = [{ id: "b1", companyId: "c1", name: "Books" }];
    renderGate();
    expect(await screen.findByText("Step 3 of 5")).toBeTruthy();
  });

  it("all present: renders the app", async () => {
    api.companies = [company];
    api.businesses = [{ id: "b1", companyId: "c1", name: "Books" }];
    api.years = { b1: [{ id: "y1", businessId: "b1", startsOn: "2025-04-01", endsOn: "2026-03-31" }] };
    renderGate();
    expect(await screen.findByText("The app")).toBeTruthy();
    expect(screen.queryByText(/Step \d of 5/)).toBeNull();
  });

  it("a business without a year is enough to open the wizard even when another has one", async () => {
    api.companies = [company];
    api.businesses = [
      { id: "b1", companyId: "c1", name: "Books" },
      { id: "b2", companyId: "c1", name: "Magazines" },
    ];
    api.years = { b1: [{ id: "y1", businessId: "b1", startsOn: "2025-04-01", endsOn: "2026-03-31" }] };
    renderGate();
    expect(await screen.findByText("Step 3 of 5")).toBeTruthy();
  });

  it("a request error shows the server's message and Try again recovers", async () => {
    api.failCompanies = true;
    renderGate();
    expect((await screen.findByRole("alert")).textContent).toBe("The books are locked up.");
    api.failCompanies = false;
    await userEvent.setup().click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Step 1 of 5")).toBeTruthy();
  });
});

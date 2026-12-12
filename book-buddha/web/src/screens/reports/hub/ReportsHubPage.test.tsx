// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { REPORTS } from "../catalogue.js";
import { FAVOURITES_KEY } from "./favourites.js";
import { ReportsHubPage } from "./ReportsHubPage.js";

beforeEach(() => localStorage.clear());
afterEach(cleanup);

const page = () => (
  <MemoryRouter>
    <ReportsHubPage />
  </MemoryRouter>
);

describe("Reports hub", () => {
  it("lists the groups and hides sales by tax", () => {
    render(page());
    expect(screen.getByRole("heading", { level: 1, name: "Reports" })).toBeTruthy();
    for (const g of ["Favourites", "Business overview", "Who owes you", "What you owe", "Sales", "Stock", "Projects", "Bank", "For my accountant"]) {
      expect(screen.getByRole("region", { name: g })).toBeTruthy();
    }
    expect(REPORTS.some((r) => r.key === "sales-by-tax")).toBe(false);
  });

  it("search 'bal' finds Balance Sheet and both Balance Details, and hides unrelated reports", async () => {
    const user = userEvent.setup();
    render(page());
    await user.type(screen.getByLabelText("Find a report"), "bal");
    expect(screen.getByRole("link", { name: "Balance Sheet" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Customer Balance Detail" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Supplier Balance Detail" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Low Stock" })).toBeNull();
  });

  it("a row links to /reports/<key>", () => {
    render(page());
    expect(screen.getByRole("link", { name: "Profit and Loss" }).getAttribute("href")).toBe("/reports/profit-and-loss");
    expect(screen.getByRole("link", { name: "Bank Register" }).getAttribute("href")).toBe("/banking");
  });

  it("a star puts the report in Favourites and survives a remount", async () => {
    const user = userEvent.setup();
    const first = render(page());
    await user.click(screen.getByRole("button", { name: "Add Balance Sheet to favourites" }));
    const fav = screen.getByRole("region", { name: "Favourites" });
    expect(within(fav).getByRole("link", { name: "Balance Sheet" })).toBeTruthy();
    expect(JSON.parse(localStorage.getItem(FAVOURITES_KEY) ?? "[]")).toEqual(["balance-sheet"]);
    first.unmount();

    render(page());
    expect(within(screen.getByRole("region", { name: "Favourites" })).getByRole("link", { name: "Balance Sheet" })).toBeTruthy();
    await user.click(within(screen.getByRole("region", { name: "Favourites" })).getByRole("button", { name: "Remove Balance Sheet from favourites" }));
    expect(JSON.parse(localStorage.getItem(FAVOURITES_KEY) ?? "[]")).toEqual([]);
  });
});

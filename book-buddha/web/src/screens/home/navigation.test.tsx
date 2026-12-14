// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it } from "vitest";
import { Sidebar, sectionFor, useSectionTitle } from "../../app/Sidebar.js";
import { routes } from "../../app/router.js";

afterEach(cleanup);

function renderSidebar(path = "/home"): void {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Sidebar collapsed={false} onToggle={() => undefined} />
    </MemoryRouter>,
  );
}

describe("Home in the navigation", () => {
  it("the sidebar Home entry opens /home", () => {
    renderSidebar();
    expect(screen.getByRole("link", { name: "Home" }).getAttribute("href")).toBe("/home");
  });

  it("Challans is a link (magazine subscriptions); Purchase orders stays greyed, not a link, saying Coming soon", () => {
    renderSidebar();
    expect(screen.getByRole("link", { name: "Challans" }).getAttribute("href")).toBe("/challans");
    expect(screen.queryByRole("link", { name: "Purchase orders" })).toBeNull();
    const item = screen.getByText("Purchase orders").closest("[aria-disabled='true']");
    expect(item).not.toBeNull();
    expect(item?.textContent).toContain("Coming soon");
  });

  it("marks exactly one menu entry as the current page, also on the bank sub-pages (11.3)", () => {
    for (const [path, name] of [["/banking/reconcile", "Reconcile"], ["/banking/rules", "Bank rules"], ["/banking/movements", "Transfers and vouchers"], ["/banking", "Bank accounts"], ["/invoices/new", "Invoices"]] as const) {
      renderSidebar(path);
      const current = screen.getAllByRole("link").filter((a) => a.getAttribute("aria-current") === "page");
      expect(current.map((a) => a.textContent)).toEqual([name]);
      cleanup();
    }
  });

  it("names the browser tab after the section you are in, menu shown or not (11.3)", () => {
    function TitleOnly(): null {
      useSectionTitle();
      return null;
    }
    for (const [path, title] of [["/banking/reconcile", "Reconcile · Book Buddha"], ["/invoices/abc", "Invoices · Book Buddha"], ["/settings/audit", "Settings · Book Buddha"], ["/nowhere", "Book Buddha"]] as const) {
      render(<MemoryRouter initialEntries={[path]}><TitleOnly /></MemoryRouter>);
      expect(document.title).toBe(title);
      cleanup();
    }
    expect(sectionFor("/banking/BANK_HDFC/register")).toBe("Bank accounts");
  });

  it("no sidebar entry leads to a 'comes next' page", () => {
    renderSidebar();
    for (const a of screen.getAllByRole("link")) expect(a.getAttribute("href")).not.toMatch(/^\/soon\//);
  });

  it("the root address redirects to /home, which has a page", () => {
    const children = routes[0]?.children ?? [];
    const index = children.find((c) => "index" in c && c.index === true) as { element: { props: { to: string } } } | undefined;
    expect(index?.element.props.to).toBe("/home");
    expect(children.some((c) => "path" in c && c.path === "home")).toBe(true);
  });
});

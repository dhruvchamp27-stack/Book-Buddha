// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { onSessionEnded } from "../session.js";
import { AppShell } from "./AppShell.js";
import { fyLabel } from "./TopBar.js";

const calls: string[] = [];

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
}

function stubApi(today = "2026-03-31", fail: string[] = [], source = "system"): void {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? "GET"} ${url}`);
      if (fail.some((f) => url.startsWith(`/api${f}`))) return new Response("{}", { status: 500 });
      if (url.startsWith("/api/companies")) {
        return json([
          { id: "c2", name: "Zed Traders", accountingBasis: "accrual" },
          { id: "c1", name: "Lotus Books & Co.", accountingBasis: "accrual" },
        ]);
      }
      if (url.startsWith("/api/businesses")) {
        return json([
          { id: "b1", companyId: "c1", name: "Main Store" },
          { id: "b2", companyId: "c1", name: "Fair Stall" },
        ]);
      }
      if (url.startsWith("/api/settings/today")) return json({ today, source });
      if (url.startsWith("/api/auth/logout")) return json({ ok: true });
      return new Response("{}", { status: 404 });
    }),
  );
}

function renderShell(at = "/invoices"): QueryClient {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[at]}>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="*" element={<h1>Some page</h1>} />
            <Route path="invoices" element={<h1>Invoices page</h1>} />
            <Route path="customers" element={<h1>Customers page</h1>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return client;
}

/** Pretend the window is this narrow (jsdom has no real layout). */
function stubWidth(px: number): void {
  vi.stubGlobal(
    "matchMedia",
    (query: string) => {
      const max = /max-width:\s*(\d+)px/.exec(query);
      return {
        matches: max ? px <= Number(max[1]) : false,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      };
    },
  );
}

beforeEach(() => {
  calls.length = 0;
  localStorage.clear();
  stubApi();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("fyLabel", () => {
  it("runs the India financial year April to March", () => {
    expect(fyLabel("2025-04-01")).toBe("FY 2025-26");
    expect(fyLabel("2026-03-31")).toBe("FY 2025-26");
    expect(fyLabel("2026-04-01")).toBe("FY 2026-27");
    expect(fyLabel("2099-12-31")).toBe("FY 2099-00");
  });
});

describe("AppShell", () => {
  it("marks Invoices as the current page and renders the routed screen", async () => {
    renderShell();
    const nav = screen.getByRole("navigation", { name: "Sections" });
    const link = within(nav).getByRole("link", { name: "Invoices" });
    expect(link.getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("heading", { name: "Invoices page" })).toBeTruthy();
  });

  it("sets the current menu item in the medium weight and the others in regular", () => {
    renderShell();
    const nav = screen.getByRole("navigation", { name: "Sections" });
    expect(within(nav).getByRole("link", { name: "Invoices" }).className).toContain("text-body-medium");
    const other = within(nav).getByRole("link", { name: "Customers" });
    expect(other.className).toContain("text-body");
    expect(other.className).not.toContain("text-body-medium");
    expect(other.className).not.toContain("text-body-strong");
  });

  it("shows a tooltip on a long menu name and on a greyed item, and keeps Coming soon tags short", async () => {
    const user = userEvent.setup();
    renderShell();
    await user.hover(screen.getByText("Challans").closest("[aria-disabled]")!);
    expect((await screen.findByRole("tooltip")).textContent).toContain("Challans (Coming soon)");
    const item = screen.getByText("Challans").closest("[aria-disabled]");
    expect(item?.getAttribute("title")).toBeNull();
    expect(item?.textContent).toBe("ChallansComing soon");
  });

  it("points Quotations, Credit notes, Recurring and Payments at their real screens", () => {
    renderShell();
    const nav = screen.getByRole("navigation", { name: "Sections" });
    for (const [name, href] of [["Quotations", "/quotations"], ["Credit notes", "/credit-notes"], ["Recurring", "/recurring"], ["Payments", "/payments"]] as const) {
      expect(within(nav).getByRole("link", { name }).getAttribute("href")).toBe(href);
    }
  });

  it("points Projects at its real screen and marks it current on a project page", () => {
    renderShell("/projects/p1");
    const nav = screen.getByRole("navigation", { name: "Sections" });
    const link = within(nav).getByRole("link", { name: "Projects" });
    expect(link.getAttribute("href")).toBe("/projects");
    expect(link.getAttribute("aria-current")).toBe("page");
  });

  it("greys out Challans with a Coming soon tag", () => {
    renderShell();
    const item = screen.getByText("Challans").closest("[aria-disabled]");
    expect(item?.getAttribute("aria-disabled")).toBe("true");
    expect(item?.textContent).toContain("Coming soon");
    expect(screen.queryByRole("link", { name: /Challans/ })).toBeNull();
  });

  it("collapses to an icon rail and back", async () => {
    const user = userEvent.setup();
    renderShell();
    await user.click(screen.getByRole("button", { name: "Collapse menu" }));
    expect(screen.getByRole("button", { name: "Expand menu" })).toBeTruthy();
    expect(localStorage.getItem("bb.navCollapsed")).toBe("true");
    // icon links keep an accessible name
    const invoices = screen.getByRole("link", { name: "Invoices" });
    expect(invoices.getAttribute("title")).toBeNull();
    // the rail shows each name as a tooltip on keyboard focus
    act(() => invoices.focus());
    expect((await screen.findByRole("tooltip")).textContent).toContain("Invoices");
    // greyed items are left out of the rail, and come back in the full menu
    expect(screen.queryByText("Challans")).toBeNull();
    expect(screen.queryByText("Purchase orders")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Expand menu" }));
    expect(screen.getByText("Challans").closest("[aria-disabled]")?.getAttribute("aria-disabled")).toBe("true");
    expect(screen.getByText("Purchase orders")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Collapse menu" })).toBeTruthy();
  });

  it("keeps the icon rail's styles: 32px buttons, current page highlighted (S45 regression)", async () => {
    const user = userEvent.setup();
    renderShell();
    await user.click(screen.getByRole("button", { name: "Collapse menu" }));
    const nav = screen.getByRole("navigation", { name: "Sections" });
    const current = within(nav).getByRole("link", { name: "Invoices" });
    const other = within(nav).getByRole("link", { name: "Customers" });
    // The tooltip wrapper once turned NavLink's className function into text, dropping every style.
    for (const link of [current, other]) {
      expect(link.className).not.toContain("isActive");
      expect(link.className).toContain("size-8");
    }
    expect(current.className).toContain("bg-primary-tint");
    expect(other.className).not.toContain("bg-primary-tint");
  });

  it("highlights only the right Banking item, though /banking is a prefix of every bank page (S45)", () => {
    const cases: Array<[string, string]> = [
      ["/banking", "Bank accounts"],
      ["/banking/HDFC/register", "Bank accounts"],
      ["/banking/accounts/new", "Bank accounts"],
      ["/banking/accounts/HDFC/edit", "Bank accounts"],
      ["/banking/rules", "Bank rules"],
      ["/banking/vouchers/new", "Transfers and vouchers"],
      ["/banking/transfers/t1", "Transfers and vouchers"],
      ["/banking/reconcile", "Reconcile"],
      ["/banking/HDFC/reconcile", "Reconcile"],
      ["/banking/reconciliations/r1", "Reconcile"],
    ];
    for (const [path, expected] of cases) {
      renderShell(path);
      const nav = screen.getByRole("navigation", { name: "Sections" });
      const lit = ["Bank accounts", "Reconcile", "Bank rules", "Transfers and vouchers"].filter((name) =>
        within(nav).getByRole("link", { name }).className.includes("bg-primary-tint"));
      expect([path, lit]).toEqual([path, [expected]]);
      cleanup();
    }
  });

  it("shows the first company by name and lists the businesses in the switcher", async () => {
    const user = userEvent.setup();
    renderShell();
    const trigger = await screen.findByRole("button", { name: /Switch business: All businesses/ });
    await waitFor(() => expect(trigger.textContent).toContain("Lotus Books & Co."));
    await user.click(trigger);
    const list = screen.getByRole("listbox", { name: "Businesses" });
    const names = within(list).getAllByRole("option").map((o) => o.textContent);
    expect(names).toEqual(["All businesses", "Main Store", "Fair Stall"]);
    await user.click(within(list).getByRole("option", { name: "Fair Stall" }));
    expect(localStorage.getItem("bb.businessId")).toBe("b2");
    expect(screen.getByRole("button", { name: /Switch business: Fair Stall/ })).toBeTruthy();
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("shows the financial year chip from the today setting", async () => {
    renderShell();
    expect(await screen.findByText("31/03/2026 · FY 2025-26")).toBeTruthy();
  });

  it("shows today's date beside the financial year, with no tooltip when the date is the PC clock", async () => {
    renderShell();
    const chip = await screen.findByText("31/03/2026 · FY 2025-26");
    expect(chip.getAttribute("title")).toBeNull();
    expect(chip.getAttribute("data-state")).toBeNull();
  });

  it("explains a hand-set date with a tooltip", async () => {
    const user = userEvent.setup();
    stubApi("2025-10-31", [], "set");
    renderShell();
    const chip = await screen.findByText("31/10/2025 · FY 2025-26");
    expect(chip.getAttribute("title")).toBeNull();
    await user.hover(chip);
    expect((await screen.findByRole("tooltip")).textContent).toContain("Today's date is set by hand in Settings");
  });

  it("says Coming soon when the search box is focused", async () => {
    const user = userEvent.setup();
    renderShell();
    await user.click(screen.getByRole("searchbox"));
    expect(screen.getByRole("tooltip").textContent).toContain("Coming soon");
  });

  it("locks the app: logs out, then ends the session", async () => {
    const user = userEvent.setup();
    const ended = vi.fn();
    const off = onSessionEnded(ended);
    renderShell();
    await user.click(screen.getByRole("button", { name: "Lock the app" }));
    await waitFor(() => expect(ended).toHaveBeenCalledTimes(1));
    expect(calls).toContain("POST /api/auth/logout");
    off();
  });

  it("keeps a stored business and says so when the business list fails, then recovers on Retry", async () => {
    localStorage.setItem("bb.businessId", "b2");
    stubApi("2026-03-31", ["/businesses"]);
    const user = userEvent.setup();
    renderShell();
    expect(await screen.findByRole("button", { name: "Switch business: Business list unavailable" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Switch business: All businesses/ })).toBeNull();
    expect(localStorage.getItem("bb.businessId")).toBe("b2");
    stubApi();
    await user.click(screen.getByRole("button", { name: "Retry loading businesses" }));
    expect(await screen.findByRole("button", { name: "Switch business: Fair Stall" })).toBeTruthy();
  });

  it("clears a stored business that the loaded list does not contain", async () => {
    localStorage.setItem("bb.businessId", "gone");
    renderShell();
    expect(await screen.findByRole("button", { name: /Switch business: All businesses/ })).toBeTruthy();
    await waitFor(() => expect(localStorage.getItem("bb.businessId")).toBeNull());
  });

  it("shows FY — with a retry when today's setting fails, never the system clock", async () => {
    stubApi("2026-03-31", ["/settings/today"]);
    const user = userEvent.setup();
    renderShell();
    const chip = await screen.findByRole("button", { name: "Couldn't load today's date. Retry" });
    expect(chip.textContent).toBe("FY —");
    stubApi("2026-03-31");
    await user.click(chip);
    expect(await screen.findByText("31/03/2026 · FY 2025-26")).toBeTruthy();
  });

  it("shows the brand without a company line, plus Retry, when companies fail", async () => {
    stubApi("2026-03-31", ["/companies"]);
    renderShell();
    expect(await screen.findByRole("button", { name: "Retry loading businesses" })).toBeTruthy();
    expect(screen.queryByText("Lotus Books & Co.")).toBeNull();
    expect(screen.getByText("Book Buddha")).toBeTruthy();
  });

  it("greyed items carry no opacity class (contrast comes from the muted token)", () => {
    renderShell();
    const item = screen.getByText("Challans").closest("[aria-disabled]");
    expect(item?.className).not.toMatch(/opacity/);
    expect(item?.className).toContain("text-text-muted");
  });

  it("shows exactly one FY chip when a refetch fails after a good load", async () => {
    const client = renderShell();
    expect(await screen.findByText("31/03/2026 · FY 2025-26")).toBeTruthy();
    stubApi("2026-03-31", ["/settings/today"]);
    await client.refetchQueries({ queryKey: ["settings", "today"] });
    expect(await screen.findByRole("button", { name: "Couldn't load today's date. Retry" })).toBeTruthy();
    expect(screen.queryByText("FY 2025-26")).toBeNull();
    expect(screen.getAllByText(/^FY /)).toHaveLength(1);
  });

  it("shows one state when the business list refetch fails after a good load", async () => {
    localStorage.setItem("bb.businessId", "b2");
    const client = renderShell();
    expect(await screen.findByRole("button", { name: "Switch business: Fair Stall" })).toBeTruthy();
    stubApi("2026-03-31", ["/businesses", "/companies"]);
    await client.refetchQueries({ queryKey: ["businesses"] });
    await client.refetchQueries({ queryKey: ["companies"] });
    expect(await screen.findByRole("button", { name: "Switch business: Business list unavailable" })).toBeTruthy();
    expect(screen.queryByText("Lotus Books & Co.")).toBeNull();
    expect(localStorage.getItem("bb.businessId")).toBe("b2");
  });
});

describe("AppShell under 1024px", () => {
  beforeEach(() => stubWidth(800));

  it("has no sidebar, only a menu button, which opens the full menu in a drawer", async () => {
    const user = userEvent.setup();
    renderShell();
    expect(screen.queryByRole("navigation", { name: "Sections" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Open menu" }));
    const drawer = screen.getByRole("dialog", { name: "Main menu" });
    // the full menu: labels visible, greyed items present, no collapse button
    expect(within(drawer).getByRole("link", { name: "Customers" }).textContent).toContain("Customers");
    expect(within(drawer).getByText("Challans")).toBeTruthy();
    expect(within(drawer).queryByRole("button", { name: /menu$/ })).toBeNull();
  });

  it("closes the drawer when a menu link is picked", async () => {
    const user = userEvent.setup();
    renderShell();
    await user.click(screen.getByRole("button", { name: "Open menu" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("link", { name: "Customers" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("heading", { name: "Customers page" })).toBeTruthy();
  });

  it("closes the drawer when the page already open is picked again", async () => {
    const user = userEvent.setup();
    renderShell();
    await user.click(screen.getByRole("button", { name: "Open menu" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("link", { name: "Invoices" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("closes the drawer on Esc", async () => {
    const user = userEvent.setup();
    renderShell();
    await user.click(screen.getByRole("button", { name: "Open menu" }));
    expect(screen.getByRole("dialog")).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("does not show the menu button at 1024px and wider", () => {
    stubWidth(1100);
    renderShell();
    expect(screen.queryByRole("button", { name: "Open menu" })).toBeNull();
    expect(screen.getByRole("navigation", { name: "Sections" })).toBeTruthy();
  });
});

describe("Business switcher list", () => {
  it("opens in a portal outside the menu, moves focus into it, and works by keyboard", async () => {
    const user = userEvent.setup();
    renderShell();
    const trigger = await screen.findByRole("button", { name: /Switch business: All businesses/ });
    expect(trigger.getAttribute("aria-haspopup")).toBe("listbox");
    await user.click(trigger);
    const list = screen.getByRole("listbox", { name: "Businesses" });
    expect(screen.getByRole("complementary", { name: "Main menu" }).contains(list)).toBe(false);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    const [all, main] = within(list).getAllByRole("option");
    expect(document.activeElement).toBe(all);
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(main);
    await user.keyboard("{Enter}");
    expect(localStorage.getItem("bb.businessId")).toBe("b1");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: /Switch business: Main Store/ }));
  });

  it("closes on Esc and returns focus to the button", async () => {
    const user = userEvent.setup();
    renderShell();
    const trigger = await screen.findByRole("button", { name: /Switch business: All businesses/ });
    await user.click(trigger);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("opens from the slim rail too", async () => {
    const user = userEvent.setup();
    localStorage.setItem("bb.navCollapsed", "true");
    renderShell();
    const trigger = await screen.findByRole("button", { name: /Switch business: All businesses/ });
    await user.click(trigger);
    expect(within(screen.getByRole("listbox")).getAllByRole("option")).toHaveLength(3);
  });
});

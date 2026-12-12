// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it } from "vitest";
import { Sidebar } from "../../app/Sidebar.js";
import { routes } from "../../app/router.js";

afterEach(cleanup);

function renderSidebar(): void {
  render(
    <MemoryRouter initialEntries={["/home"]}>
      <Sidebar collapsed={false} onToggle={() => undefined} />
    </MemoryRouter>,
  );
}

describe("Home in the navigation", () => {
  it("the sidebar Home entry opens /home", () => {
    renderSidebar();
    expect(screen.getByRole("link", { name: "Home" }).getAttribute("href")).toBe("/home");
  });

  it("Challans and Purchase orders stay in the menu, greyed, not links, saying Coming soon", () => {
    renderSidebar();
    for (const name of ["Challans", "Purchase orders"]) {
      expect(screen.queryByRole("link", { name })).toBeNull();
      const label = screen.getByText(name);
      const item = label.closest("[aria-disabled='true']");
      expect(item).not.toBeNull();
      expect(item?.textContent).toContain("Coming soon");
    }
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

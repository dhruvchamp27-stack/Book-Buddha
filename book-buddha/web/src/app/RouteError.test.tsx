// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NotFound, RouteError } from "./RouteError.js";

afterEach(cleanup);

function Boom(): never {
  throw new Error("secret internal detail");
}

function at(path: string) {
  // The same shape as the app's root route: an errorElement on the parent and a final "*" child.
  const router = createMemoryRouter(
    [
      {
        path: "/",
        errorElement: <RouteError />,
        children: [
          { path: "invoices", element: <p>Invoice list</p> },
          { path: "boom", element: <Boom /> },
          { path: "*", element: <NotFound /> },
        ],
      },
    ],
    { initialEntries: [path] },
  );
  render(<RouterProvider router={router} />);
}

describe("route safety net", () => {
  it("an unknown address shows 'This page doesn't exist' with a link back to Invoices", () => {
    at("/no/such/page");
    expect(screen.getByRole("heading", { name: "This page doesn't exist" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Back to Invoices" }).getAttribute("href")).toBe("/invoices");
  });

  it("a page that throws shows the plain error screen, never the technical message", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    at("/boom");
    expect(screen.getByRole("heading", { name: "Something went wrong on this page" })).toBeTruthy();
    expect(screen.queryByText(/secret internal detail/)).toBeNull();
    expect(screen.getByRole("link", { name: "Back to Invoices" }).getAttribute("href")).toBe("/invoices");
  });
});

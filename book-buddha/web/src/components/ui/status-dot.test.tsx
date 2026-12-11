// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { StatusDot } from "./status-dot.js";

afterEach(cleanup);

describe("StatusDot", () => {
  it("shows the word", () => {
    render(<StatusDot tone="success">Paid</StatusDot>);
    expect(screen.getByText("Paid")).toBeTruthy();
  });
  it("marks the dot aria-hidden", () => {
    render(<StatusDot tone="info">Issued</StatusDot>);
    const dot = screen.getByText("Issued").querySelector("span");
    expect(dot?.getAttribute("aria-hidden")).toBe("true");
  });
  it("has no background fill and no pill on the wrapper", () => {
    render(<StatusDot tone="warning">Partly paid</StatusDot>);
    const el = screen.getByText("Partly paid");
    expect(el.getAttribute("data-slot")).toBe("status");
    expect(el.className).not.toMatch(/(^|\s)bg-/);
    expect(el.className).not.toContain("rounded-pill");
  });
  it("danger word is red", () => {
    render(<StatusDot tone="danger">Failed</StatusDot>);
    expect(screen.getByText("Failed").className).toContain("text-danger");
  });
  it("neutral word is muted", () => {
    render(<StatusDot tone="neutral">Cancelled</StatusDot>);
    expect(screen.getByText("Cancelled").className).toContain("text-text-muted");
  });
  it("hollow draws a ring, not a fill", () => {
    render(<StatusDot tone="neutral" hollow>Draft</StatusDot>);
    const dot = screen.getByText("Draft").querySelector("span");
    expect(dot?.className).toContain("border-");
    expect(dot?.className).not.toMatch(/(^|\s)bg-/);
  });
  it("filled draws a fill", () => {
    render(<StatusDot tone="success">Paid</StatusDot>);
    const dot = screen.getByText("Paid").querySelector("span");
    expect(dot?.className).toContain("bg-success");
  });
});

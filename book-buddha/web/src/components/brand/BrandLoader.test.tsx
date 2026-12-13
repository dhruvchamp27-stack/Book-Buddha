// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { BrandLoader } from "./BrandLoader";
import { LOGO_SRC, LogoMark } from "./LogoMark";

afterEach(cleanup);

describe("LogoMark", () => {
  it("shows his logo file unchanged, sized by the height given", () => {
    render(<LogoMark height={44} />);
    const mark = screen.getByTestId("logo-mark");
    expect(mark.querySelector("img")?.getAttribute("src")).toBe(LOGO_SRC);
    expect(LOGO_SRC).toBe("/brand/book-buddha-logo.png");
    expect(mark.style.getPropertyValue("--bb-logo-h")).toBe("44px");
    expect(screen.queryByTestId("logo-glow")).toBeNull();
  });

  it("glow puts the halo behind the logo, on the wrapper that carries the size", () => {
    const { container } = render(<LogoMark height={300} glow />);
    const wrapper = container.querySelector(".bb-mark") as HTMLElement;
    expect(wrapper.style.getPropertyValue("--bb-logo-h")).toBe("300px");
    expect(wrapper.querySelector('[data-testid="logo-glow"]')?.getAttribute("aria-hidden")).toBe("true");
  });

  it("motion adds the breathing or arrival class; none adds nothing", () => {
    const { container, rerender } = render(<LogoMark height={64} motion="breathe" />);
    expect(container.querySelector(".bb-breathe")).not.toBeNull();
    rerender(<LogoMark height={64} glow motion="reveal" />);
    expect(container.querySelector(".bb-mark.bb-reveal")).not.toBeNull();
    rerender(<LogoMark height={64} />);
    expect(container.querySelector(".bb-breathe, .bb-reveal")).toBeNull();
  });

  it("alt is empty by default and can name the logo when it stands alone", () => {
    const { rerender } = render(<LogoMark height={32} />);
    expect(screen.getByTestId("logo-mark").querySelector("img")?.getAttribute("alt")).toBe("");
    rerender(<LogoMark height={32} alt="Book Buddha" />);
    expect(screen.getByRole("img", { name: "Book Buddha" })).toBeTruthy();
  });
});

describe("BrandLoader", () => {
  it("glow: a status named for what is loading, with the halo", () => {
    render(<BrandLoader variant="glow" label="Checking your books" />);
    const status = screen.getByRole("status", { name: "Checking your books" });
    expect(status.querySelector('[data-testid="logo-glow"]')).not.toBeNull();
    expect(status.querySelector(".bb-breathe")).toBeNull();
  });

  it("breathe: the logo itself breathes, no halo; the label shows only when asked", () => {
    const { rerender } = render(<BrandLoader variant="breathe" label="Loading the report" />);
    const status = screen.getByRole("status", { name: "Loading the report" });
    expect(status.querySelector(".bb-breathe")).not.toBeNull();
    expect(status.querySelector('[data-testid="logo-glow"]')).toBeNull();
    expect(screen.queryByText("Loading the report")).toBeNull();
    rerender(<BrandLoader variant="breathe" label="Loading the report" showLabel />);
    expect(screen.getByText("Loading the report")).toBeTruthy();
  });
});

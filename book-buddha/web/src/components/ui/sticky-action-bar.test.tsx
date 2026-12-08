// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { StickyActionBar } from "./sticky-action-bar.js";

afterEach(cleanup);

describe("StickyActionBar", () => {
  it("is a labelled region, sticky at the bottom", () => {
    render(<StickyActionBar start={<button>Cancel</button>}><button>Save</button></StickyActionBar>);
    const bar = screen.getByRole("region", { name: "Actions" });
    expect(bar.className).toContain("sticky");
    expect(bar.className).toContain("bottom-0");
    expect(bar.className).toContain("z-10");
  });
  it("puts start on the left and children on the right", () => {
    render(<StickyActionBar start={<button>Cancel</button>}><button>Draft</button><button>Save</button></StickyActionBar>);
    const bar = screen.getByRole("region", { name: "Actions" });
    const [left, right] = Array.from(bar.children) as HTMLElement[];
    expect(within(left!).getByText("Cancel")).toBeTruthy();
    expect(within(right!).getAllByRole("button").map((b) => b.textContent)).toEqual(["Draft", "Save"]);
  });
});

// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { DocumentStatusChip, DueNote, type DocumentStatus } from "./status-chip.js";

afterEach(cleanup);

describe("DocumentStatusChip", () => {
  const words: Array<[DocumentStatus, string]> = [
    ["DRAFT", "Draft"],
    ["ISSUED", "Issued"],
    ["PARTLY_PAID", "Partly paid"],
    ["PAID", "Paid"],
    ["CANCELLED", "Cancelled"],
  ];
  it.each(words)("%s shows the word %s", (status, word) => {
    render(<DocumentStatusChip status={status} />);
    expect(screen.getByText(word)).toBeTruthy();
  });
  it("keeps the warning tone for Partly paid", () => {
    render(<DocumentStatusChip status="PARTLY_PAID" />);
    expect(screen.getByText("Partly paid").className).toContain("bg-warning-tint text-warning");
  });
});

describe("DueNote", () => {
  const today = "2025-10-22";
  it("overdue by 1 day (singular) in danger text", () => {
    render(<DueNote dueDate="2025-10-21" today={today} open />);
    const el = screen.getByText("Overdue by 1 day");
    expect(el.className).toContain("text-danger");
  });
  it("overdue across a month end", () => {
    render(<DueNote dueDate="2025-09-30" today={today} open />);
    expect(screen.getByText("Overdue by 22 days")).toBeTruthy();
  });
  it("due today", () => {
    render(<DueNote dueDate={today} today={today} open />);
    expect(screen.getByText("Due today")).toBeTruthy();
  });
  it("due in 3 days", () => {
    render(<DueNote dueDate="2025-10-25" today={today} open />);
    expect(screen.getByText("Due in 3 days")).toBeTruthy();
  });
  it("shows nothing for a closed document or no due date", () => {
    const a = render(<DueNote dueDate="2025-10-21" today={today} open={false} />);
    expect(a.container.textContent).toBe("");
    const b = render(<DueNote dueDate="" today={today} open />);
    expect(b.container.textContent).toBe("");
  });
});

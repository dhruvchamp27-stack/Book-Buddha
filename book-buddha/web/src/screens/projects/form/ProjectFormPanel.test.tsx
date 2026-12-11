// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ProjectRecord } from "../api.js";
import { ProjectFormPanel } from "./ProjectFormPanel.js";

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const saved: ProjectRecord = {
  id: "p1", companyId: "co1", customerId: "c1", name: "Pune Book Fair", startsAt: "2026-10-01", endsAt: "2026-10-31", status: "IN_PROGRESS", notes: null, active: true,
};
let calls: Array<{ method: string; url: string; body: unknown }>;
let reply: Response | undefined;

beforeEach(() => {
  calls = [];
  reply = undefined;
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    calls.push({ method, url, body: init?.body === undefined ? undefined : JSON.parse(String(init.body)) });
    if (url.startsWith("/api/customers")) return json([{ id: "c1", companyId: "co1", name: "Pune School", active: true }, { id: "c2", companyId: "co1", name: "Nashik School", active: true }]);
    if (url.startsWith("/api/settings/today")) return json({ today: "2026-12-10", source: "test" });
    if (url === "/api/projects" && method === "POST") return reply ?? json({ id: "new1" }, 201);
    if (url.startsWith("/api/projects/") && method === "PATCH") return reply ?? json({ ok: true });
    return json({}, 404);
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderPanel(project: ProjectRecord | undefined, onClose = vi.fn(), onSaved = vi.fn()): { onClose: typeof onClose; onSaved: typeof onSaved } {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ProjectFormPanel open companyId="co1" {...(project !== undefined ? { project } : {})} onClose={onClose} onSaved={onSaved} />
    </QueryClientProvider>,
  );
  return { onClose, onSaved };
}
const patches = (): Array<{ body: unknown }> => calls.filter((c) => c.method === "PATCH");

describe("Project form panel", () => {
  it("create: refuses a missing name and customer, then posts and calls onSaved with the new id", async () => {
    const user = userEvent.setup();
    const { onSaved } = renderPanel(undefined);
    await screen.findByRole("option", { name: "Pune School" });
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByText("Enter a name for the project.")).toBeTruthy();
    expect(screen.getByText("Choose the customer this project is for.")).toBeTruthy();
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(0);
    await user.type(screen.getByLabelText(/^Name/), "  Pune Book Fair ");
    await user.selectOptions(screen.getByLabelText(/^Customer/), "c1");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith("new1"));
    const post = calls.find((c) => c.method === "POST")!;
    expect(post.body).toEqual({ companyId: "co1", customerId: "c1", name: "Pune Book Fair", status: "IN_PROGRESS" });
  });

  it("refuses an end date before the start date, in plain words, without sending", async () => {
    const user = userEvent.setup();
    renderPanel(undefined);
    await screen.findByRole("option", { name: "Pune School" });
    await user.type(screen.getByLabelText(/^Name/), "Fair");
    await user.selectOptions(screen.getByLabelText(/^Customer/), "c1");
    await user.type(screen.getByLabelText("Start date"), "20/10/26");
    await user.type(screen.getByLabelText("End date"), "10/10/26");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("The end date can't be before the start date.")).toBeTruthy();
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(0);
  });

  it("edit sends only the changed fields, so the dates stay as they were", async () => {
    const user = userEvent.setup();
    const { onSaved } = renderPanel(saved);
    await screen.findByRole("option", { name: "Pune School" });
    await user.clear(screen.getByLabelText(/^Name/));
    await user.type(screen.getByLabelText(/^Name/), "Pune Fair 2026");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith("p1"));
    expect(patches()).toHaveLength(1);
    expect(patches()[0]!.body).toEqual({ name: "Pune Fair 2026" });
  });

  it("edit: clearing a date sends null for it", async () => {
    const user = userEvent.setup();
    const { onSaved } = renderPanel(saved);
    await screen.findByRole("option", { name: "Pune School" });
    await user.clear(screen.getByLabelText("End date"));
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(patches()[0]!.body).toEqual({ endsAt: null });
  });

  it("shows the server's words when it refuses, and stays open", async () => {
    reply = json({ error: "A project with that name already exists." }, 409);
    const user = userEvent.setup();
    const { onSaved } = renderPanel(saved);
    await screen.findByRole("option", { name: "Pune School" });
    await user.selectOptions(screen.getByLabelText("Status"), "COMPLETED");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect((await screen.findByRole("alert")).textContent).toBe("A project with that name already exists.");
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("asks once before closing with unsaved changes; closes straight away when nothing changed", async () => {
    const user = userEvent.setup();
    const { onClose } = renderPanel(saved);
    await screen.findByRole("option", { name: "Pune School" });
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    await user.type(screen.getByLabelText(/^Name/), "x");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Discard changes?")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(screen.queryByText("Discard changes?")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await user.click(screen.getByRole("button", { name: "Discard" }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

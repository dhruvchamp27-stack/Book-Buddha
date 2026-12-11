// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BackupsSection } from "./BackupsSection.js";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function manifest(id: string, createdAt: string, over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id,
    createdAt,
    istDate: createdAt.slice(0, 10),
    kind: "MANUAL",
    scope: "DATABASE_ONLY",
    label: null,
    status: "OK",
    files: [{ path: "book-buddha.db", sizeBytes: 2 * 1024 * 1024, sha256: "x" }],
    included: [],
    notIncluded: [],
    verification: null,
    ...over,
  };
}

let backups: Array<Record<string, unknown>>;
let verifyReply: Record<string, unknown>;
let posts: Array<{ url: string; body: unknown }>;

beforeEach(() => {
  posts = [];
  backups = [
    { id: "bk-old", manifest: manifest("bk-old", "2026-12-01T05:00:00.000Z", { label: "Before import" }), problem: null },
    { id: "bk-new", manifest: manifest("bk-new", "2026-12-09T05:00:00.000Z", { scope: "EVERYTHING" }), problem: null },
  ];
  verifyReply = { ok: true, checks: [{ name: "manifest", ok: true, detail: "manifest.json is readable." }] };
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    if (method === "POST") posts.push({ url, body: init?.body === undefined ? undefined : JSON.parse(String(init.body)) });
    if (url === "/api/backups" && method === "POST") {
      backups = [{ id: "bk-fresh", manifest: manifest("bk-fresh", "2026-12-10T05:00:00.000Z"), problem: null }, ...backups];
      return json(manifest("bk-fresh", "2026-12-10T05:00:00.000Z"), 201);
    }
    if (url === "/api/backups") return json({ backups });
    if (url.endsWith("/verify")) return json(verifyReply);
    return json({}, 404);
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderPage(): void {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <BackupsSection />
    </QueryClientProvider>,
  );
}

describe("Backups section", () => {
  it("lists backups newest first with scope, size and label, and says restore comes with the desktop app", async () => {
    renderPage();
    expect(screen.getByRole("heading", { level: 1, name: "Backups" })).toBeTruthy();
    const items = await screen.findAllByRole("listitem");
    const rows = items.filter((li) => within(li).queryByRole("button", { name: /Check this backup/ }) !== null);
    expect(rows).toHaveLength(2);
    expect(within(rows[0]!).getByText("Books and attached files")).toBeTruthy();
    expect(within(rows[1]!).getByText("Books only")).toBeTruthy();
    expect(within(rows[1]!).getByText("“Before import”")).toBeTruthy();
    expect(within(rows[0]!).getByText("2.0 MB")).toBeTruthy();
    expect(screen.getByText("Restoring a backup comes with the desktop app.")).toBeTruthy();
  });

  it("makes a backup with the chosen scope and note, then shows it at the top", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findAllByRole("button", { name: /Check this backup/ });
    await user.click(screen.getByLabelText(/Books and attached files/));
    await user.type(screen.getByLabelText(/A note to remember it by/), " before March ");
    await user.click(screen.getByRole("button", { name: "Back up now" }));
    await waitFor(() => expect(screen.getAllByRole("button", { name: /Check this backup/ })).toHaveLength(3));
    expect(posts[0]).toEqual({ url: "/api/backups", body: { scope: "EVERYTHING", label: "before March" } });
  });

  it("checks a backup and shows each failed check in words with the server's detail", async () => {
    const user = userEvent.setup();
    verifyReply = {
      ok: false,
      checks: [
        { name: "manifest", ok: true, detail: "manifest.json is readable." },
        { name: "sha256:book-buddha.db", ok: false, detail: "The file has changed since the backup was made." },
        { name: "journal_balances", ok: false, detail: "Total debits 100 paise but credits 90 paise." },
      ],
    };
    renderPage();
    const buttons = await screen.findAllByRole("button", { name: /Check this backup/ });
    await user.click(buttons[0]!);
    await screen.findByText(/This backup has problems/);
    expect(posts[0]?.url).toBe("/api/backups/bk-new/verify");
    expect(screen.getByText("The file has changed since the backup was made.")).toBeTruthy();
    expect(screen.getByText("Total debits 100 paise but credits 90 paise.")).toBeTruthy();
    expect(screen.getByText(/File unchanged: book-buddha\.db/)).toBeTruthy();
    expect(screen.getAllByText(/Failed:/)).toHaveLength(2);
    expect(screen.getAllByText(/Passed:/)).toHaveLength(1);
  });
});

// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessProvider } from "../../../app/BusinessSwitcher.js";
import { ImportSection } from "./ImportSection.js";

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const KINDS = [
  {
    kind: "customers",
    scope: "COMPANY",
    fields: [
      { key: "name", label: "Customer name", required: true, synonyms: ["name"] },
      { key: "email", label: "Email", required: false, synonyms: [] },
    ],
  },
  {
    kind: "invoices",
    scope: "BUSINESS",
    groupBy: "number",
    fields: [
      { key: "number", label: "Invoice number", required: true, synonyms: [] },
      { key: "date", label: "Date", required: true, synonyms: [] },
    ],
  },
];

const INSPECT = {
  kind: "customers",
  format: "csv",
  encoding: "utf-8",
  delimiter: ",",
  headers: ["Name", "E-mail"],
  rowCount: 3,
  sampleRows: [{ Name: "Asha", "E-mail": "a@x.in" }],
  suggestedColumnMap: { name: "Name" },
};

function run(over: Partial<Record<string, unknown>> = {}): Record<string, unknown> {
  return { mode: "PREVIEW", kind: "customers", totalRows: 3, units: 3, created: 2, updated: 0, skipped: 0, failed: 1, backdatedRows: 0, backdated: 0, outcomes: [], ...over };
}

type Call = { method: string; url: string; body: Record<string, unknown> | undefined };
let calls: Call[];
let previewReply: Record<string, unknown>;
let commitReply: (body: Record<string, unknown>) => Response;

beforeEach(() => {
  localStorage.clear();
  calls = [];
  previewReply = run({ outcomes: [{ rowNumbers: [4], reference: "r4", status: "FAILED", message: "The email is not valid." }, { rowNumbers: [2], reference: "r2", status: "CREATED" }] });
  commitReply = () => json(run({ mode: "COMMIT", failed: 1, outcomes: [{ rowNumbers: [4], reference: "r4", status: "FAILED", message: "The email is not valid." }] }));
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    const body = init?.body === undefined ? undefined : (JSON.parse(String(init.body)) as Record<string, unknown>);
    calls.push({ method, url, body });
    if (url.startsWith("/api/companies")) return json([{ id: "co1", name: "Lotus Books", accountingBasis: "accrual" }]);
    if (url.startsWith("/api/businesses")) return json([{ id: "b1", companyId: "co1", name: "Main Store" }]);
    if (url.startsWith("/api/imports/kinds")) return json({ kinds: KINDS });
    if (url.startsWith("/api/imports/last")) return json({ imports: [{ kind: "items", committedAt: "2026-12-01T10:00:00.000Z", fileName: "items.csv", created: 7, skipped: 1, failed: 0 }] });
    if (url.startsWith("/api/imports/inspect")) return json(INSPECT);
    if (url.startsWith("/api/imports/preview")) return json(previewReply);
    if (url.startsWith("/api/imports/commit")) return commitReply(body ?? {});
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
      <BusinessProvider>
        <ImportSection />
      </BusinessProvider>
    </QueryClientProvider>,
  );
}

async function toCheckStep(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await user.click(await screen.findByLabelText(/Customers/));
  await user.click(screen.getByRole("button", { name: "Next" }));
  await user.upload(screen.getByLabelText("Choose a file to import"), new File(["Name,E-mail\nAsha,a@x.in\n"], "customers.csv", { type: "text/csv" }));
  await screen.findByText(/3 rows found/);
  await user.click(screen.getByRole("button", { name: "Next" }));
  await user.click(await screen.findByRole("button", { name: "Check the file" }));
  await screen.findByText("Here is what will happen");
}

describe("Import section", () => {
  it("walks the four steps and commits with the suggested column map", async () => {
    const user = userEvent.setup();
    renderPage();
    expect(screen.getByRole("heading", { level: 1, name: "Import" })).toBeTruthy();
    await screen.findByText("items.csv"); // Recent imports

    await user.click(await screen.findByLabelText(/Customers/));
    await user.click(screen.getByRole("button", { name: "Next" }));
    await user.upload(screen.getByLabelText("Choose a file to import"), new File(["Name,E-mail\nAsha,a@x.in\n"], "customers.csv", { type: "text/csv" }));
    await screen.findByText(/3 rows found/);
    const inspect = calls.find((c) => c.url === "/api/imports/inspect");
    expect(inspect?.body?.["kind"]).toBe("customers");
    expect(inspect?.body?.["fileName"]).toBe("customers.csv");
    expect(typeof inspect?.body?.["contentBase64"]).toBe("string");

    await user.click(screen.getByRole("button", { name: "Next" }));
    // The server's guess is pre-filled; the required field is marked.
    const nameSelect = (await screen.findByLabelText(/Customer name/)) as HTMLSelectElement;
    expect(nameSelect.value).toBe("Name");
    expect(screen.getByText("(required)")).toBeTruthy();
    await user.selectOptions(screen.getByLabelText("Email"), "E-mail");
    await user.selectOptions(screen.getByLabelText(/How are dates written/), "YYYY-MM-DD");
    await user.click(screen.getByRole("button", { name: "Check the file" }));

    await screen.findByText("Here is what will happen");
    const preview = calls.find((c) => c.url === "/api/imports/preview");
    expect(preview?.body).toMatchObject({ kind: "customers", companyId: "co1", columnMap: { name: "Name", email: "E-mail" }, dateFormat: "YYYY-MM-DD" });
    expect(preview?.body?.["businessId"]).toBeUndefined();

    await user.click(screen.getByRole("button", { name: "Import" }));
    await screen.findByText("Import finished");
    const commit = calls.find((c) => c.url === "/api/imports/commit");
    expect(commit?.body).toMatchObject({ kind: "customers", columnMap: { name: "Name", email: "E-mail" } });
    expect(commit?.body?.["confirmBackdatedMonth"]).toBeUndefined();
  });

  it("lists each failed row with its reason in words", async () => {
    const user = userEvent.setup();
    renderPage();
    await toCheckStep(user);
    const failed = screen.getByRole("region", { name: "Rows that could not be imported" });
    expect(within(failed).getByText("Row 4:")).toBeTruthy();
    expect(within(failed).getByText("The email is not valid.")).toBeTruthy();
  });

  it("asks before importing back-dated rows, then sends the confirmation", async () => {
    const user = userEvent.setup();
    previewReply = run({ failed: 0, backdated: 2, backdatedRows: 2 });
    commitReply = (body) => (body["confirmBackdatedMonth"] === true ? json(run({ mode: "COMMIT", created: 3, failed: 0, backdated: 2 })) : json({ error: "2 rows are dated in a month already reported" }, 400));
    renderPage();
    await toCheckStep(user);
    await user.click(screen.getByRole("button", { name: "Import" }));
    const dialog = await screen.findByRole("dialog");
    const anyway = within(dialog).getByRole("button", { name: "Import anyway" }) as HTMLButtonElement;
    expect(anyway.disabled).toBe(true);
    await user.click(within(dialog).getByRole("checkbox"));
    await user.click(anyway);
    await screen.findByText("Import finished");
    const commits = calls.filter((c) => c.url === "/api/imports/commit");
    expect(commits).toHaveLength(1);
    expect(commits[0]?.body?.["confirmBackdatedMonth"]).toBe(true);
  });

  it("when the server refuses an unconfirmed commit, asks and sends it again with the flag", async () => {
    const user = userEvent.setup();
    previewReply = run({ failed: 0, backdated: 0 });
    commitReply = (body) => (body["confirmBackdatedMonth"] === true ? json(run({ mode: "COMMIT", created: 3, failed: 0 })) : json({ error: "1 row is dated in a month already reported. Nothing was imported." }, 400));
    renderPage();
    await toCheckStep(user);
    await user.click(screen.getByRole("button", { name: "Import" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("checkbox"));
    await user.click(within(dialog).getByRole("button", { name: "Import anyway" }));
    await screen.findByText("Import finished");
    const commits = calls.filter((c) => c.url === "/api/imports/commit");
    expect(commits.map((c) => c.body?.["confirmBackdatedMonth"])).toEqual([undefined, true]);
  });

  it("keeps Check the file off until the required column is matched", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByLabelText(/Customers/));
    await user.click(screen.getByRole("button", { name: "Next" }));
    await user.upload(screen.getByLabelText("Choose a file to import"), new File(["x"], "customers.csv", { type: "text/csv" }));
    await screen.findByText(/3 rows found/);
    await user.click(screen.getByRole("button", { name: "Next" }));
    await user.selectOptions(await screen.findByLabelText(/Customer name/), "");
    expect((screen.getByRole("button", { name: "Check the file" }) as HTMLButtonElement).disabled).toBe(true);
    await waitFor(() => expect(screen.getByText(/Still to match: Customer name/)).toBeTruthy());
  });
});

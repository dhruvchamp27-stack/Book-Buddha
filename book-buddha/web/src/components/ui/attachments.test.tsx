// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AttachmentDrop, checkFile, MAX_ATTACHMENT_BYTES } from "./attachment-drop.js";
import { AttachmentList, formatFileSize } from "./attachment-list.js";

let listed: unknown[];
let calls: Array<{ method: string; url: string; body?: unknown }>;
let uploadReply: { status: number; body: unknown };

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

beforeEach(() => {
  calls = [];
  listed = [{ id: "a1", entityType: "INVOICE", entityId: "i1", originalFilename: "po.pdf", mimeType: "application/pdf", sizeBytes: 122880, createdAt: "2025-10-22T08:00:00.000Z" }];
  uploadReply = { status: 201, body: { id: "a2" } };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      calls.push({ method, url, ...(typeof init?.body === "string" ? { body: JSON.parse(init.body) } : {}) });
      if (url.startsWith("/api/attachments?")) return json(listed);
      if (url === "/api/attachments" && method === "POST") return json(uploadReply.body, uploadReply.status);
      if (url === "/api/attachments/a1" && method === "DELETE") return new Response(null, { status: 204 });
      return json({}, 404);
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function wrap(ui: React.ReactElement): void {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}
const chooser = (): HTMLInputElement => screen.getByLabelText("Choose a file to attach") as HTMLInputElement;
const pick = (file: File): void => {
  fireEvent.change(chooser(), { target: { files: [file] } });
};
const uploads = (): typeof calls => calls.filter((c) => c.method === "POST");

describe("checkFile", () => {
  it("refuses over 10 MB and unknown types, accepts a PDF at the limit", () => {
    expect(checkFile({ name: "a.pdf", type: "application/pdf", size: MAX_ATTACHMENT_BYTES })).toBeNull();
    expect(checkFile({ name: "a.pdf", type: "application/pdf", size: MAX_ATTACHMENT_BYTES + 1 })).toBe("File is bigger than 10 MB");
    expect(checkFile({ name: "a.exe", type: "application/x-msdownload", size: 10 })).toMatch(/^This file type can't be attached\. Use PDF/);
  });
  it("falls back to the extension when the browser gives no type", () => {
    expect(checkFile({ name: "scan.JPG", type: "", size: 10 })).toBeNull();
  });
});

describe("formatFileSize", () => {
  it("uses KB under a megabyte and MB above", () => {
    expect(formatFileSize(122880)).toBe("120 KB");
    expect(formatFileSize(1_500_000)).toBe("1.4 MB");
  });
});

describe("AttachmentDrop", () => {
  it("states what is allowed", () => {
    wrap(<AttachmentDrop entityType="INVOICE" entityId="i1" />);
    expect(screen.getByText(/Allowed: PDF, JPG, PNG.*up to 10 MB/)).toBeTruthy();
  });

  it("refuses a too-big file in the browser and sends nothing", async () => {
    wrap(<AttachmentDrop entityType="INVOICE" entityId="i1" />);
    const big = new File(["x"], "big.pdf", { type: "application/pdf" });
    Object.defineProperty(big, "size", { value: MAX_ATTACHMENT_BYTES + 1 });
    pick(big);
    expect((await screen.findByRole("alert")).textContent).toBe("File is bigger than 10 MB");
    expect(uploads()).toHaveLength(0);
  });

  it("refuses a wrong type in the browser and sends nothing", async () => {
    wrap(<AttachmentDrop entityType="INVOICE" entityId="i1" />);
    pick(new File(["x"], "run.exe", { type: "application/x-msdownload" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/^This file type can't be attached\. Use PDF, JPG, PNG/);
    expect(uploads()).toHaveLength(0);
  });

  it("posts the entity, name, type and the file as base64", async () => {
    wrap(<AttachmentDrop entityType="INVOICE" entityId="i1" />);
    pick(new File(["hello"], "po.pdf", { type: "application/pdf" }));
    await waitFor(() => expect(uploads()).toHaveLength(1));
    expect(uploads()[0]?.body).toEqual({ entityType: "INVOICE", entityId: "i1", fileName: "po.pdf", mimeType: "application/pdf", contentBase64: "aGVsbG8=" });
  });

  it("shows the server's refusal as written", async () => {
    uploadReply = { status: 400, body: { error: "File content does not look like a real application/pdf file.", code: "BAD_REQUEST" } };
    wrap(<AttachmentDrop entityType="INVOICE" entityId="i1" />);
    pick(new File(["hello"], "po.pdf", { type: "application/pdf" }));
    expect((await screen.findByRole("alert")).textContent).toBe("File content does not look like a real application/pdf file.");
  });

  it("accepts a dropped file", async () => {
    wrap(<AttachmentDrop entityType="CREDIT_NOTE" entityId="c9" />);
    const zone = document.querySelector("[data-slot=attachment-drop]")!;
    fireEvent.drop(zone, { dataTransfer: { files: [new File(["hello"], "photo.png", { type: "image/png" })] } });
    await waitFor(() => expect(uploads()).toHaveLength(1));
    expect(uploads()[0]?.body).toMatchObject({ entityType: "CREDIT_NOTE", entityId: "c9", mimeType: "image/png" });
  });
});

describe("AttachmentList", () => {
  it("lists name, size and date", async () => {
    wrap(<AttachmentList entityType="INVOICE" entityId="i1" />);
    expect(await screen.findByText("po.pdf")).toBeTruthy();
    expect(screen.getByText("120 KB")).toBeTruthy();
    expect(screen.getByText("22/10/25")).toBeTruthy();
    expect(calls[0]?.url).toBe("/api/attachments?entityType=INVOICE&entityId=i1");
  });

  it("says when nothing is attached", async () => {
    listed = [];
    wrap(<AttachmentList entityType="INVOICE" entityId="i1" />);
    expect(await screen.findByText("Nothing attached yet.")).toBeTruthy();
  });

  it("asks before removing, then deletes", async () => {
    wrap(<AttachmentList entityType="INVOICE" entityId="i1" />);
    await userEvent.click(await screen.findByRole("button", { name: "Remove po.pdf" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Remove po.pdf?")).toBeTruthy();
    expect(within(dialog).getByText("This deletes the file.")).toBeTruthy();
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);
    await userEvent.click(within(dialog).getByRole("button", { name: "Remove file" }));
    await waitFor(() => expect(calls.filter((c) => c.method === "DELETE" && c.url === "/api/attachments/a1")).toHaveLength(1));
  });

  it("keeps the file when the person says so", async () => {
    wrap(<AttachmentList entityType="INVOICE" entityId="i1" />);
    await userEvent.click(await screen.findByRole("button", { name: "Remove po.pdf" }));
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Keep file" }));
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);
  });
});

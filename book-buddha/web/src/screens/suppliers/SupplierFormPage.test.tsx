// @vitest-environment jsdom
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installFake, newFake, renderSuppliers, supplier, writes, type FakeSuppliers } from "./testHarness.js";

let fake: FakeSuppliers;

beforeEach(() => {
  localStorage.clear();
  fake = newFake([
    supplier({
      id: "s1",
      name: "Aarav Paper",
      classification: "Company",
      phone: "98765 43210",
      email: "aarav@example.com",
      gstin: "27ABCDE1234F1Z5",
    }),
    supplier({ id: "s9", name: "Old Binders", active: false }),
  ]);
  installFake(fake);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("New supplier form", () => {
  it("blank Save shows the Name error, focuses the Name box and sends nothing", async () => {
    const user = userEvent.setup();
    await renderSuppliers("/suppliers/new");
    await screen.findByRole("heading", { name: "New supplier" });
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Enter the supplier's name.")).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText(/^Name/));
    expect(writes(fake)).toHaveLength(0);
  });

  it("checks the email before sending", async () => {
    const user = userEvent.setup();
    await renderSuppliers("/suppliers/new");
    await user.type(screen.getByLabelText(/^Name/), "New Press");
    await user.type(screen.getByLabelText(/^Email/), "not-an-email");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText(/Enter a valid email address/)).toBeTruthy();
    expect(writes(fake)).toHaveLength(0);
  });

  it("creates with only the filled fields and goes back to the list", async () => {
    const user = userEvent.setup();
    await renderSuppliers("/suppliers/new");
    await user.type(screen.getByLabelText(/^Name/), "New Press");
    await user.type(screen.getByLabelText(/^Phone/), "99999");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("heading", { name: "Suppliers" });
    expect(writes(fake)).toEqual([{ method: "POST", path: "/suppliers", body: { companyId: "co1", name: "New Press", phone: "99999" } }]);
  });

  it("warns about a same name in different capitals and only creates after Save anyway", async () => {
    const user = userEvent.setup();
    await renderSuppliers("/suppliers/new");
    await screen.findByRole("heading", { name: "New supplier" });
    await waitFor(() => expect(fake.calls.some((c) => c.path.startsWith("/suppliers"))).toBe(true));
    await user.type(screen.getByLabelText(/^Name/), "  AARAV paper ");
    await user.click(screen.getByRole("button", { name: "Save" }));
    const banner = await screen.findByRole("region", { name: "Possible duplicates" });
    expect(within(banner).getByText(/Aarav Paper/)).toBeTruthy();
    expect(writes(fake)).toHaveLength(0);
    await user.click(within(banner).getByRole("button", { name: "Save anyway" }));
    await screen.findByRole("heading", { name: "Suppliers" });
    expect(writes(fake)).toHaveLength(1);
  });

  it("warns about the same GSTIN, and Change details keeps the form and creates nothing", async () => {
    const user = userEvent.setup();
    await renderSuppliers("/suppliers/new");
    await screen.findByRole("heading", { name: "New supplier" });
    await waitFor(() => expect(fake.calls.some((c) => c.path.startsWith("/suppliers"))).toBe(true));
    await user.type(screen.getByLabelText(/^Name/), "Different Name");
    await user.type(screen.getByLabelText(/^GSTIN/), "27abcde1234f1z5");
    await user.click(screen.getByRole("button", { name: "Save" }));
    const banner = await screen.findByRole("region", { name: "Possible duplicates" });
    await user.click(within(banner).getByRole("button", { name: "Change details" }));
    expect(screen.queryByRole("region", { name: "Possible duplicates" })).toBeNull();
    expect((screen.getByLabelText(/^Name/) as HTMLInputElement).value).toBe("Different Name");
    expect(writes(fake)).toHaveLength(0);
  });

  it("a double click on Save creates one supplier", async () => {
    const user = userEvent.setup();
    await renderSuppliers("/suppliers/new");
    await screen.findByRole("heading", { name: "New supplier" });
    await waitFor(() => expect(fake.calls.some((c) => c.path.startsWith("/suppliers"))).toBe(true));
    await user.type(screen.getByLabelText(/^Name/), "New Press");
    await user.dblClick(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("heading", { name: "Suppliers" });
    expect(writes(fake).filter((c) => c.method === "POST")).toHaveLength(1);
  });

  it("shows the server's refusal and keeps what was typed", async () => {
    fake.refuse["POST /suppliers"] = { status: 400, body: { error: "That name is not allowed." } };
    const user = userEvent.setup();
    await renderSuppliers("/suppliers/new");
    await screen.findByRole("heading", { name: "New supplier" });
    await waitFor(() => expect(fake.calls.some((c) => c.path.startsWith("/suppliers"))).toBe(true));
    await user.type(screen.getByLabelText(/^Name/), "New Press");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("That name is not allowed.");
    expect((screen.getByLabelText(/^Name/) as HTMLInputElement).value).toBe("New Press");
    expect(screen.getByRole("button", { name: "Save" })).toHaveProperty("disabled", false);
  });

  it("opens as a panel; Esc after typing asks Discard changes?", async () => {
    const user = userEvent.setup();
    await renderSuppliers("/suppliers/new");
    expect(await screen.findByRole("dialog")).toBeTruthy();
    await user.type(screen.getByLabelText(/^Name/), "Half typed");
    await user.keyboard("{Escape}");
    expect(await screen.findByText("Discard changes?")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Discard" }));
    await screen.findByRole("heading", { name: "Suppliers" });
    expect(writes(fake)).toHaveLength(0);
  });

  it("ticked shipping-same sends the billing text as the shipping text", async () => {
    const user = userEvent.setup();
    await renderSuppliers("/suppliers/new");
    await screen.findByRole("heading", { name: "New supplier" });
    await waitFor(() => expect(fake.calls.some((c) => c.path.startsWith("/suppliers"))).toBe(true));
    await user.type(screen.getByLabelText(/^Name/), "New Press");
    await user.type(screen.getByLabelText("Bill to"), "12 Park Road");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("heading", { name: "Suppliers" });
    expect(writes(fake)[0]?.body).toMatchObject({ billingAddress: "12 Park Road", shippingAddress: "12 Park Road" });
  });

  it("uses the Bill to / Ship to wording", async () => {
    const user = userEvent.setup();
    await renderSuppliers("/suppliers/new");
    await screen.findByRole("heading", { name: "New supplier" });
    expect(screen.getByLabelText("Bill to")).toBeTruthy();
    expect(screen.getByLabelText("Ship to same as Bill to")).toBeTruthy();
    expect(screen.queryByLabelText("Billing address")).toBeNull();
    await user.click(screen.getByLabelText("Ship to same as Bill to"));
    expect(screen.getByLabelText("Ship to")).toBeTruthy();
  });
});

describe("Edit supplier form", () => {
  it("fills the form from the list", async () => {
    await renderSuppliers("/suppliers/s1/edit");
    await screen.findByRole("heading", { name: "Aarav Paper" });
    expect((screen.getByLabelText(/^Name/) as HTMLInputElement).value).toBe("Aarav Paper");
    expect((screen.getByLabelText(/^GSTIN/) as HTMLInputElement).value).toBe("27ABCDE1234F1Z5");
  });

  it("sends only the changed fields, and null for a cleared one", async () => {
    const user = userEvent.setup();
    await renderSuppliers("/suppliers/s1/edit");
    await screen.findByRole("heading", { name: "Aarav Paper" });
    await user.clear(screen.getByLabelText(/^Phone/));
    await user.click(screen.getByRole("button", { name: "+ Add second phone" }));
    await user.type(screen.getByLabelText("Second phone"), "011 2222");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("heading", { name: "Suppliers" });
    expect(writes(fake)).toEqual([{ method: "PATCH", path: "/suppliers/s1", body: { phone: null, phone2: "011 2222" } }]);
  });

  it("says Supplier not found for an unknown id", async () => {
    await renderSuppliers("/suppliers/zzz/edit");
    await screen.findByRole("heading", { name: "Supplier not found" });
  });

  it("shows an inactive note with Mark active", async () => {
    const user = userEvent.setup();
    await renderSuppliers("/suppliers/s9/edit");
    await screen.findByText("This supplier is inactive.");
    await user.click(screen.getByRole("button", { name: "Mark active" }));
    await waitFor(() => expect(writes(fake)).toEqual([{ method: "POST", path: "/suppliers/s9/active", body: { active: true } }]));
  });
});

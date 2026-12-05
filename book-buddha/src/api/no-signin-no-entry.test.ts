import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AccountingRepository } from "../database/repository.js";
import { auditActor, requireAuditActor, UNAUTHENTICATED_ACTOR, verifyAuditChain } from "../database/audit-log.js";
import { buildApi } from "./server.js";

/**
 * FIX-4 #17 (S21-1 (17)) "No sign-in = no entry, ever": with auth on, no audit row may carry a
 * blank actor, and the database refuses a write that has no signed-in user attached.
 */
const PASSWORD = "Secret123";
let tmp: string;
let repository: AccountingRepository;
let app: ReturnType<typeof buildApi>;

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bb-no-signin-"));
  repository = new AccountingRepository();
  app = buildApi(repository, { attachmentStorageRoot: path.join(tmp, "attachments"), backupsRoot: path.join(tmp, "backups") });
});

afterEach(async () => {
  await app.close();
  repository.close();
  fs.rmSync(tmp, { recursive: true, force: true });
});

const actorOf = (action: string): Array<string | null> =>
  (repository.db.prepare("SELECT actor_id FROM audit_events WHERE action = ? ORDER BY id").all(action) as Array<{ actor_id: string | null }>)
    .map((r) => r.actor_id);
const blankActors = (): number =>
  (repository.db.prepare("SELECT COUNT(*) AS n FROM audit_events WHERE actor_id IS NULL").get() as { n: number }).n;

async function signIn(): Promise<{ userId: string; token: string }> {
  const setup = await app.inject({ method: "POST", url: "/auth/setup", payload: { password: PASSWORD } });
  expect(setup.statusCode).toBe(201);
  const login = await app.inject({ method: "POST", url: "/auth/login", payload: { password: PASSWORD } });
  expect(login.statusCode).toBe(200);
  return { userId: setup.json<{ id: string }>().id, token: login.json<{ token: string }>().token };
}

describe("#17: sign-in events always name who did them", () => {
  it("setup, sign-in and recovery name the user; a failed sign-in is 'unauthenticated'", async () => {
    const setup = await app.inject({ method: "POST", url: "/auth/setup", payload: { password: PASSWORD } });
    const { id: userId, recoveryCode } = setup.json<{ id: string; recoveryCode: string }>();
    expect((await app.inject({ method: "POST", url: "/auth/login", payload: { password: "Wrong999" } })).statusCode).toBe(401);
    expect((await app.inject({ method: "POST", url: "/auth/login", payload: { password: PASSWORD } })).statusCode).toBe(200);
    const recovered = await app.inject({ method: "POST", url: "/auth/recover", payload: { recoveryCode, newPassword: "Newpass456" } });
    expect(recovered.statusCode).toBe(200);

    expect(actorOf("auth.admin_created")).toEqual([userId]);
    expect(actorOf("auth.login_failed")).toEqual([UNAUTHENTICATED_ACTOR]);
    expect(actorOf("auth.login_succeeded")).toEqual([userId]);
    expect(actorOf("auth.password_recovered")).toEqual([userId]);
    expect(blankActors()).toBe(0);
    expect(verifyAuditChain(repository.db).ok).toBe(true);
  });
});

describe("#17: the database refuses a write with no signed-in user", () => {
  it("strict database: a direct write with no actor is refused and nothing is saved; with an actor it goes through", () => {
    const strict = new AccountingRepository();
    try {
      const companyId = strict.createCompany({ name: "Co", accountingBasis: "ACCRUAL" }); // before strict: allowed
      requireAuditActor(strict.db);
      expect(() => strict.createCustomer({ companyId, name: "Asha School" })).toThrow("No sign-in, no entry");
      expect(strict.listCustomers(companyId)).toEqual([]);
      auditActor.run("user-1", () => strict.createCustomer({ companyId, name: "Asha School" }));
      expect(strict.listCustomers(companyId).map((c) => c.name)).toEqual(["Asha School"]);
      expect(verifyAuditChain(strict.db).ok).toBe(true);
    } finally {
      strict.close();
    }
  });
});

describe("#17: with sign-in on, routes across the app leave no blank actor", () => {
  it("masters, a bank account, an invoice, an attachment upload and a backup all record the signed-in user", async () => {
    const { userId, token } = await signIn();
    const headers = { authorization: `Bearer ${token}` };
    const post = async (url: string, payload: object, status = 201) => {
      const res = await app.inject({ method: "POST", url, payload, headers });
      expect(res.statusCode, `${url}: ${res.body}`).toBe(status);
      return res.json<Record<string, unknown>>();
    };

    const companyId = (await post("/companies", { name: "Co" })).id as string;
    await post("/customers", { companyId, name: "Asha School" });
    await post("/bank-accounts", { companyId, name: "HDFC", kind: "CURRENT" });
    // An invoice to attach a scan to, saved as the signed-in user (no draft route shape needed here).
    const businessId = repository.listBusinesses(companyId)[0]?.id
      ?? auditActor.run(userId, () => repository.createBusiness({ companyId, name: "Books" }));
    const customerId = repository.listCustomers(companyId)[0]!.id;
    auditActor.run(userId, () => repository.saveDraft({
      id: "inv-1", number: "INV-1", businessId, customerId, paymentAccount: "RECEIVABLES", status: "DRAFT",
      lines: [{ description: "Atlas", quantity: 1, unitPricePaise: 1000 }],
    }));
    const pdf = Buffer.alloc(200, 0x41);
    pdf.write("%PDF-1.4\n", 0, "latin1");
    await post("/attachments", { entityType: "INVOICE", entityId: "inv-1", fileName: "scan.pdf", mimeType: "application/pdf", contentBase64: pdf.toString("base64") });
    await post("/backups", { scope: "DATABASE_ONLY", label: "check" });

    expect(blankActors()).toBe(0);
    const actors = repository.db.prepare("SELECT DISTINCT actor_id FROM audit_events").all() as Array<{ actor_id: string }>;
    expect(actors.map((a) => a.actor_id)).toEqual([userId]);
    expect(verifyAuditChain(repository.db).ok).toBe(true);
  });
});

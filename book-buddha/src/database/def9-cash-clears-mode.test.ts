import { describe, expect, it } from "vitest";
import type { Invoice } from "../accounting/types.js";
import { AccountingRepository } from "./repository.js";
import { todayAt } from "./test-clock.js";

/**
 * DEF-9 (acceptance P13): choosing Cash on an edit left the old bank mode and reference behind, so a
 * cash receipt could print "NEFT UTR1". The S17 keep-on-edit rule stays for everything else; the one
 * exception is a NEW cash account sent without a mode / reference, which clears both.
 *
 * Only an invoice draft has an edit path. A purchase bill or expense is created once and never
 * edited (no update method exists), so the keep-on-edit rule - and this exception - cannot arise there.
 */

function world() {
  const repository = new AccountingRepository(":memory:", todayAt("2025-03-31"));
  const companyId = repository.createCompany({ name: "Co", accountingBasis: "ACCRUAL" });
  const businessId = repository.createBusiness({ companyId, name: "Books" });
  const customerId = repository.createCustomer({ companyId, name: "Asha" });
  repository.db
    .prepare("INSERT INTO chart_accounts (code, company_id, name, type, role, parent_code, active, created_at, updated_at) VALUES ('HDFC', ?, 'HDFC account', 'ASSET', 'BANK', NULL, 1, ?, ?)")
    .run(companyId, "2026-01-01T00:00:00.000Z", "2026-01-01T00:00:00.000Z");
  return { repository, businessId, customerId };
}

function invoice(w: ReturnType<typeof world>, extra: Record<string, unknown> = {}): Invoice & Record<string, unknown> {
  return {
    id: "d1", number: "INV-d1", businessId: w.businessId, customerId: w.customerId, invoiceDate: "2025-10-10",
    taxType: "NONE", taxRateBasisPoints: 0, paymentAccount: "CASH", status: "DRAFT",
    lines: [{ description: "Books", quantity: 1, unitPricePaise: 500_000 }],
    ...extra,
  };
}

function seeded() {
  const w = world();
  w.repository.saveDraft(invoice(w, { moneyAccount: "HDFC", paymentMode: "NEFT", paymentReference: "UTR1" }));
  const stored = () => w.repository.db.prepare("SELECT money_account, payment_mode, payment_reference FROM invoices WHERE id = 'd1'").get();
  return { w, stored };
}

describe("DEF-9: choosing Cash on an edit clears the old bank mode and reference", () => {
  it("sending only moneyAccount CASH -> account CASH, mode null, reference null", () => {
    const { w, stored } = seeded();
    try {
      w.repository.updateDraft(invoice(w, { moneyAccount: "CASH" }));
      expect(stored()).toEqual({ money_account: "CASH", payment_mode: null, payment_reference: null });
    } finally { w.repository.close(); }
  });

  it("a plain edit sending nothing keeps HDFC / NEFT / UTR1", () => {
    const { w, stored } = seeded();
    try {
      w.repository.updateDraft(invoice(w));
      expect(stored()).toEqual({ money_account: "HDFC", payment_mode: "NEFT", payment_reference: "UTR1" });
    } finally { w.repository.close(); }
  });

  it("Cash sent WITH a mode and a reference keeps them as sent", () => {
    const { w, stored } = seeded();
    try {
      w.repository.updateDraft(invoice(w, { moneyAccount: "CASH", paymentMode: "CASH", paymentReference: "RCPT 7" }));
      expect(stored()).toEqual({ money_account: "CASH", payment_mode: "CASH", payment_reference: "RCPT 7" });
    } finally { w.repository.close(); }
  });

  it("Cash sent with only a reference keeps that reference and clears the unsent mode", () => {
    const { w, stored } = seeded();
    try {
      w.repository.updateDraft(invoice(w, { moneyAccount: "CASH", paymentReference: "RCPT 8" }));
      expect(stored()).toEqual({ money_account: "CASH", payment_mode: null, payment_reference: "RCPT 8" });
    } finally { w.repository.close(); }
  });

  it("re-sending the SAME account (HDFC) or a bank account without a mode still keeps the stored mode", () => {
    const { w, stored } = seeded();
    try {
      w.repository.updateDraft(invoice(w, { moneyAccount: "HDFC" }));
      expect(stored()).toEqual({ money_account: "HDFC", payment_mode: "NEFT", payment_reference: "UTR1" });
    } finally { w.repository.close(); }
  });
});

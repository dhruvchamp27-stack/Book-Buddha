import type Database from "better-sqlite3";

/**
 * P10-Q2. "Do the books tie?" A read-only health check: it reuses the existing report functions (no new
 * accounting SQL) and writes nothing, not even an audit event.
 *
 * Each line is a pass/fail with a plain-English label, a one-sentence detail and, where two figures are
 * compared, both of them in paise.
 */

export interface BooksCheckFigures {
  readonly leftLabel: string;
  readonly leftPaise: number;
  readonly rightLabel: string;
  readonly rightPaise: number;
  readonly differencePaise: number;
}

export interface BooksCheckLine {
  readonly key: "database" | "trial-balance" | "receivables" | "payables" | "stock" | "audit-chain";
  readonly label: string;
  readonly ok: boolean;
  readonly detail: string;
  readonly figures?: BooksCheckFigures;
}

export interface BooksCheckReport {
  readonly ok: boolean;
  readonly checkedAt: string;
  readonly checks: readonly BooksCheckLine[];
}

/** The slice of the repository this check needs (a structural type, so this file never imports it). */
export interface BooksCheckSource {
  readonly db: Database.Database;
  getTrialBalance(filter?: { businessId?: string }): ReadonlyArray<{ account: string; debitPaise: number; creditPaise: number }>;
  getReceivables(filter?: { businessId?: string }): ReadonlyArray<{ customerId: string; outstandingPaise: number }>;
  getPayables(filter?: { businessId?: string }): ReadonlyArray<{ supplierId: string; outstandingPaise: number }>;
  getInventoryValuation(): ReadonlyArray<{ itemId: string; valuePaise: number }>;
  verifyAuditChain(): { ok: boolean; checked: number; message?: string };
}

export interface BooksCheckScope {
  readonly companyId: string;
  readonly businessIds: readonly string[];
}

const rupees = (paise: number): string => {
  const sign = paise < 0 ? "-" : "";
  const whole = Math.floor(Math.abs(paise) / 100);
  const fraction = String(Math.abs(paise) % 100).padStart(2, "0");
  return `${sign}Rs ${whole.toLocaleString("en-IN")}.${fraction}`;
};

const failure = (error: unknown): string => (error instanceof Error ? error.message : String(error));

function tie(
  key: BooksCheckLine["key"],
  label: string,
  left: { label: string; paise: number },
  right: { label: string; paise: number },
  what: string,
): BooksCheckLine {
  const differencePaise = left.paise - right.paise;
  const ok = differencePaise === 0;
  return {
    key,
    label,
    ok,
    detail: ok
      ? `${what} agree at ${rupees(left.paise)}.`
      : `${what} do not agree: ${left.label} ${rupees(left.paise)}, ${right.label} ${rupees(right.paise)} (difference ${rupees(differencePaise)}).`,
    figures: { leftLabel: left.label, leftPaise: left.paise, rightLabel: right.label, rightPaise: right.paise, differencePaise },
  };
}

function guarded(key: BooksCheckLine["key"], label: string, run: () => BooksCheckLine): BooksCheckLine {
  try {
    return run();
  } catch (error) {
    return { key, label, ok: false, detail: `This check could not be completed: ${failure(error)}` };
  }
}

export function runBooksCheck(source: BooksCheckSource, scope: BooksCheckScope, now: Date = new Date()): BooksCheckReport {
  // The ledger is read business by business and added up, so a company's check never mixes in another's books.
  const balanceOf = (account: string, side: "debit" | "credit"): number => {
    let total = 0;
    for (const businessId of scope.businessIds) {
      for (const row of source.getTrialBalance({ businessId })) {
        if (row.account === account) total += side === "debit" ? row.debitPaise - row.creditPaise : row.creditPaise - row.debitPaise;
      }
    }
    return total;
  };
  const checks: BooksCheckLine[] = [];

  checks.push(guarded("database", "The database file is healthy", () => {
    const integrity = source.db.pragma("integrity_check") as Array<Record<string, unknown>>;
    const messages = integrity.map((row) => String(Object.values(row)[0]));
    const foreign = source.db.pragma("foreign_key_check") as unknown[];
    const healthy = messages.length === 1 && messages[0] === "ok" && foreign.length === 0;
    return {
      key: "database",
      label: "The database file is healthy",
      ok: healthy,
      detail: healthy
        ? "SQLite found no damage and every record points to something that exists."
        : [
            messages[0] === "ok" && messages.length === 1 ? "" : `SQLite reported: ${messages.slice(0, 3).join("; ")}.`,
            foreign.length === 0 ? "" : `${foreign.length} record(s) point to something that no longer exists.`,
          ].filter((part) => part !== "").join(" "),
    };
  }));

  checks.push(guarded("trial-balance", "Debits equal credits", () => {
    let debit = 0;
    let credit = 0;
    for (const businessId of scope.businessIds) {
      for (const row of source.getTrialBalance({ businessId })) {
        debit += row.debitPaise;
        credit += row.creditPaise;
      }
    }
    return tie("trial-balance", "Debits equal credits", { label: "total debits", paise: debit }, { label: "total credits", paise: credit }, "Total debits and total credits");
  }));

  checks.push(guarded("receivables", "Customer balances match the Receivables account", () => {
    let customers = 0;
    for (const businessId of scope.businessIds) {
      for (const row of source.getReceivables({ businessId })) customers += row.outstandingPaise;
    }
    return tie("receivables", "Customer balances match the Receivables account", { label: "customers owe", paise: customers }, { label: "Receivables account", paise: balanceOf("RECEIVABLES", "debit") }, "What customers owe and the Receivables account");
  }));

  checks.push(guarded("payables", "Supplier balances match the Payables account", () => {
    let suppliers = 0;
    for (const businessId of scope.businessIds) {
      for (const row of source.getPayables({ businessId })) suppliers += row.outstandingPaise;
    }
    return tie("payables", "Supplier balances match the Payables account", { label: "owed to suppliers", paise: suppliers }, { label: "Payables account", paise: balanceOf("PAYABLES", "credit") }, "What is owed to suppliers and the Payables account");
  }));

  checks.push(guarded("stock", "Stock value matches the Inventory account", () => {
    // Stock sits with the item, not the business, so it is valued across the company and compared with the company's whole Inventory account.
    const companyItems = new Set(
      (source.db.prepare("SELECT id FROM items WHERE company_id = ?").all(scope.companyId) as Array<{ id: string }>).map((row) => row.id),
    );
    const stock = source.getInventoryValuation().filter((row) => companyItems.has(row.itemId)).reduce((total, row) => total + row.valuePaise, 0);
    return tie("stock", "Stock value matches the Inventory account", { label: "stock on hand", paise: stock }, { label: "Inventory account", paise: balanceOf("INVENTORY", "debit") }, "The value of stock on hand and the Inventory account");
  }));

  checks.push(guarded("audit-chain", "The audit trail is untouched", () => {
    const report = source.verifyAuditChain();
    return {
      key: "audit-chain",
      label: "The audit trail is untouched",
      ok: report.ok,
      detail: report.ok
        ? `All ${report.checked} audit entries are intact and in order.`
        : `The audit trail has been changed or has gaps${report.message === undefined ? "" : `: ${report.message}`}`,
    };
  }));

  return { ok: checks.every((line) => line.ok), checkedAt: now.toISOString(), checks };
}

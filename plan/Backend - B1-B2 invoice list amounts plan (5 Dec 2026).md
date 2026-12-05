# B1–B2 Invoice list amounts — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `GET /invoices` rows carry their money figures and list status, and a new `GET /invoices/summary` gives the four Invoice-list tiles, so the frontend pilot S14.1 never computes money (S34-5).

**Architecture:** Pure read additions in the repository using the EXISTING private helpers (`invoiceTotal`, `invoiceCreditedPaise`, `invoiceSettledPaise`; `invoiceOutstandingPaise` logic) and the stored "today" (`getTodaySetting`). No migration, no posting, no audit event (read-only). Routes in `server.ts`.

**Tech Stack:** TypeScript, Fastify 5, better-sqlite3, zod 4, vitest.

**Spec:** `C:\Users\Admin\Desktop\Book-Buddha-Prototype\plan\Frontend - Pilot S14.1 Invoice list design (5 Dec 2026).md` §6a (B1, B2); rulings S34-5 (backend folder `context/decisions.md`).

## Global Constraints
- Branch `autonomous/book-buddha-finish`, folder `C:\Users\Admin\Desktop\Book Buddha\book-buddha`. Writes only `src/**`.
- Money in whole paise integers; never floats. Figures come from the books helpers, never re-derived differently.
- ONE writer in `repository.ts`/`server.ts` at a time. No migration. No installs. No git writes (orchestrator commits).
- CBM first; never open `.env`, secrets or `*.db`. Gates: `npx tsc --noEmit -p .` = 0 · full `npx vitest run --root .` = previous 1,830 passed + new, 0 failed.

## Review Focus
1. A paid-at-once (CASH) invoice → status PAID, paid = total − credited, balance 0 (it has no receipt row).
2. A cancelled invoice that had a credit note or payment history → balance 0, status CANCELLED, never negative.
3. A partly paid invoice whose payment was later CANCELLED → back to ISSUED with full balance (cancelled receipts excluded).
4. Settlement discount on a receipt settles the invoice (counts as settled, as `invoiceSettledPaise` already does) but is NOT money received in the Paid-30-days tile.
5. Quotations (status QUOTATION) are excluded from the summary tiles; due date missing → never overdue.

---

### Task 1: B1 — money and list status on every invoice row

**Files:**
- Modify: `src/database/repository.ts` (`InvoiceSummary` interface ~line 965; `listInvoices` ~line 2526)
- Test: `src/database/invoice-list-amounts.test.ts` (new)

**Interfaces:**
- Produces (added to `InvoiceSummary`, all paise integers):
  `totalPaise: number` · `creditedPaise: number` · `paidPaise: number` · `balanceDuePaise: number` ·
  `listStatus: "DRAFT" | "ISSUED" | "PARTLY_PAID" | "PAID" | "CANCELLED" | "QUOTATION"` ·
  `daysOverdue: number | null` · `invoiceTotalDate: string` not needed (omit).
- Rules: total = `invoiceTotal(invoice)`; credited = `invoiceCreditedPaise(invoice)`;
  RECEIVABLES invoice: paid = `invoiceSettledPaise(id)`, balance = max(0, total − credited − paid);
  CASH invoice (paid at once, finalized): paid = total − credited, balance = 0;
  DRAFT / QUOTATION: credited 0, paid 0, balance = total; CANCELLED: balance 0 (paid/credited as stored).
  listStatus: DRAFT, QUOTATION, CANCELLED pass through; finalized → PAID when balance = 0, PARTLY_PAID when 0 < balance < total − credited, else ISSUED.
  daysOverdue: whole days from `dueDate` to `getTodaySetting().today` when listStatus ∈ {ISSUED, PARTLY_PAID} and today > dueDate; else null.

- [ ] **Step 1: Write failing tests** (one company, one RECEIVABLES customer invoice of 1,000.00 = 100000 paise, today set to 2025-10-31):
  - `draft row: total 100000, paid 0, balance 100000, listStatus DRAFT, daysOverdue null`
  - `issued, unpaid, due 2025-10-20: balance 100000, ISSUED, daysOverdue 11`
  - `part paid 40000: paid 40000, balance 60000, PARTLY_PAID`
  - `fully paid: balance 0, PAID`; `payment then cancelled payment: back to ISSUED, balance 100000`
  - `credit note 20000 on unpaid invoice: credited 20000, balance 80000, ISSUED`
  - `CASH invoice: paid 100000, balance 0, PAID`
  - `cancelled invoice: CANCELLED, balance 0`; `no due date: daysOverdue null`
  - `settlement discount 5000 with receipt 95000: balance 0, PAID`
- [ ] **Step 2:** Run `npx vitest run --root . src/database/invoice-list-amounts.test.ts` → FAIL (fields undefined).
- [ ] **Step 3:** Implement in `listInvoices` per the rules above, reusing the private helpers (load the `Invoice` per row via the existing loader the helpers expect).
- [ ] **Step 4:** Re-run → PASS. Run `npx tsc --noEmit -p .` → 0 errors.

### Task 2: B1 route + B2 summary

**Files:**
- Modify: `src/database/repository.ts` (new public `invoiceListSummary`), `src/api/server.ts` (route near `GET /invoices` ~line 1588)
- Test: `src/api/invoice-list-summary.test.ts` (new; `buildApi`/`app.inject` pattern as in `src/api/server.test.ts`)

**Interfaces:**
- Consumes: Task 1 fields.
- Produces: `repository.invoiceListSummary(filter: { businessId?: string; customerId?: string; fairId?: string; fromDate?: string; toDate?: string }): InvoiceListSummary` where
  `InvoiceListSummary = { today: string; overdue: { amountPaise: number; count: number; oldestDaysLate: number | null }; notDueYet: { amountPaise: number; count: number }; drafts: { amountPaise: number; count: number }; paidLast30Days: { amountPaise: number; count: number } }`.
  Route `GET /invoices/summary` (query = the filter; zod `.strict()`; dates ISO `YYYY-MM-DD`) → that object. Register it BEFORE `/invoices/:invoiceId` so "summary" is not read as an id.
- Rules: overdue/notDueYet/drafts use rows from Task 1 filtered by business, customer, fair and invoice date in [fromDate, toDate]; overdue = ISSUED/PARTLY_PAID with daysOverdue > 0 (amount = sum balanceDue); notDueYet = ISSUED/PARTLY_PAID not overdue (sum balanceDue); drafts = DRAFT (sum total). QUOTATION never counted.
  paidLast30Days = money received in the 30 days ending today (today−29 … today): live receipts (`payments` with `invoice_id`, `cancelled_at IS NULL`, `before_opening = 0`, `paid_at` in window, amount_paise only — settlement discount NOT counted) + finalized CASH invoices with invoice date in window (amount = total), filtered by business/customer/fair but NOT by fromDate/toDate; count = number of receipts + cash invoices.

- [ ] **Step 1: Failing tests:** `GET /invoices` rows include `totalPaise`, `balanceDuePaise`, `listStatus`; `GET /invoices/summary` on a fixture (today 2025-10-31): 1 overdue 60000 (oldest 11 days), 1 not-due 100000, 1 draft 25000, receipts 40000 on 2025-10-15 + cash sale 15000 on 2025-10-05 + receipt 10000 on 2025-09-20 (outside) → paidLast30Days 55000, count 2; `customerId` filter narrows every tile; unknown query key → 400; `/invoices/summary` not treated as an invoice id.
- [ ] **Step 2:** Run the new test → FAIL. **Step 3:** Implement. **Step 4:** Run it → PASS.
- [ ] **Step 5: Full gate:** `npx tsc --noEmit -p .` (0) and `npx vitest run --root .` (previous passes + new, 0 failed). Report counts.
- [ ] **Step 6:** Orchestrator reviews diff and commits by explicit paths (announced; push only on Dhruv's yes).

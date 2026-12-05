# A2/A3 Slice 1: Refund cancel, credit-use undo, statements (option a). Build plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Any refund can be cancelled and any credit-note use can be undone, both by reversal. Customer and supplier statements show one running balance (option a), with the note and the refund as separate rows.

**Architecture:**
- Migration v42 adds cancel/undo columns to five existing tables (additive only).
- Each cancel or undo copies an existing pattern: `cancelPayment` for refunds (dated today) and `unapplyOpeningCustomerCredit` for credit-use undo (user date plus confirm).
- Every balance reader counts live rows only.
- The cash-basis walk keeps a cancelled refund at its own date and takes it back on the cancel date.
- The statements copy the opening-credit row pattern that is already in the code.

**Tech Stack:** TypeScript, better-sqlite3, Fastify + zod, vitest. All work is inside `book-buddha/`.

**Spec:** `plan/A2-A3 - Refunds and notes design (1 Dec 2026).md`. This plan covers §6.2 (cancel only), §6.3 (customer undo only), §6.4 and §9 slice 1. Dhruv approved it on 1 Dec (S26-6).

**Out of this slice:**
- Notes on CASH invoices and bills (slice 2). Until then, a cash sale's note still credits Cash/Bank and is not on the statement.
- Counter action (slice 2).
- Party-level notes and account lines, DN prefix, GST note number, supplier credit use, FIX-3b removal (slice 3).
- Bank-line refunds (slice 4).

## Global Constraints

- **Gates**, run from `book-buddha/`, never piped, read the count:
  - `.\node_modules\.bin\tsc.cmd --noEmit -p .` → 0 errors
  - `.\node_modules\.bin\vitest.cmd run --root .` → all green (baseline **1,632 / 130 files**, plus this slice's new tests)
  - `.\node_modules\.bin\vite.cmd build` → OK
- Money is integer paise everywhere. No floats, no rounding outside the existing walk helpers.
- **Correction by reversal, never deletion.** A cancelled or undone row stays, with its date, reason and reversal entry id. Its original entry stays too.
- Bad input or an unknown id → `RepositoryValidationError` in plain words, which the API answers as **400**, never 500 (S25-1 D1).
- Refund cancel is dated `this.today()` (as `cancelPayment`, `repository.ts:3859`) and passes `assertPeriodOpen`.
- Credit-use undo takes `reversedOn` and passes `assertPostable(..., confirmBackdatedMonth, "undo", "record")`, as `unapplyOpeningCustomerCredit` does (`repository.ts:9094`).
- **A cancelled refund and an undone use have no statement row** (S13-1).
- A month already reported never moves, on either the accrual or the cash basis (S1-6).
- Every new action writes an audit event, in the same style as its sibling create action.
- **Hard rules restated for every worker:**
  - CBM tools first (`search_graph`, `get_code_snippet`, `get_file_outline`); Grep/Read with offset only for literals.
  - Never open or print `.env`, secrets or protected files.
  - Create no file in `context/`.
  - Do not commit, install or delete anything. To delete a test, ask the orchestrator.
  - Do not register migrations; the orchestrator does.
  - Only one worker edits `repository.ts` at a time.
  - Keep each file's line endings (some are CRLF).
- No real database exists (S11-16), so there is no data conversion. Fixtures build their own books.

## Review Focus

1. **Cancel one of two refunds, then refund again.** Cash-basis recognitions must still sum exactly to the note, and the earlier months must not move. Test: Task 5 `re-refund after a partial cancel`.
2. **Refund and cancel on the same day.** That month nets to nil, with no stray rounding row. Test: Task 5 `same-day refund and cancel`.
3. **Cancelling a refund that is matched to a bank line.** It is refused, telling the user to undo the line first. Test: Task 2 `refuses while on a bank line`.
4. **Undoing a cross-fair credit use.** Each fair's Customer Credits, Receivables and Inter-fair clearing return to their pre-use balances. Test: Task 4 `cross-fair undo restores each fair`.
5. **Cancelling twice, undoing twice, an unknown id, or an undo date before the use.** Each gives a plain 400, never 500. Tests: Task 2/3/4 `refuses a second cancel`, Task 4 `refuses an undo dated before the use`, Task 7 `unknown ids answer 400`.

---

### Task 1: Migration v42, the cancel and undo columns

**Files:**
- Create: `src/database/refund-cancel-schema.ts`
- Modify (**orchestrator only**): `src/database/migrations.ts:424`, adding `{ version: 42, name: "refund_cancel", up: applyRefundCancelSchema }` plus an import
- Test: `src/database/migration-v42-refund-cancel.test.ts`

**Interfaces:**
- Produces: `applyRefundCancelSchema(db: Database.Database): void`, which is idempotent.
  - On `credit_note_refunds`, `supplier_refunds`, `opening_customer_credit_refunds` and `opening_supplier_credit_receipts` it adds `cancelled_on TEXT`, `cancellation_reason TEXT` and `reversal_entry_id TEXT REFERENCES journal_entries(id)`.
  - On `credit_note_applications` it adds `reversed_on TEXT` and `reversal_entry_id TEXT REFERENCES journal_entries(id)`.
  - Every new column is nullable. `ALTER TABLE ... ADD COLUMN` only, guarded by `PRAGMA table_info`. **No table rebuild**: the opening tables carry money-account insert triggers (`opening-credits-schema.ts:57, 88`).

- [ ] **Step 1: Write the failing test.** `migration-v42-refund-cancel.test.ts`:
  - `adds the columns to all five tables` checks the `PRAGMA table_info` names.
  - `is idempotent` runs it twice without throwing.
  - `keeps existing rows` inserts a refund row before and reads it back after, with the new columns null.
  - `schema version is 42 on a fresh repository`.
- [ ] **Step 2: Run** `.\node_modules\.bin\vitest.cmd run --root . src/database/migration-v42-refund-cancel.test.ts`. Expect FAIL (module not found).
- [ ] **Step 3: Implement** `applyRefundCancelSchema`. Copy the header comment style of `opening-credit-applications-schema.ts`.
- [ ] **Step 4: Orchestrator registers v42** in `migrations.ts`. Rerun the test → PASS. Then `tsc` → 0.
- [ ] **Step 5: Orchestrator review.** Diff read, test run seen. No commit by the worker.

### Task 2: Cancel a credit-note refund and a supplier refund

**Files:**
- Modify: `src/database/repository.ts`
  - new methods beside `recordCreditNoteRefund` (`:3042`) and `recordSupplierRefund` (`:6857`)
  - readers `:3008`, `:6841`
  - message `:3280`
- Modify: `src/database/reports-customers.ts:244`, `src/database/reports-sales.ts:350`
- Create: `src/database/refund-cancel-types.ts`
- Test: `src/database/a2-refund-cancel.test.ts`

**Interfaces:**
- Consumes: Task 1 columns.
- Produces (in `refund-cancel-types.ts`):
  ```ts
  export interface RefundRecord {
    readonly id: string; readonly amountPaise: number; readonly date: string;
    readonly moneyAccount: string; readonly paymentMode: string | null; readonly paymentReference: string | null;
    readonly cancelledOn: string | null; readonly cancellationReason: string | null;
  }
  ```
- Produces (on `AccountingRepository`):
  - `cancelCreditNoteRefund(refundId: string, reason?: string): JournalEntry`
  - `cancelSupplierRefund(refundId: string, reason?: string): JournalEntry`
  - `listCreditNoteRefunds(creditNoteId: string): readonly RefundRecord[]`
  - `listSupplierRefunds(purchaseReturnId: string): readonly RefundRecord[]`
- Reversal ids: `je-refund-<id>-reversal` and `je-supplier-refund-<id>-reversal`.
  - The `-reversal` suffix is deliberate. `reversedEntryIdOf` (`banking/statement-lines.ts:240`) then pairs the two entries, so the ledger door's bank-line guard (`ledger.ts:81`) and reconciliation treat them as a pair.
  - The refund lines touch only settlement accounts, so the cash walk's `lineRows` never sees them (`repository.ts:4365`).

- [ ] **Step 1: Write the failing tests.** Fixtures: the `world()` pattern of `fix3a-refund-account.test.ts`, with the clock `todayAt("2026-01-05")`. Case: Ramesh INV 1,000 (1 Dec 2025), receipt 1,000 (5 Dec), CN 300 (10 Dec), refund 300 BANK (12 Dec, confirmed back-dated).
  - `cancels a credit-note refund by reversal`:
    - The return value has id `je-refund-R1-reversal` and date `2026-01-05`.
    - Ledger: Bank +300 back, Customer Credits −300 (credit) again.
    - `getCreditNoteBalance(cn).outstandingPaise === 30_000` and `dischargedPaise === 0`.
    - The row has `cancelledOn "2026-01-05"`, the reason, and `reversal_entry_id` set.
    - An audit event `credit_note.refund_cancelled` exists.
  - `refuses a second cancel`: throws `/already cancelled/`.
  - `refuses while on a bank line`: link the refund entry to a statement line as EXISTING, as `src/banking/cancel-guard.test.ts` does for payments, then expect a throw on `/bank statement line/`.
  - `then the credit note itself can be cancelled`: `cancelCreditNote(cn)` no longer throws.
  - `a refund can be recorded again after the cancel`: a 300 refund succeeds, and the balance is back to 0.
  - `customer report readers ignore the cancelled refund`. On `unappliedCredit` (via `buildCustomerStatement(...).unappliedCreditPaise`) and the sales credit-note list at `reports-sales.ts:350`, the figure is 30,000 after the cancel.
  - Supplier mirror: bill 2,000 PAYABLES (1 Dec), paid 2,000 (2 Dec), return 500 (10 Dec), refund 500 BANK (12 Dec).
    - `cancels a supplier refund by reversal`: Bank −500, Supplier Credits +500 again, and `getPurchaseReturnBalance(...).outstandingPaise === 50_000`. Audit `purchase_return.refund_cancelled`.
    - `refuses a second cancel`.
    - `the return can then be cancelled`.
  - `lists refunds with their cancel state` (both list methods).
- [ ] **Step 2: Run** the file. Expect FAIL (method not a function).
- [ ] **Step 3: Implement** the four methods, copying `cancelPayment` (`repository.ts:3859-3896`), in this order:
  1. Load the row; unknown id → `No refund <id>.`
  2. Already cancelled → `Refund <id> was already cancelled on <date>.`
  3. `assertMasterActive` on the party.
  4. `assertNotOnBankLine(this.db, '<original id>', 'This refund')`.
  5. `cancelledOn = this.today()`. If it is earlier than the refund date, refuse: `This refund is dated <d>; it can be cancelled from that date.`
  6. `assertPeriodOpen`.
  7. `reversalOfPostedEntry(original, '<original>-reversal', sourceId, 'Cancellation of refund of credit note <n>')`.
  8. `insertJournalEntry` with the original's business and fair.
  9. `UPDATE ... SET cancelled_on, cancellation_reason, reversal_entry_id`. This must come after the insert, because of the foreign key.
  10. Audit.

  Then the readers:
  - Make `creditNoteDischargedPaise` (`:3008`), `getPurchaseReturnBalance` (`:6841`), `reports-customers.ts:244` and `reports-sales.ts:350` sum only `cancelled_on IS NULL`.
  - Replace the `:3280` wording "there is no path to reverse a refund yet" with "cancel the refund or undo the use first".
  - Leave the cash-walk reads (`:4462`, `:4479`) alone; Task 5 owns them.
- [ ] **Step 4: Run** the file → PASS. Then `tsc` → 0.
- [ ] **Step 5: Orchestrator review.** Rerun the file and read the diff. No commit by the worker.

### Task 3: Cancel an opening-credit refund and an opening supplier-credit receipt

**Files:**
- Modify: `src/database/repository.ts`
  - new methods beside `refundOpeningCustomerCredit` (`:8905`) and `receiveOpeningSupplierCredit` (`:9489`)
  - readers `:8860`, `:8887`, `:8974`, `:9248`, `:9275`, `:9295`, `:7661`
- Modify: `src/database/reports-customers.ts:192, 383`
- Test: `src/database/a2-opening-refund-cancel.test.ts`

**Interfaces:**
- Consumes: Task 1; `RefundRecord` (Task 2).
- Produces:
  - `cancelOpeningCustomerCreditRefund(refundId: string, reason?: string): JournalEntry`, reversal id `je-opening-credit-refund-<id>-reversal`, audit `OPENING_CUSTOMER_CREDIT_REFUND_CANCELLED` via `appendAuditEvent` with before/after values.
  - `cancelOpeningSupplierCreditReceipt(receiptId: string, reason?: string): JournalEntry`, reversal id `je-opening-credit-receipt-<id>-reversal`, audit `OPENING_SUPPLIER_CREDIT_RECEIPT_CANCELLED`.
  - `listOpeningCustomerCreditRefunds(creditId: string): readonly RefundRecord[]`
  - `listOpeningSupplierCreditReceipts(creditId: string): readonly RefundRecord[]`
- Entries carry no fair, as the originals carry none (`:8954`, `:9538`).

- [ ] **Step 1: Write the failing tests.** Fixtures as in `fix3c-opening-credits.test.ts`. Customer opening credit 500 at 31 Mar 2025, refund 200 CASH on 10 Apr; clock 2025-05-02.
  - `cancels an opening-credit refund`:
    - Cash +200 back and Customer Credits −200 again.
    - `listOpeningCustomerCredits(...).outstandingPaise === 50_000`.
    - The statement's closing balance is −50,000 and has no OPENING_CREDIT_REFUND row.
    - Audit row written.
  - `refuses a second cancel`.
  - `the opening credit can then be reversed`: `reverseOpeningCustomerCredit` no longer throws at `:8860`.
  - Supplier mirror on `opening_supplier_credit_receipts`: `cancels a receipt`, `refuses a second cancel`, supplier statement without the receipt row, closing balance −amount.
  - `lists with cancel state`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** the four methods with the Task 2 shape. Then filter every listed reader to `cancelled_on IS NULL`, including the guard at `:8860` and its supplier twin at `:9248`.
- [ ] **Step 4: Run** → PASS. Then `tsc` → 0. Also run `fix3c-opening-credits.test.ts` and `s22-opening-credit-apply.test.ts` → still green.
- [ ] **Step 5: Orchestrator review.**

### Task 4: Undo a credit-note use (`applyCreditNote`)

**Files:**
- Modify: `src/database/repository.ts`
  - new method after `applyCreditNote` (`:3122-3258`)
  - readers `:3011`, `:5698`
- Modify: `src/database/open-items.ts:105`, `src/database/reports-customers.ts:122, 245`, `src/database/reports-sales.ts:351`
- Test: `src/database/a2-credit-unapply.test.ts`

**Interfaces:**
- Consumes: Task 1 columns on `credit_note_applications`.
- Produces:
  - `unapplyCreditNote(input: { id: string; reversedOn: string; confirmBackdatedMonth?: boolean | undefined }): JournalEntry`
  - `listCreditNoteApplications(creditNoteId: string): readonly CreditApplicationRecord[]`
  - `CreditApplicationRecord` goes in `refund-cancel-types.ts`: `{ id; invoiceId; amountPaise; appliedOn; reversedOn: string | null }`.
- Entries to reverse: probe for `je-credit-apply-<id>` (one fair) or the pair `-source` / `-target` (cross-fair). The application table stores no entry id.
- Reversal ids: `je-credit-unapply-<id>` or `je-credit-unapply-<id>-source` / `-target`, each with its original's fair.
  - These ids deliberately do **not** end in `-reversal`, as with the opening unapply at `:9122`. The INTER_FAIR_CLEARING lines reach the cash walk's `lineRows`.
- `reversal_entry_id` = the single id, or the `-target` id.
- Audit `credit_note.application_undone`.

- [ ] **Step 1: Write the failing tests.** Ramesh: INV-001 1,000 paid; CN-001 300 (10 Dec); INV-002 1,000 (15 Dec, unpaid); CN-001 300 applied to INV-002 on 20 Dec. Clock 2026-01-05.
  - `undoes a use by reversal`:
    - Undo on 2026-01-05. Receivables for INV-002 back to 100,000 outstanding.
    - `getCreditNoteBalance(CN-001).outstandingPaise === 30_000`.
    - The row has `reversed_on` and `reversal_entry_id` set.
    - Audit row written.
  - `refuses a second undo`, `refuses an undo dated before the use`, `refuses an unknown id`.
  - `back-dated undo needs the confirm`: an undo dated 2025-12-28 without `confirmBackdatedMonth` throws; with it, the undo succeeds.
  - `cross-fair undo restores each fair`: CN on a fair-A invoice, used on a fair-B invoice. After the undo, Customer Credits, Receivables and INTER_FAIR_CLEARING under each fair filter equal their values before the use.
  - `the credit note can then be cancelled`: `cancelCreditNote(CN-001)` no longer throws.
  - `INV-002 can be paid in full after the undo`: `recordPayment(INV-002, 100_000, ...)` succeeds, which checks `:5698`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** `unapplyCreditNote`, copying `unapplyOpeningCustomerCredit` (`:9094-9146`) check for check. Then:
  - Filter `:3011`, `:5698`, `open-items.ts:105`, `reports-customers.ts:122, 245` and `reports-sales.ts:351` to `reversed_on IS NULL`.
  - Leave the cash-walk read at `:4487` for Task 5.
- [ ] **Step 4: Run** → PASS. Then `tsc` → 0.
- [ ] **Step 5: Orchestrator review.**

### Task 5: Cash-basis walk, take back a cancelled refund or an undone use on its own date

**Files:**
- Modify: `src/database/repository.ts`, the walk at `:4460-4491` (reads) and `:4607-4863` (events)
- Test: `src/database/a2-cash-basis-cancel.test.ts`

**Interfaces:**
- Consumes: Tasks 2 and 4 columns.
- Produces: no new public API. `getProfitAndLoss({ basis: "CASH", from, to })` figures change only on or after a cancel date.

**The algorithm.** The tests alone do not fix it, so it is spelled out here.
1. **Reads.**
   - `credit_note_refunds` and `supplier_refunds` also read `id` and `cancelled_on`.
   - `credit_note_applications` also reads `id` and `reversed_on`.
   - Each discharge entry becomes `{ dischargeId, amountPaise, date, cancelledOn? }`. Refunds use `refund:<id>` and applications use `apply:<id>`.
2. **Target side of an application.** Pass `addPayment("INVOICE|<invoice>", amount, applied_on, { id: "credit-apply:<id>", cancelledOn: reversed_on ?? undefined })`, the existing UNPAY path, as opening-credit uses already do at `:4499`.
3. **Events.**
   - `DISCHARGE` gains `dischargeId`.
   - Add `{ kind: "UNDISCHARGE"; date; noteId; dischargeId }`, pushed when `cancelledOn` is set. Its date is `max(cancelledOn, discharge date)`.
   - Rank: NOTE 0, PAYMENT 1, DISCHARGE 2, CANCEL 3, UNPAY 4, **UNDISCHARGE 4**, DOCCANCEL 5.
4. **On `DISCHARGE`**, after today's work, record `dischargeLedger.set(dischargeId, { noteId, appliedPaise: lastDischargeAppliedPaise or 0 when no shares, shares: dischargeLines, roundingPaise: gap, collectionPaise: event.amountPaise })`. Record it **whether or not the date is in period**.
5. **On `UNDISCHARGE`.** Look up the ledger entry (none → continue).
   - Each share: `current -= share`, `recognised -= share`, and when `inPeriod(event.date)` push a recognition of `-share`.
   - Rounding: when it is not 0 and in period, push ROUNDING `-roundingPaise`.
   - Invoice in period: `invoiceCollections.push({ date, amountPaise: +collectionPaise })`.
   - `noteLedger.get(noteId).dischargedPaise -= appliedPaise`, then delete the entry.
   - **Do not call `openSegment()`.** DISCHARGE does not reopen the segment either, for the reason at `:4797-4801`.

- [ ] **Step 1: Write the failing tests.** Accrual company switched to the CASH basis in the report filter. Ramesh figures; clock 2026-03-01.
  - `cancelled refund: its month stands, the cancel month takes it back`:
    - Before the cancel: Dec Sales 70,000.
    - After cancelling the refund on 5 Jan: Dec Sales still 70,000 and Jan Sales +30,000.
  - `same-day refund and cancel`: refund and cancel both on 12 Dec gives Dec Sales 100,000 and no ROUNDING row.
  - `re-refund after a partial cancel`:
    - Refunds 100 and 200 in Dec; cancel the 100 in Jan; refund 100 again in Feb.
    - Dec Sales 70,000 (100,000 less the two refunds), Jan +10,000, Feb −10,000.
    - Sales over Dec–Feb = 70,000.
  - `undone use`: CN 300 applied to INV-002 on 20 Dec and undone 5 Jan, then INV-002 paid 1,000 on 10 Feb.
    - Dec Sales 100,000: INV-001's 100,000, plus 30,000 on INV-002 from the use, less the CN's 30,000 discharged the same day.
    - Jan Sales 0: the undo takes back +30,000 on the CN and −30,000 on INV-002.
    - Feb Sales +100,000 (INV-002 paid).
    - Over Dec–Feb, Sales = 200,000, because the CN stays held.
  - `supplier refund cancel` mirrors the first case on a non-stock bill line (expense account).
  - `October cash-basis figures do not move`: run `src/e2e/october.e2e.test.ts` unchanged → green.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** the algorithm above.
- [ ] **Step 4: Run** the file → PASS. Then run every test whose name contains `cash`, plus `october.e2e.test.ts` → green. Then `tsc` → 0.
- [ ] **Step 5: Orchestrator review.** Hand-check the Dec/Jan figures against the test comment.

### Task 6: Statements switch to option (a)

**Files:**
- Modify: `src/database/reports-customers.ts:36-42` (row types), `:99-104` (doc comment), `:110-216` (rows), `:80-89` (doc comments)
- Modify: `src/database/purchasing-types.ts:206-215`, `src/database/repository.ts:7626-7639` (`getSupplierStatement` return rows)
- Test: `src/database/a2-statement-option-a.test.ts`

**Interfaces:**
- Customer row types gain `"CREDIT_NOTE_REFUND"` (+) and `"CREDIT_USED"` (+).
- Supplier row types gain `"RETURN_CANCELLED"` (+) and `"SUPPLIER_REFUND"` (+).
- **CREDIT_NOTE row** (`:128-139`): the amount comes from the posted entry, as the credit to the RECEIVABLES part plus the credit to CUSTOMER_CREDITS. In SQL: `jl.account IN (i.payment_account, 'CUSTOMER_CREDITS')`.
  - **Never use the note total.** Until slice 2, a note on a CASH invoice still credits Cash/Bank, and such invoices are not on the statement.
  - Today a note on a fully paid invoice has **no row at all**. With this change it gets one.
- **CREDIT_NOTE_REFUND**: +amount for each live `credit_note_refunds` row of a note on this invoice. Dated `refunded_on`, `documentId` = the note's invoice, reference = the note number, order 1.
- **CREDIT_USED**: +amount for each live application whose source note is on this invoice. Dated `applied_on`, reference = the target invoice number. Its partner CREDIT_APPLIED (−) stays under the target, live only (Task 4).
- **Supplier RETURN**: −(PAYABLES debit + SUPPLIER_CREDITS debit) off `je-purchase-return-<id>`.
  - Include returns with status CANCELLED.
  - Add a RETURN_CANCELLED row (+) dated at `je-purchase-return-<id>-reversal`.
- **SUPPLIER_REFUND**: +amount for each live `supplier_refunds` row, under the bill.
- `closingBalancePaise` = the sum of rows = Receivables − Customer Credits for the party (supplier: Payables − Supplier Credits), and may be negative. `unappliedCreditPaise` stays (live only).

- [ ] **Step 1: Write the failing tests.** These are the hand-check figures of design §9, slice 1.
  - `Ramesh, note then refund`: rows INVOICE +100,000 → 100,000; PAYMENT −100,000 → 0; CREDIT_NOTE −30,000 → **−30,000**; CREDIT_NOTE_REFUND +30,000 → 0. Closing 0.
  - `refund cancelled`: the refund row is gone (S13-1). Closing −30,000, which equals Receivables − Customer Credits for Ramesh (0 − 30,000).
  - `credit used instead`, with INV-002 100,000 on 15 Dec and use 300 on 20 Dec:
    - Rows add INVOICE +100,000, then CREDIT_USED +30,000 (under INV-001) and CREDIT_APPLIED −30,000 (under INV-002).
    - Closing **70,000**. Receivables 70,000; Customer Credits 0.
  - `use undone`: the CREDIT_USED and CREDIT_APPLIED rows are both gone, and closing is still **70,000**. Receivables are now 100,000 (INV-002 owed in full) and Customer Credits 30,000 (the note's credit is held again).
  - `cancelled note`: CREDIT_NOTE −, then its reversal +, netting to nil (unchanged behaviour).
  - Supplier, `bill paid, return, refund`: BILL +200,000 → 200,000; PAYMENT −200,000 → 0; RETURN −50,000 → **−50,000**; SUPPLIER_REFUND +50,000 → 0.
  - `supplier refund cancelled`: closing −50,000.
  - `return on an unpaid bill`: bill 2,000 then return 500 gives RETURN −50,000 and closing 150,000 (unchanged from today).
  - `cancelled return`: a RETURN row and a RETURN_CANCELLED row, netting to nil.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** the row changes and update the doc comments. The old comment says "A refund is not a row"; it becomes: "Option (a), S26-1: one running balance, note and refund as separate rows."
- [ ] **Step 4: Run** the file → PASS. Then `tsc` → 0.
- [ ] **Step 5: Orchestrator review.**

### Task 7: API routes

**Files:**
- Modify: `src/api/server.ts`
  - create routes `:1132`, `:1173`, `:1425`, `:1438`, `:1755` return `id`
  - new routes beside each one
- Test: `src/api/a2-refund-cancel-routes.test.ts`

**Interfaces:**
- Create responses keep their current fields and **add** `id` (the generated `randomUUID()`):
  - `POST /credit-notes/:creditNoteId/refunds` → `{ id, journalEntry, balance }`
  - `POST /credit-notes/:creditNoteId/applications` → `{ id, journalEntry, balance }`
  - `POST /purchase-returns/:returnId/refunds` → `{ id, ... }`
  - `POST /opening-customer-credits/:id/refunds` → `{ ok: true, id }`
  - `POST /opening-supplier-credits/:id/receipts` → `{ ok: true, id }`
- New routes:

| Method | Path | Body | Returns |
|---|---|---|---|
| GET | `/credit-notes/:creditNoteId/refunds` | none | `RefundRecord[]` |
| POST | `/credit-note-refunds/:id/cancel` | `{ reason? }` (`cancellationInput`) | `{ reversalEntry }` |
| GET | `/credit-notes/:creditNoteId/applications` | none | `CreditApplicationRecord[]` |
| POST | `/credit-note-applications/:id/undo` | `{ reversedOn, confirmBackdatedMonth? }` (`openingCreditReverseInput`) | `{ journalEntry }` |
| GET | `/purchase-returns/:returnId/refunds` | none | `RefundRecord[]` |
| POST | `/supplier-refunds/:id/cancel` | `{ reason? }` | `{ reversalEntry }` |
| GET | `/opening-customer-credits/:id/refunds` | none | `RefundRecord[]` |
| POST | `/opening-customer-credit-refunds/:id/cancel` | `{ reason? }` | `{ reversalEntry }` |
| GET | `/opening-supplier-credits/:id/receipts` | none | `RefundRecord[]` |
| POST | `/opening-supplier-credit-receipts/:id/cancel` | `{ reason? }` | `{ reversalEntry }` |

- [ ] **Step 1: Write the failing tests.**
  - `each create route returns an id`.
  - `cancel and list round-trip` for each of the four refund kinds: create, cancel, then list shows `cancelledOn`.
  - `undo round-trip` for an application.
  - `unknown ids answer 400` on all five cancel and undo routes.
  - `second cancel answers 400`.
  - `bad body answers 400` (undo without `reversedOn`).
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** the routes, following `/payments/:paymentId/cancel` (`:1576`) and `/opening-credit-applications/:id/undo` (`:1157`). Every unknown id must reach a `RepositoryValidationError`, not a TypeError.
- [ ] **Step 4: Run** → PASS. Then `tsc` → 0.
- [ ] **Step 5: Orchestrator review.**

### Task 8: Full gate, moved figures, hand-check run

**Files:**
- Test: existing files only where a figure moved by rule.
- No product code unless a gate fails.

- [ ] **Step 1: Run** all three gates.
- [ ] **Step 2: List every failing expectation.** For each one give file:line, the old figure, the new figure, and the rule that moved it. Expected suspects: `reports-customers.test.ts`, `supplier-defects.test.ts`, `purchasing.test.ts`, `s22-opening-credit-apply.test.ts`, `s23-supplier-credit-apply.test.ts`, `october.e2e.test.ts`, `api/purchasing.test.ts`.
  - **The worker changes nothing in this step.**
  - The orchestrator checks each one against "closing = Receivables − Customer Credits for the party" (supplier: Payables − Supplier Credits), or against "a note on a fully paid invoice now has a row".
- [ ] **Step 3: Rule-checked updates.** Only the orchestrator-approved updates are made.
  - **STOP:** if an October e2e figure, or any figure Dhruv hand-accepted, moves, report it to Dhruv before changing the test (S26-4 Q3 allows a re-do only with the same end figures).
- [ ] **Step 4: Gates again** → tsc 0, all green (the count is reported), vite OK.
- [ ] **Step 5: Hand-check for Dhruv.** A scratch `vite-node` script prints the four §9 slice-1 cases (statements, entries, balances) for him to tick. Don't import `test-clock.ts`; pass `{ today: () => "2026-01-05" }`.

## Commits (orchestrator, announced to Dhruv first, hard rule 4)

- **Before Task 2 starts:** the pending A1 fixes go in their own commit (`repository.ts`, `api/server.test.ts`, `s25-numbering-fixes.test.ts`), so they never mix with this slice.
- **At slice end:** one commit per task (one idea each), each announced with its paths, branch `autonomous/book-buddha-finish` and message. Push only on a separate yes.

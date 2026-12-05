# A2/A3 Slice 2: Notes on paid-at-once sales and bills, "Return and refund now". Build plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A credit note on a cash sale never touches Cash/Bank. It goes in full to Customer Credits, and the money going back is its own refund. The supplier side mirrors this: a return on a paid-at-once bill goes in full to Supplier Credits, and the supplier's refund is its own entry. A single **"Return and refund now"** action makes the note and the refund together, on the same date. October event 17 is re-done with it, with the same end figures.

**Architecture:**
- Two "CASH is never split" branches are removed (`finalizeCreditNote`, purchase-return finalize). The existing refund functions then work unchanged.
- The counter action is a thin repository method that calls the existing create, finalize and refund methods inside one transaction.
- On the cash basis, a paid-at-once document's note stops counting on its own date. It counts when its credit is refunded or used, like a credit invoice's refundable note does today (design §6.7, call 8).
- Statements gain the note, refund and use rows for paid-at-once documents, so the closing still equals Receivables − Customer Credits (Payables − Supplier Credits on the supplier side).

**Tech Stack:** TypeScript, better-sqlite3, Fastify + zod, vitest. All work is inside `book-buddha/`.

**Spec:** `plan/A2-A3 - Refunds and notes design (1 Dec 2026).md`. This plan covers §6.1 (posting for CASH documents only), §6.2 (counter action), §6.4 (paid-at-once rows), §6.7 (cash basis, cash flow), and §9 slice 2.

**Depends on:** slice 1, which is built and verified but not yet committed. It is awaiting his review and stays in the working tree.

**Out of this slice:** party-level and unlinked notes, account lines, DN prefix, GST note number, supplier credit use on bills, removal of FIX-3b (all slice 3). Bank-line refunds (slice 4).

## Calls made by the orchestrator (Dhruv may overrule any; listed for his OK with this plan)

1. **Cash basis.** A return on a cash sale counts on the cash basis **when the money goes back** (the refund date) or when its credit is used on another invoice, **not on the note date**. This follows the approved design §6.7 / call 8. A same-day counter return gives the same figures either way. They differ only when the note and the refund fall on different days.
2. **Credit from a cash-sale note can be used** on a later credit invoice of the same customer (existing `applyCreditNote`). The credit belongs to the customer, not to the sale.
3. **The counter action is for paid-at-once documents only.** On a credit invoice or bill, the note first reduces what is owed and only the rest can be refunded, so the counter action refuses there: "This sale was on credit: make the credit note, then refund what is left."
4. **The refund account is always picked by the user** in the counter action too (S21-2). There is no default from the sale's own account.
5. **Imported credit notes on a cash sale** (`import-export/import-documents.ts:628` finalizes every imported note).
   - After this slice, such a note leaves its credit open in Customer Credits, and Cash does not drop, until a refund is recorded.
   - There is no "refunded at once" column yet. Recommended: leave it so in this slice and add the column with slice 3's import/export work.
   - The alternative is to add it now: an optional "Refund account" cell that records a same-date refund.
   - There is no purchase-return import, so the supplier side is unaffected.

**Checked and not affected:** the Collections report and Customer Balance Detail read only credit invoices' open items (`open-items.ts:116`).

Observation, already true before this slice: Balance Detail shows opening credits as a minus line but no credit-note credits. That is for his later review, not this slice.

## Global Constraints

- **Gates**, run from `book-buddha/`, never piped, read the count:
  - `.\node_modules\.bin\tsc.cmd --noEmit -p .` → 0 errors
  - `.\node_modules\.bin\vitest.cmd run --root .` → all green (baseline **1,692 / 137 files**, plus this slice's new tests)
  - `.\node_modules\.bin\vite.cmd build` → OK
- Money is integer paise. Correction is by reversal only. Bad input or an unknown id gives `RepositoryValidationError`, which answers **400**.
- A month already reported never moves (S1-6). The October end figures (Testing.md "must never move") **must not change**. Only the steps that produce them may change (S26-4 Q3).
- The back-dating confirm and the FY lock apply to both the note and the refund (G, S21-3). Every action is audited (R6).
- **Hard rules restated for every worker:**
  - CBM first.
  - Never open or print `.env` or secrets.
  - Create no file in `context/`.
  - Do not commit, install or delete.
  - Do not change existing tests. Report every moved figure; the orchestrator updates it.
  - Only one worker on `repository.ts` at a time.
  - Keep each file's line endings: `repository.ts`, `reports-customers.ts` and `open-items.ts` are LF; `server.ts` is CRLF. Check other files with a byte count.

## Review Focus

1. **A cash-sale note refunded in a later month.** On the accrual basis, sales fall in the note month. On the cash basis, they fall in the refund month. Cash moves only on the refund. Test: Task 3 `refund next month`.
2. **A cash-sale note whose refund is cancelled.** Customer Credits are owed again, and the cash basis takes the refund back on the cancel date (the slice 1 UNDISCHARGE path). Test: Task 3 `refund cancelled`.
3. **A cash-sale note's credit used on a credit invoice.** Customer Credits are 0, Receivables are lower, and the statement shows note −, use +, applied −. Test: Task 4 `cash-sale credit used`.
4. **Cancelling a cash-sale note.** This is refused while its refund is live. After the refund is cancelled, the note can be cancelled, and everything nets to nil on both bases. Test: Task 1 `cancel order`.
5. **The counter action failing half-way** (for example, no refund account picked). Nothing is saved: no draft note, no entry, no audit event. Test: Task 2 `all or nothing`.

---

### Task 1: Notes on paid-at-once documents post to Customer / Supplier Credits

**Files:**
- Modify: `src/database/repository.ts`:
  - `finalizeCreditNote`: drop the CASH branch at `outstandingPaise`, about line 2925, and rewrite the "A CASH invoice is never split" comment.
  - Purchase-return finalize: drop the CASH branch, about line 6912, and its comment.
- Test: `src/database/a2-paid-at-once-notes.test.ts`

**Interfaces:**
- No signature changes.
- After finalize, a note on a CASH invoice has `refundable_paise` equal to the full note. `getCreditNoteBalance` shows that amount outstanding, and `recordCreditNoteRefund` accepts it.
- A return on a CASH bill debits SUPPLIER_CREDITS in full, so `getPurchaseReturnBalance().outstandingPaise` equals the full return.

- [ ] **Step 1: Failing tests**, with GST left out:
  - `cash-sale note goes to Customer Credits`:
    - Set-up: INV 1,000 CASH, then CN 300.
    - Entry `je-credit-note-<id>`: Dr Sales 30,000 / Cr CUSTOMER_CREDITS 30,000. No Cash line.
    - Cash stays 1,00,000.
    - Balance: refundable 30,000, outstanding 30,000.
  - `then refunded`:
    - A refund of 300 from CASH on the same date: Dr CUSTOMER_CREDITS / Cr CASH.
    - Afterwards Cash is 70,000 and Customer Credits are 0.
  - `paid-at-once bill return goes to Supplier Credits`:
    - Bill 2,000 CASH on a stock item, then a return of 500.
    - The return debits SUPPLIER_CREDITS 50,000 and nothing to Cash.
    - After a supplier refund of 500 into CASH, Supplier Credits are 0 and Cash is −1,50,000.
  - `HDFC sale`:
    - INV paid into HDFC, then a note.
    - HDFC does not move until the refund. The refund is from an account the user picks.
  - `cancel order`:
    - Cancelling the note while its refund is live is refused with "cancel the refund first".
    - After the refund is cancelled, the note cancels and Customer Credits are 0.
  - `cash-sale invoice cancel still refused while a note is live`: the `liveNotes` guard.
- [ ] **Step 2: Run** the tests and confirm they FAIL.
- [ ] **Step 3: Implement.**
  - Set `outstandingPaise` to 0 for CASH documents (no open balance). The rest of the split then gives `offset 0` and `refundable = note`.
  - Check that every caller of `invoiceCreditedPaise` and `billReturnedPaise` is still right for CASH documents. Both now return 0 for those, and every caller works on credit documents only. Note this in a comment.
- [ ] **Step 4: Run** the new file → PASS, and `tsc` → 0.
- [ ] **Step 5: Run the full suite.** Report every failure as file:line, old figure → new figure, and whether it follows "a note on a paid-at-once document never touches Cash/Bank".
  - Known failures:
    - `credit-note-defects.test.ts:430-456`
    - `customer-credits.test.ts:275-289`
    - `purchase-returns.test.ts:262-279`
    - `money-account.test.ts:418-437`
    - `october.e2e.test.ts:333-334, 358, 428, 495, 560`
    - `cash-flow-october.test.ts`
  - Possible failures: about fifteen more files finalize a note on a CASH invoice, among them `bill-discount`, `backdating`, `sales-defects`, `line-tax`, `import-documents`, `before-opening`, `api/server.test.ts`, and the report and banking tests.
  - October is fixed in Task 2, not here.
  - **How the orchestrator updates a moved test** (covered by his OK of this plan):
    - Where the fixture meant "the money was handed back", add a same-date refund, or use the counter action, so every end figure stays as it was.
    - Change a figure only where the test is about the posting itself (the four known files above). Write the old figure and S25-2 (2) in a comment.
    - Anything in October, Testing.md "must never move", or a hand-accepted figure: **STOP**, Dhruv first.

### Task 2: "Return and refund now", plus the October re-do

**Files:**
- Modify: `src/database/repository.ts` (two new methods), `src/api/server.ts` (two routes beside `POST /credit-notes` and `POST /purchase-returns`).
- Modify (re-do, S26-4 Q3): `src/e2e/october.e2e.test.ts` event 17, `src/database/cash-flow-october.test.ts` (CN-001 step).
- Test: `src/database/a2-return-and-refund.test.ts`, `src/api/a2-return-and-refund-routes.test.ts`

**Interfaces:**
- `returnAndRefundNow(input)` returns `{ creditNoteId: string; refundId: string; noteEntry: JournalEntry; refundEntry: JournalEntry }`.
  - Input fields:
    - `id`, `invoiceId`, `reason`, `noteDate`, `number?`
    - `lines` (as `saveCreditNote`)
    - `refundId`, `paymentAccount?: "CASH" | "BANK"`, plus `MoneyFieldsInput`
    - `confirmBackdatedMonth?`, `confirmBeforeOpening?`
  - It runs in one outer `this.db.transaction`: `saveCreditNote` (DRAFT) → `finalizeCreditNote` → `recordCreditNoteRefund` for the full `refundable_paise`, dated `noteDate`.
    - The inner public methods open their own `this.db.transaction`. better-sqlite3 nests these as savepoints, so a throw anywhere rolls back all three.
    - The `all or nothing` test is the proof. Do not rely on the claim alone.
  - It refuses a non-CASH invoice (call 3), checked before anything is written.
  - Audit: each inner method writes its usual events. The method adds `credit_note.returned_and_refunded` (entity = note id), giving the refund id in the reason or details field, the way existing events carry extra information.
- `returnAndRefundNowOnBill(input)` is the mirror: purchase-return draft → finalize → `recordSupplierRefund` for the full return, dated `returnDate`. It refuses a non-CASH bill. Audit `purchase_return.returned_and_refunded`.
- Routes:
  - `POST /credit-notes/return-and-refund` → 201 `{ creditNoteId, refundId, noteEntry, refundEntry, balance }`.
  - `POST /purchase-returns/return-and-refund` → 201, same shape with `purchaseReturnId`.
  - Each has its own zod schema built from `creditNoteInput` / `purchaseReturnInput` plus the refund money fields. The server makes the ids with `randomUUID()`.

- [ ] **Step 1: Failing tests:**
  - `counter return on a cash sale` (design §9, slice 2):
    - INV 1,000 CASH, then return-and-refund 300 cash.
    - Entries: Dr Sales 300 / Cr Customer Credits 300; Dr Customer Credits 300 / Cr Cash 300.
    - Cash 700, Sales 700, Customer Credits 0.
    - Note balance: refundable 30,000, outstanding 0.
  - `counter return on a paid-at-once bill`: the supplier mirror. Supplier Credits 0 and Cash in by 500.
  - `refuses a credit invoice`: the message per call 3; nothing is written.
  - `all or nothing`: with no refund account, the call is refused. There is no `credit_notes` row, no entry and no audit row. Count rows before and after.
  - `back-dated counter return needs one confirm`: one `confirmBackdatedMonth` covers both the note and the refund.
  - `each half cancels on its own`: refund first, then the note.
  - API: 201 with the ids; 400 for a credit invoice, for a missing account, and for an unknown invoice.
- [ ] **Step 2: Run** the tests and confirm they FAIL.
- [ ] **Step 3: Implement** the methods and routes.
- [ ] **Step 4: October re-do.**
  - In `october.e2e.test.ts` event 17, use `POST /credit-notes/return-and-refund` from CASH on 22 Oct.
  - The balance assertion at line 334 becomes `{ refundablePaise: RS(1,000), outstandingPaise: 0 }`.
  - Before editing, grep both October files for anything else the extra refund could move:
    - entry or line counts;
    - audit-event counts;
    - Cash register row text or row counts.
  - Report each one found. Only steps may change. **No end figure may change.** These must pass unchanged:
    - Cash 13,550 on 28 Oct;
    - closing Cash 8,550;
    - Customer Credits 0;
    - cash P&L 30,600 / 15,550 / 11,750;
    - Pune cash sales 7,000;
    - accrual sales 35,600;
    - returns 1,000.
  - Do the same in `cash-flow-october.test.ts`. "Cash received from customers" must stay in 42,860 / out 6,000 / net 36,860, with closing 80,516.
  - **STOP** and report if any other October figure moves.
- [ ] **Step 5: Run** the new files, the October e2e and `cash-flow-october` → PASS. Then `tsc` → 0.

### Task 3: Cash basis, a paid-at-once document's note counts when refunded or used

**Files:**
- Modify: `src/database/repository.ts`, the `if (doc.paidAtOnce)` branch of the cash-basis walk (about line 4715) only.
- Test: `src/database/a2-cash-basis-paid-at-once.test.ts`

**Algorithm:**
1. In the paid-at-once branch, leave out of the immediate per-entry recognition every entry that belongs to a note or return. That covers its own entry, its stock entry, and its cancel or reversal entries. Find the exact entry ids in `finalizeCreditNote`, `cancelCreditNote`, purchase-return finalize and `cancelPurchaseReturn`.
2. For each such note, the lines are `sumByAccount` of its own entry plus its stock entry (the same rows a credit document's NOTE event uses), and `inclusivePaise` is the note's tax-inclusive value.
3. Walk its discharges in date order, using the slice 1 lists: refunds and applications, each with `cancelledOn`.
   - **Discharge:** use cumulative `allocateProportionally` over `inclusivePaise`. Recognise the shares at the discharge date. Add a rounding row through `roundingFor`. For an invoice, add `invoiceCollections −amount`.
   - **Cancel of a discharge:** take back exactly what that discharge recognised, on max(cancel date, discharge date), the same way slice 1's UNDISCHARGE does.
   - **How to build it:** a small, self-contained per-note ledger **inside the paid-at-once branch**.
     - It may read the maps already built before the document loop: `notesOf`, `returnsOf`, `refundsOf`, `dischargesOf`, each discharge carrying `cancelledOn`.
     - It may use `allocateProportionally` and `roundingFor` (defined before the loop).
     - Do NOT move or restructure the credit-document code (`dischargeShares`, `dischargeLedger`, `noteLedger` and the events after the branch's `continue`). The credit path must stay untouched.
     - A short private helper shared with the credit path is allowed only if the credit path's output stays byte-identical, and the existing cash tests plus October prove it.
4. A cancelled note has nothing live discharged (the cancel is refused otherwise), so its entries net to nil and nothing is recognised.
5. Credit documents must give byte-identical output. Paid-at-once documents with no notes must also give byte-identical output.

- [ ] **Step 1: Failing tests**, cash basis, GST left out:
  - `same-day counter return`: INV 1,000 CASH on 1 Dec, counter return 300 on 10 Dec. Dec Sales 700. The figures are the same as before the change.
  - `refund next month`:
    - INV 1,000 CASH on 1 Dec, note 300 on 10 Dec, refund on 5 Jan.
    - Cash basis: Dec Sales 1,000, Jan −300.
    - Accrual: Dec Sales 700.
  - `refund cancelled`:
    - Same set-up, refund on 12 Dec, cancelled on 5 Jan.
    - Dec 700, Jan +300.
  - `credit used on a credit invoice`:
    - Cash-sale note 300 on 10 Dec, used on INV-2 1,000 (RECEIVABLES, 15 Dec) on 20 Dec.
    - The source side counts −300 on 20 Dec. INV-2 follows its existing payment path.
  - `stock item`: a cash-sale return of a stock item moves COGS back on the refund date, not on the note date.
  - `paid-at-once bill return refunded next month`: the supplier mirror, with the expense or COGS taken back in the refund month.
- [ ] **Step 2: Run** the tests and confirm they FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the new file, every test with "cash" in its name, and October → PASS. Then `tsc` → 0.
  - Report every moved figure.
  - A cash-basis test that put a cash-sale note on its own date (with no refund) is **expected** to move, by call 1.

### Task 4: Statements show paid-at-once notes, refunds and uses

**Files:**
- Modify: `src/database/reports-customers.ts` (`buildCustomerStatement`), `src/database/repository.ts` (`getSupplierStatement` only).
- Test: `src/database/a2-statement-paid-at-once.test.ts`

**Interfaces:**
- Customer statement:
  - Notes on CASH invoices of this customer (finalized, not before opening) show as CREDIT_NOTE (− the full note), then the cancel reversal (+) if the note was cancelled.
  - Their live refunds show as CREDIT_NOTE_REFUND (+).
  - Their live uses show as CREDIT_USED (+). The partner CREDIT_APPLIED (−) is already under the target.
  - `documentId` is the cash invoice's id. The cash invoice itself still has **no row** (design call 7), and it is not added to `documents`.
- Supplier statement: the same for returns on CASH bills, with RETURN (−), RETURN_CANCELLED (+) and SUPPLIER_REFUND (+).
- The closing is still Receivables − Customer Credits for the party (Payables − Supplier Credits on the supplier side). That makes `unappliedCreditPaise` and the closing agree for cash-sale credit.

- [ ] **Step 1: Failing tests:**
  - `counter return nets to nil`: a cash sale plus a counter return gives two rows, −300 and +300. Closing 0.
  - `cash-sale note not yet refunded`: a −300 row. Closing −300, which equals 0 − Customer Credits 300.
  - `cash-sale credit used on a credit invoice`:
    - Rows: INV-2 +1,000, CN −300, CREDIT_USED +300, CREDIT_APPLIED −300.
    - Closing 700, which equals Receivables 700 − Customer Credits 0.
  - `paid-at-once bill return refunded`: −500 and +500, closing 0. Not refunded: closing −500.
  - `cancelled cash-sale note`: two rows netting to nil.
- [ ] **Step 2: Run** the tests and confirm they FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the tests → PASS, then `tsc` → 0.

### Task 5: Full gate, moved figures, hand-check

- [ ] **Step 1: Run** the three gates.
- [ ] **Step 2: List every failing expectation.** For each give file:line, the old → new figure, and the rule that moved it.
  - The worker changes nothing in this step.
  - The orchestrator checks each one against the slice rule ("a note on a paid-at-once document never touches Cash/Bank; it counts on the cash basis when refunded or used").
  - Rule-following moves in ordinary tests are updated by the orchestrator.
  - **STOP:** if any October / Testing.md "must never move" end figure, or any hand-accepted figure, moves, report it to Dhruv first.
- [ ] **Step 3: Run the gates again**: tsc 0, everything green (report the count), vite OK.
- [ ] **Step 4: Hand-check script** (scratch `vite-node`, `{ today: () => "2026-01-05" }`, no `test-clock` import). It prints these cases with entries, balances, statement rows, and the cash-basis and accrual P&L for each month, plus MATCH / MISMATCH lines:
  - the §9 slice 2 counter-return case;
  - the cash-sale note refunded next month;
  - the cash-sale credit used on a credit invoice;
  - the paid-at-once bill counter return;
  - the October event 17 figures.

## Commits (orchestrator, announced to Dhruv first, hard rule 4)

- Slice 1 is uncommitted, waiting for his review. **His choice before Task 1 starts:**
  - **(A, recommended) Local commit of slice 1 now**, unpushed. It is the four commits already announced. Pushing still waits for his review and a separate yes.
    - Slice 2 then has its own clean commits.
    - His later review of slice 1 is a clean `git show` of those four commits.
  - **(B) Keep slice 1 uncommitted.** Slice 2 then edits the same files: `repository.ts`, `server.ts`, `reports-customers.ts` and the October tests. One file cannot be split across commits here, so slice 1 and slice 2 would land **mixed** in combined commits, and his slice 1 review would see slice 2 code too.
- Slice 2's own commits:
  - Task 1 + Task 2: paid-at-once notes and the counter action, with the October re-do (one idea);
  - Task 3: cash basis;
  - Task 4: statements;
  - the plan doc.
- Each commit is announced with its paths, branch and message. Push only on a separate yes.

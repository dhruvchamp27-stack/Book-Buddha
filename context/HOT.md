# HOT — Book Buddha

## STANDING ORDER (his words — S17-1, replaces S16-11)
"Build this pending work and then review and then write the tests." Order: **BUILD → REVIEW → TESTS.**
BUILD done (S20) · REVIEW done (S21) · now FIXING the review findings (plan S21-4) · then his review · then TST.

## Last session
Session 21 (24 Nov): REV done, his rulings S21-1..S21-4; FIX-1, -2, -3a/b/c, -4a, -5, -6 built and committed (v37, v38); FIX-4 rest left.

## State now
Branch `autonomous/book-buddha-finish`. Migration **v38**. **13 commits NOT pushed** (latest 007aff4 FIX-3c).
Gates (24 Nov, after FIX-3c): tsc 0 · **1,430 / 116 files** · vite OK · October ACCEPTANCE 22/22.
PUSH only after asking EVERY TIME. **origin DIVERGED:** 4 commits from another Claude run (23db0c4, 68ce29f, fa3edd0,
c730051; clashing v34/v35) — a push will be refused; ask him, NO new branch without approval.

## NEXT STEP — resume here
1. **FIX-4** (repository.ts, one builder at a time; all measured NOT done on 24 Nov):
   - RB-3 inactive guard (`assertMasterActive`) missing in saveOpeningCustomerBalance, saveOpeningSupplierBalance,
     addStockMovement, writeDownStock, createRecurringInvoiceTemplate, saveOpeningCustomerCredit, saveOpeningSupplierCredit.
   - #17 no write without sign-in; audit actor never null (S21-1 (17)).
   - RC-6 cancel reason on invoice, credit note, purchase return (server.ts cancel routes take no body).
   - RC-8 reason to move "today" backwards; restoring a backup clears a set "today" (S21-4 (3)).
   - RC-5 import commit needs its own back-dating confirm; opening-balance importers flag back-dated rows.
   - RC-10 journal-backfill confirm · RC-11 all-payments list includes opening receipts; unknown company → 400.
2. Clean-up: stale "F: kept as history" comments (purchasing-types.ts 117/162/169/268, server.ts 289,
   reports-sales.ts 332, exports.ts "Before opening" column).
3. Then **his review** of the fixed work → **TST** (gap map + e2e walk + workings for his hand check).

## Waiting on him
1. Push 13 commits + what to do about the diverged origin branch.
2. Font download: Noto Sans Devanagari + Gujarati (github.com/notofonts) for PDFs (S21-1 (10)).
3. Should imported customers/suppliers also always be active (like items, S21-1 (14))?
4. Opening customer credit: apply to a later invoice (QBO allows)? Show as negative line on Customer Balance Detail?
5. FIX-1 calls: no-item return value cap; older bills read GST differently. 6. #19 delete `book-buddha/0.3.0`,
   `0.5` · #20 `.claude/CLAUDE.md` local edit (not Claude's) — both WAIT. 7. `run-agent-pair.ps1` fails. **NO real DB (S11-16).**

## Corrections that must not be re-inherited
**`getTrialBalance` returns NET balances** (S10-5). **THREE gates, not four.** `salesByItem` does
**not** spread header discount/GST. **A `SALE` stock row is NOT always an invoice** (S12-6). **A
cancelled payment has NO statement row** (S13-1). **There is NO restore route** — by design. **Fair invoices
go to the fair's host customer.** **The app numbers every document it creates (S17-4).** **S21-3: nothing is
"history" any more — everything posts; on/before the opening date needs `confirmBeforeOpening`.** **S21-2: NO
suggested refund account — the user picks it.** **Line ids are INTEGER.** **Bill discount lives in stock lot
costs; never add a separate return clawback.** Opening entries are never cash flows (S21-1 (1)).

## Workflow
Gates from `book-buddha/`: `tsc.cmd` first · `vitest.cmd run --root .` · `vite.cmd build`; never piped, READ the count.
**ACCEPTANCE red = STOP.** repository.ts builders ONE AT A TIME; only the orchestrator registers migrations.
`git commit -F <file>`. CBM project: `C-Users-Admin-Desktop-Book-Buddha-book-buddha`.

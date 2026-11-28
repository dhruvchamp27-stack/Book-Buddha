# HOT — Book Buddha

## STANDING ORDER (his words — S17-1, replaces S16-11)
"Build this pending work and then review and then write the tests." Order: **BUILD → REVIEW → TESTS.**
BUILD done except **R15 OCR** (last backend feature) · REVIEW + FIX done · next: R15 · his review · TST.
**SESSION 24 GOAL (his words): finish the WHOLE backend** = R15 built + his review + TST, then push.

## Last session
Session 23 (28 Nov): small extras (3fe017b); supplier opening credit used on a later bill + undo (S23-1, v40, 1075824);
barcode on items, scan lookup, warn-and-allow duplicates, import/export column (S23-2, v41, ae1cdc3); OCR trial
set up in `ocr-trial/` (both engines installed, synthetic smoke OCRia 8/8 · Tesseract 7/8). All by Sonnet workers, gates re-run.

## State now
Branch `autonomous/book-buddha-finish`. Migration **v41**. Gates (28 Nov, S23): tsc 0 · **1,507 / 123 files** · vite OK ·
ACCEPTANCE green. **29 commits not pushed.** Origin has 4 old S18 commits (c730051..23db0c4, origin v35 =
bill_round_off vs ours master_status — superseded, clashes). Proposed: `git merge -s ours` then a normal push — his
call. PUSH only after asking EVERY TIME. NO new branch without approval. Never force-push.

## NEXT STEP — resume here (session 24, in this order)
1. **OCR trial (R15, S22-C):** he drops 2–3 real bills (photo/PDF) in `ocr-trial/bills/`; orchestrator writes each
   `<name>.truth.json` (supplier, GSTIN, bill no, date, taxable, CGST/SGST, total), he confirms → `node run.mjs` in
   `ocr-trial/` → `out/score.md` → he picks the winner → remove the loser (OCRia: `lit models rm ocria-nano`).
2. **R15 build:** plan (pre-filled DRAFT bill for review, offline, bills only) → his OK → Sonnet worker → gates.
3. **His review** of S21–S23 built work (Progress table, "TST pending" rows) → fix what he finds.
4. **TST:** gap map + end-to-end walk + hand-check workings he works by hand. 5. **Push** (approach + OK from him).

## Waiting on him
1. 2–3 real bills for the OCR trial · push approach (`merge -s ours`) · each commit re-announced, each push asked.
2. RC-6 cancel reason on invoice / credit note / purchase return — deferred by him (S22), future version.
3. Journal entries by hand — parked by him (S22) as a future slice. 4. `run-agent-pair.ps1`: not in the repo or on
   this PC — where is it? (cause known: PS 5.1 splits a quoted prompt, worker lines 30/34). Parked.
5. `context/design/frontend-report/` + `context/design/STATUS.md` edit — not ours, untouched. **NO real DB (S11-16).**

## Corrections that must not be re-inherited
**`getTrialBalance` returns NET balances** (S10-5). **THREE gates, not four.** `salesByItem` does
**not** spread header discount/GST. **A `SALE` stock row is NOT always an invoice** (S12-6). **A
cancelled payment has NO statement row** (S13-1). **There is NO restore route** — by design. **Fair invoices
go to the fair's host customer.** **The app numbers every document it creates (S17-4).** **S21-3: nothing is
"history" any more — everything posts; on/before the opening date needs `confirmBeforeOpening`.** **S21-2: NO
suggested refund account — the user picks it.** **Line ids are INTEGER.** **Bill discount lives in stock lot
costs; never add a separate return clawback.** Opening entries are never cash flows (S21-1 (1)). **The import
preview is NOT a back-dating confirm (RC-5).** **No inactive-master bypass exists (S22).**

## Workflow
Gates from `book-buddha/`: `tsc.cmd` first · `vitest.cmd run --root .` · `vite.cmd build`; never piped, READ the count.
**ACCEPTANCE red = STOP.** repository.ts builders ONE AT A TIME; only the orchestrator registers migrations.
`git commit -F <file>`. CBM project: `C-Users-Admin-Desktop-Book-Buddha-book-buddha`. Some src files are CRLF.

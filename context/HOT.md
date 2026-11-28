# HOT — Book Buddha

## STANDING ORDER (his words — S17-1, replaces S16-11)
"Build this pending work and then review and then write the tests." Order: **BUILD → REVIEW → TESTS.**
**ALL BACKEND BUILT** (R15 OCR accepted S24) · REVIEW + FIX done · next: **his review** · TST · push.
**Backend goal (his words, S24): finish the WHOLE backend** = his review + TST, then push. Paused by him mid-way (S24).

## Last session
Session 24 (28 Nov): R15 bill OCR built, hand-checked and ACCEPTED (1fbddb2, 12f4870, f498a4c); Gujarati language data installed, second read verified; his review of built work NOT started (paused by him).

## State now
Branch `autonomous/book-buddha-finish`. Migration **v41**. Gates (28 Nov, S24): tsc 0 · **1,621 / 129 files** · vite OK.
**32+ commits not pushed.** Origin has 4 old S18 commits (c730051..23db0c4, origin v35 = bill_round_off vs ours
master_status — superseded, clashes). Proposed: `git merge -s ours` then a normal push — his call. PUSH only after
asking EVERY TIME. NO new branch without approval. Never force-push. OCR models: `book-buddha/assets/ocr-models` (gitignored).

## NEXT STEP — resume here (session 25, in this order)
1. **His review** of the 12 "TST pending" rows in Progress, in 5 batches — he had not picked an order yet; offer A first:
   **A** numbering, refunds, settlement discounts · **B** opening history + opening credits · **C** back-dating/"today",
   GST per line + round-off, FY lock/stock adjustment · **D** Cash Flow, .xlsx/PDF · **E** active/inactive, barcode.
   Per feature: plain example + the double-entry posted + figures to hand-check → he OKs or flags → worker fixes.
2. **TST:** gap map + end-to-end walk + hand-check workings he works by hand. 3. **Push** (approach + OK from him).
4. Also still pending (his words "the previous one is pending too"): FE-REPORT review (`context/design/frontend-report/`).

## Waiting on him
1. Review order (batch A first?) · push approach (`merge -s ours`) · each commit re-announced, each push asked.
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

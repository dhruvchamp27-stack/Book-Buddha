# HOT — Book Buddha

## STANDING ORDER (his words — S17-1, replaces S16-11)
"Build this pending work and then review and then write the tests." Order: **BUILD → REVIEW → TESTS.**
BUILD done (S20) · REVIEW done (S21) · FIX done (S21–S22) · S22-3 + fonts built · next: R15 OCR · his review · TST.

## Last session
Session 22 (28 Nov): FIX-4 finished (RB-3, #17, RC-5, RC-8, RC-10, RC-11; RC-6 DEFERRED to a future version);
S21-3 comment clean-up; his answers S22-1..S22-8 built; S22-3 opening credit USED on a later invoice (+ undo, v39) and
minus line on Balance Detail; Hindi/Gujarati PDF fonts (Sonnet worker, verified). OCR: comparison trial decided (S22-C).

## State now
Branch `autonomous/book-buddha-finish`. Migration **v41**. Gates (28 Nov, S23): tsc 0 · **1,507 / 123 files** · vite OK ·
ACCEPTANCE green. Push: origin has 4 old S18 commits (c730051..23db0c4: an earlier GST/round-off build, origin v35 =
bill_round_off vs ours master_status — superseded, clashes). Proposed (S23): `git merge -s ours` then a normal push — his
call. PUSH only after asking EVERY TIME. NO new branch without approval. Never force-push.

## NEXT STEP — resume here
1. **R15 Bill OCR (S22-8, S22-C):** engine NOT final — a **comparison trial** in a scratch area (outside the app): the
   same 2–3 of his real bills through **OCRia-nano-1** and **Tesseract** (+ **PaddleOCR** if Gujarati matters on his
   bills); score supplier name, date, amounts, GST read right; keep the winner. Install for the trial needs his OK
   (OCRia ~100–140 MB; Tesseract light). Then plan → Sonnet worker. **Barcode scan BUILT (S23-2, v41, backend).**
   **S23 done:** small extras (3fe017b) + supplier mirror of S22-3 built (S23-1, v40, bills only). OCR trial set up
   in `ocr-trial/` (install approved S23; PaddleOCR left out unless both fail); waiting on his real bills (Progress).
2. Then **his review** of the fixed work → **TST** (gap map + e2e walk + workings for his hand check).

## Waiting on him
1. OCR trial: install OK + PaddleOCR in or out · 2–3 real bills from him · push approach · commits (re-announce each).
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

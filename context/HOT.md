# HOT — Book Buddha

## STANDING ORDER (his words — S17-1, replaces S16-11)
"Build this pending work and then review and then write the tests." Order: **BUILD → REVIEW → TESTS.**
Aim: full backend done, few or no pending tests. R14 archive is in scope (R13 is built, S17-3).

## Last session
Session 20 (23 Nov): finished R14-2; built S20-1 refund default, N2–N5 and F2; ruled S20-1; **BUILD list complete**, 4 commits (not pushed).

## State now
Branch `autonomous/book-buddha-finish`. Migration **v36**. Commits d956d83 (I-2/N1/Q16-2/R14-2) ·
63357b5 (S20-1 refund default) · 566a7f3 (N2–N5) · a4d6777 (F2) — **NOT pushed.**
Gates: tsc 0 · **1,346 / 107 files** · vite OK · October ACCEPTANCE green.
PUSH only after asking him EVERY TIME (S11-17). The October ACCEPTANCE test must stay green.

## NEXT STEP — resume here
1. **REV** — 3 reviewers over everything built since S17 (S16 slice, E, F, R13, H, G, I-2, N1, Q16-2,
   R14-2, S20-1, N2–N5, F2). Must check: S20-1 (4) settlement discount visible + linked on the
   posted entry; (8) F builder calls; (11) Q16-2 calls; bank-feed past-month preview 400 without
   confirm; test clock pins before their documents; builders' calls (decisions.md "I-2 calls",
   S20 calls in Progress.md).
2. **FIX** — incl. purchase return never reverses a bill's typed round-off (fully returned bill still
   owes the paise; touches return caps — not trivial). Then **TST** (workings for his hand check).

## TO-DO (his order, S20)
- Remove unnecessary files (scan done, waiting his yes): `book-buddha/0.3.0`, `book-buddha/0.5`,
  empty `book-buddha/.claude/` (folder delete = give him the command); old plan files KEPT (linked).
- Uncommitted: `.claude/CLAUDE.md` local edit (not Claude's — ask him) + S20 context files (his yes).

## Waiting on him
1. Push of the 4 commits. 2. Ruling S20-1 (6) opening entries never cash flows — still unconfirmed.
3. `run-agent-pair.ps1` fails (PS 5.1 splits quoted prompts, worker lines 30/34); not fixed.
**Still NO real database (S11-16)** — never touch his file.

## Corrections that must not be re-inherited
**`getTrialBalance` returns NET balances** (S10-5). **THREE gates, not four.** `salesByItem` does
**not** spread header discount/GST. **A `SALE` stock row is NOT always an invoice** (S12-6). **A
cancelled payment has NO statement row** (S13-1). **There is NO restore route** — by design. **S8-1 is
REPLACED by S16-7(3).** **Fair invoices go to the fair's host customer.** **The app numbers every
document it creates (S17-4):** routes refuse a `number`, imports keep their own, and conversion takes
NO number. **History items (F) post nothing.** **Line ids are INTEGER** (not TEXT). **S20-1 (5)/(7)
were already the code's behaviour** — the bill discount lives in stock lot costs; never add a
separate return clawback (it double counts).

## Workflow
Gates from `book-buddha/`: `tsc.cmd` **first** · `vitest.cmd run --root .` · `vite.cmd build`. Never run
them through a pipe; READ the count. **An `ACCEPTANCE` test going red = STOP.** `repository.ts`
builders run ONE AT A TIME; others in parallel on DISJOINT files. Only the orchestrator registers
migrations. Live briefs in Progress.md. Commit with `git commit -F <file>` (PS splits here-strings).

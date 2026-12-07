# HOT — Book Buddha
## STANDING ORDER (S27-1 + S28, 2 Dec)
Frontend starts (S27-1). **Once he has reviewed the three S28 files, FRONTEND and BACKEND FIXES run in PARALLEL as two
sessions** (his words: "parallelly will start with frontend and backend fix"). HOW to work fast + well: decisions.md
"WORKING METHOD" (near the top) — read it first. **Dhruv alone decides (S28-2)**; never defer to anyone else.

## Last session
Session 39 (7 Dec, FRONTEND): items S13.1/S13.2 (8fcbe22) · opening balances accounts/customers/suppliers (06ddef1) ·
opening stock tab (UNCOMMITTED, awaits his yes). Gates: tsc 0 · web 247/247 · vite OK. Walked on scratch DB (Magazines):
Oct opening typed via UI → TB balances 1,10,900; Inventory 32,000; OBE 1,07,900. 13 commits NOT pushed.

## State now
Branch `autonomous/book-buddha-finish`. Migration **v42** (slice 3 plan takes v43/v44). Gates (1 Dec): tsc 0 ·
**1,726 / 142 files** · vite OK (S28 changed no code). **39 commits not pushed**; origin's c730051 hooks fix would be
dropped by `merge -s ours` — re-apply only on his yes. PUSH only after asking. NO new branch without him.
**UNCOMMITTED:** slice 2 code (repository.ts, server.ts, reports-customers.ts, 5 new a2-* tests, 7 updated tests),
both slice plans, context files, and S28's files: `plan/Frontend - Master build plan (2 Dec 2026).md`,
`plan/Backend - B-F fixes, missing backend and defects plan (2 Dec 2026).md`,
`plan/Acceptance tests - Book Buddha (2 Dec 2026).html`, `.claude/skills/impeccable/`, `.claude/skills/ui-ux-pro-max/`.
**NEVER stage `.claude/settings.local.json`** (changed by the Unslop install).

## NEXT STEP — resume here (session 40)
Opening stock code UNCOMMITTED: `book-buddha/web/src/screens/opening/` (StockTab, test, api, writer, page, harness).
FRONTEND (`Prototype`, S37-3 MVP first): his Phase 3 check (type October opening on a FRESH business; TB matches) →
Phase 4 invoice editor. Polish: money-box error wraps; no "Saved" on item edit; customers/suppliers record layout (ask);
opening-stock list shows all businesses + PC date (B-18). Backend gaps B-1..B-18. Push only on his yes. Untracked (ask
first): `plan/Architecture review…`, `context/design/*`. QBO notes before each screen (S37-6).
BACKEND (other folder): S35 plan's 7 questions still wait for him.

## Waiting on him — full list: decisions.md "OPEN QUESTIONS FOR DHRUV" + the two plans' question lists
1. S28 reviews · slice 1+2 review · slice 3 plan + Q1/Q2 · push + hooks fix · flags S26-11, S26-10.
2. Review page one-"Agree"-per-card bug: ask him later (a "version 3" fix claim is unverified) · Batch A detail page
   unfinished · RC-6 deferred · journals by hand parked · **NO real DB (S11-16).**
3. **PENDING (S37-2): email OTP recovery over SMTP** — paused by him; needs a backend session started on the PC.
4. S37 asks: Fair hidden at 1440 in "All businesses" OK? · "Rounding" vs "Round off" to backend list? · OTP beside or
   instead of recovery code (rec: beside) · fonts timing · numbering codes as School/Library/College/Retail/General? · S39: default unit "each"? GST rate field on items? · Opening balances placement in sidebar footer OK?

## Corrections that must not be re-inherited
`getTrialBalance` = NET (S10-5) · THREE gates (Playwright 4th from frontend Phase 0) · `salesByItem` does NOT spread
header discount/GST · a `SALE` stock row is NOT always an invoice (S12-6) · cancelled payment = NO statement row ·
NO restore route until MB-15 · fair invoices → host customer · app numbers every document (S17-4) · S21-3 everything
posts, on/before opening needs `confirmBeforeOpening` · S21-2 NO suggested refund account · line ids INTEGER · bill
discount lives in lot costs · a note NEVER moves cash (S25-2) · closing = Receivables − Customer Credits · C3 OK.

## Workflow
Gates from `book-buddha/`: `npx tsc --noEmit -p .` · `npx vitest run --root .` · `npx vite build`; READ counts.
ACCEPTANCE red = STOP. ONE writer in repository.ts/server.ts; orchestrator owns migrations; `git commit -F <file>`.
CBM `C-Users-Admin-Desktop-Book-Buddha-book-buddha`. LF repository/reports-customers/open-items/tests; CRLF server.ts.

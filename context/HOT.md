# HOT — Book Buddha
## STANDING ORDER (S27-1 + S28, 2 Dec)
Frontend starts (S27-1). **Once he has reviewed the three S28 files, FRONTEND and BACKEND FIXES run in PARALLEL as two
sessions** (his words: "parallelly will start with frontend and backend fix"). HOW to work fast + well: decisions.md
"WORKING METHOD" (near the top) — read it first. **Dhruv alone decides (S28-2)**; never defer to anyone else.

## Last session
Session 28 (2 Dec): B–F review ruled (S28-1); frontend master plan + backend fix plan + acceptance-test HTML written; design skills installed (S28-3); nothing built or committed.

## State now
Branch `autonomous/book-buddha-finish`. Migration **v42** (slice 3 plan takes v43/v44). Gates (1 Dec): tsc 0 ·
**1,726 / 142 files** · vite OK (S28 changed no code). **39 commits not pushed**; origin's c730051 hooks fix would be
dropped by `merge -s ours` — re-apply only on his yes. PUSH only after asking. NO new branch without him.
**UNCOMMITTED:** slice 2 code (repository.ts, server.ts, reports-customers.ts, 5 new a2-* tests, 7 updated tests),
both slice plans, context files, and S28's files: `plan/Frontend - Master build plan (2 Dec 2026).md`,
`plan/Backend - B-F fixes, missing backend and defects plan (2 Dec 2026).md`,
`plan/Acceptance tests - Book Buddha (2 Dec 2026).html`, `.claude/skills/impeccable/`, `.claude/skills/ui-ux-pro-max/`.
**NEVER stage `.claude/settings.local.json`** (changed by the Unslop install).

## NEXT STEP — resume here (session 29)
1. **His review of the 3 S28 files** (ask briefly, record S29-n):
   - Frontend plan: OK the order + recipe, and gates **G1** branch · **G2** installs (name + size each) · **G3** = his
     BUILD/LATER/HIDE picks · **G4** D7/D8/D9 · **G5** · **G7** process. (G6 skills ✅ done.)
   - Backend plan: Part 1 (10 BF tasks), Part 2 (44 MB items: 24 v1 / 16 later / 4 hide), Part 3 (DEF-1..4);
     **26 open questions** at the ends of the parts, each with a rec. Key ones: service-advance GST
     (500 @18% → 423.73 + 76.27), restore route design, receipt numbers RCT-001, "edit after issue" = cancel + copy.
   - Acceptance HTML (125 cards; 88 runnable today). Flagged source conflicts to rule: **TST-REF-2** (old "refund
     defaults to HDFC" vs S21-2 "no suggested account"), **TST-S21-6** (payment before opening: refused or confirm+post?).
2. **Commit** (announce paths/branch/message): slice 2 as 5 commits (list in decisions.md A-3) + S28 plans/HTML +
   context. Ask whether the two skill folders get committed.
3. **Then two sessions** (WORKING METHOD): BACKEND = review slices 1–2 → commit; slice 3 plan OK (+Q1/Q2, append
   BF-5 as Tasks 5b/7b); start Part 3 DEF-1/2/4 + BF-6..11 at once (no slice 3 dependency). FRONTEND = Phase 0.

## Waiting on him — full list: decisions.md "OPEN QUESTIONS FOR DHRUV" + the two plans' question lists
1. S28 reviews · slice 1+2 review · slice 3 plan + Q1/Q2 · push + hooks fix · flags S26-11, S26-10.
2. Review page one-"Agree"-per-card bug: ask him later (a "version 3" fix claim is unverified) · Batch A detail page
   unfinished · RC-6 deferred · journals by hand parked · **NO real DB (S11-16).**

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

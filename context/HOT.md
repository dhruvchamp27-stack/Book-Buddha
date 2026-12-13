# HOT — Book Buddha
## STANDING ORDER (S27-1 + S28, 2 Dec)
FRONTEND and BACKEND FIXES run in PARALLEL as two sessions. HOW to work fast + well: decisions.md "WORKING METHOD"
(near the top) — read it first. **Dhruv alone decides (S28-2)**; never defer to anyone else.

## Last session
Session 53 (13 Dec): Phase 12.0 harness, 12.1 dry walk (all 23 Oct events on screen, every §4 figure ✓), 12.2 G1/G2 +
walk fixes + S53-2 text sweep, GL links (his ask) — checked, 4 commits (7b026ba..6786462), pushed; design session started.

## State now — FRONTEND (this folder, branch `Prototype`, migration **v51**; pushed at S53 end, 13 Dec)
- Phases 1–11 committed (9, 11 await his walk). Phase 12: 12.0–12.2 DONE; 12.3 storyline, 12.4 gate, 12.5 TST left.
- Gates S53 end: backend **2,084 / 174**, web **1,030 / 97**, tsc 0/0, vite OK, `npx playwright test` smoke 1 (port 5290/3110).
- S53-1 Home overdue 5,000 accepted · S53-2 no long explainer text (short messages only after an action) · S53-3 walk
  fixes; SERVER text items listed there for the backend (memo names, books' date stamps, bill GST error wording).
- GL / Transaction Detail / List: every Type + amount opens its document (server `openType/openId`, journal-document.ts).
- Untracked, NOT ours to stage without asking: `.claude/launch.json` (bb-api-s53 :3006 + bb-web-s53 :5179), `.claude/skills/*`,
  `context/design/*`, other `plan/*`, `AGENTS.md`, `CLAUDE.local.md`, `orca.yaml`, `tools/`, `.agents/`, `.claude/CLAUDE.md` edits,
  `AppShell.tsx` (line endings), `test-results/`. **NEVER stage `.claude/settings.local.json`.** **NO real DB (S11-16).**

## NEXT STEP — resume here (session 54): PHASE 12.3
1. Brief a Sonnet worker for the October storyline (`web/e2e/story/october.story.ts`) from the plan's "12.3 brief
   notes" section (selectors, ids/roles only) + §4 figures; fold smoke into chapter 1; check it myself. 2. 12.4: add
   `npx playwright test` to the gates (Testing.md). 3. 12.5: his TST checklist. Then S52-2 order: frontend/backend
   merge → mobile/tablet (ask vs S51-10) → his walkthrough.
4. Gaps kept (9): P&L by party/item refused; Cash Flow no columns; pdf-check ignores `display`; BS columns no A = L + E;
   by-month PDF > 12 cols refused; print unchecked on paper; no documentType in exports; doc links proven on Oct only.

## Design session (his ask, S53): bb-brand-design, branch `claude/brand-design-f22c74`, own worktree
Logo kept, L2 halo loader; his OK pending on sign-in lotus, 16 px tab icon, npm install, "documents"; messages before shared files.

## Waiting on him (his calls; list them when he asks)
0. Walks: Phase 9 (Oct figures) and Phase 11 (Home + first run) — deferred. Calls (11): setup chart step; opening
   cash/bank in setup; numbering words; sidebar labels vs titles; no debit-note list; list filters from links. Calls (9):
   presets in "Business overview"; account-type filter. Line grid Q1, Q3–Q5 · S49-2 · S50-12 · S53 left as is (S53-3).
1. Polish: Debit/Credit in post confirm; "Receipt voucher reversal"; combobox. 2. **LATER (S45-6): Gmail SMTP email**;
   customer advances — own slice. 3. 4 stray `.xlsx` in `acceptance/results/files/`: delete on his OK only.

## Corrections that must not be re-inherited
`getTrialBalance` = NET (S10-5) · `salesByItem` does NOT spread header discount/GST · a `SALE` stock row is NOT always
an invoice (S12-6) · cancelled payment = NO statement row · project invoices → project's customer · app numbers every
document (S17-4) · S21-3 on/before opening needs `confirmBeforeOpening` · a note NEVER moves cash (S25-2) · money =
integer paise, never computed in the browser · GST PARKED for MVP (S44-1) · rules never auto-post; reconcile finishes
only at 0 · reconcile Undo marks UNDONE, never reopens · spacing tokens ds-1/2/3/4/6/8 only · CBM project =
`…-Book-Buddha-Prototype-book-buddha` · the audit stamp is in the hash: never back-fill `company_id`.

## Workflow
Gates (`book-buddha/`): `npx tsc --noEmit -p .` · `-p web` · `npx vitest run --root . --dir src` · `npx vitest run --root
. web/src` · `npx vite build` · `npx playwright test`; READ counts, quiet machine. Sonnet workers on disjoint files, own
tests only; I verify all + browser. Restart bb-api-s53 after `npx tsc -p .`. Dev seed credential: `web/e2e/seed-dev.ts`.

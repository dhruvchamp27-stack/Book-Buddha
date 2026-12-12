# HOT — Book Buddha
## STANDING ORDER (S27-1 + S28, 2 Dec)
FRONTEND and BACKEND FIXES run in PARALLEL as two sessions. HOW to work fast + well: decisions.md "WORKING METHOD"
(near the top) — read it first. **Dhruv alone decides (S28-2)**; never defer to anyone else.

## Last session
Session 52 (13 Dec): pushed all S51 work (origin 8490346). **Phase 12 Proof plan approved (S52-1)**: `plan/Frontend -
Phase 12 Proof build plan (13 Dec 2026).md` (06dc34f). Two workers started then STOPPED at his pause (unchecked, see below).

## State now — FRONTEND (this folder, branch `Prototype`, migration **v51**; pushed through 8490346; 06dc34f + docs local)
- Phases 1–11 committed (9, 11 await his walk). Phase 12: plan approved, build started only.
- Gates S51 end: backend **2,078 / 174**, web **1,015 / 96**, tsc 0, vite OK. Oct DB: `web/e2e/seed-october.ts`.
- **Uncommitted, UNCHECKED partial worker output (S52):** 12.0 harness → `playwright.config.ts`, `web/e2e/story/`,
  `vite.config.ts` (proxy port from env), `package.json` (test:story); 12.2 G1/G2 → `screens/opening/api.ts` +
  `MoneyPanel.tsx`. Finish or redo from the plan's briefs; run every "done when" before keeping any of it.
- Untracked, NOT ours to stage without asking: `.claude/launch.json` (S51–52 test servers :3002–3005 / :5175–5178),
  `.claude/skills/*`, `context/design/*`, other `plan/*` files, `AGENTS.md`, `CLAUDE.local.md`, `orca.yaml`, `tools/`, `.agents/`,
  `.claude/CLAUDE.md` edits, `web/src/app/AppShell.tsx` (empty diff). **NEVER stage `.claude/settings.local.json`.** **NO real DB (S11-16).**

## NEXT STEP — resume here (session 53): PHASE 12
1. Re-brief W-HARNESS (12.0) and W-OPEN (12.2 G1 "Receive payment" / G2 "Pay" on Opening balances rows) on the
   partial files above; check each myself. 2. 12.1 my dry walk of October through the screens on a fresh DB (only setup
   began; bb-api-dry :3005 / bb-web-dry :5178) → snag list for him. 3. 12.3 storyline test → 12.4 gate → 12.5 his TST walk.
   **S52-2:** his walkthrough + wanted changes come AFTER the frontend/backend merge and a mobile/tablet version (ask: vs S51-10).
4. Gaps kept (9): P&L by party/item refused; Cash Flow no columns; pdf-check ignores `display`; BS columns no A = L + E;
   by-month PDF > 12 cols refused; print unchecked on paper; no documentType in exports; doc links proven on Oct only.

## Waiting on him (his calls; list them when he asks)
0. Walks: Phase 9 (Oct figures) and Phase 11 (Home + first run) — deferred by him. Calls (11): setup chart step; opening
   cash/bank in setup; numbering words; sidebar labels vs titles; no debit-note list; list filters from links. Calls (9):
   presets in "Business overview"; account-type filter. Agentation toolbar move? Line grid Q1, Q3–Q5 · S49-2 · S50-12.
1. **Phase 7 + bank table acceptance walk** on October HDFC data: NEFT 23,600 matched, UPI 1,180 = 1,000 + 180,
   bank charge 354, reconcile → 0, register ends 71,966. Needs a fresh scratch DB with an OPEN 23,600 invoice.
2. Polish: register memo ISO date; Debit/Credit in post confirm; "Receipt voucher reversal"; combobox. 3. **LATER (S45-6):
   Gmail SMTP email**; customer advances — own slice. 4. 4 stray `.xlsx` in `acceptance/results/files/`: delete on his OK only.

## Corrections that must not be re-inherited
`getTrialBalance` = NET (S10-5) · `salesByItem` does NOT spread header discount/GST · a `SALE` stock row is NOT always
an invoice (S12-6) · cancelled payment = NO statement row · project invoices → project's customer · app numbers every
document (S17-4) · S21-3 on/before opening needs `confirmBeforeOpening` · a note NEVER moves cash (S25-2) · money =
integer paise, never computed in the browser · GST PARKED for MVP (S44-1) · rules never auto-post; reconcile finishes
only at 0 · reconcile Undo marks UNDONE, never reopens · spacing tokens ds-1/2/3/4/6/8 only · CBM project =
`…-Book-Buddha-Prototype-book-buddha` · the audit stamp is in the hash: never back-fill `company_id`.

## Workflow
Gates (`book-buddha/`): `npx tsc --noEmit -p .` · `-p web` · `npx vitest run --root . --dir src` · `npx vitest run --root
. web/src` · `npx vite build`; READ counts, run on a quiet machine. Sonnet workers on disjoint folders, own tests only;
I verify all + browser. Servers: `.claude/launch.json` bb-api-s51 (:3002, Oct DB in S51 scratchpad; `npx tsc -p .` rebuilds
dist, then restart) + bb-web-s51 (:5175). Dev seed credential in `web/e2e/seed-dev.ts`.

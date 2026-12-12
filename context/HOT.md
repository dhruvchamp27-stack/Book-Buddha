# HOT — Book Buddha
## STANDING ORDER (S27-1 + S28, 2 Dec)
FRONTEND and BACKEND FIXES run in PARALLEL as two sessions. HOW to work fast + well: decisions.md "WORKING METHOD"
(near the top) — read it first. **Dhruv alone decides (S28-2)**; never defer to anyone else.

## Last session
Session 51 (12 Dec): **Phase 9 build finished** (2 Sonnet workers, all checked by me on a fresh Oct DB): 9.8b screens
(columns by, compare, % columns, account filters, 9 hub presets) · 9.8b+ PDF follows Customize · 9.8c Save As (v51) ·
TB columns export · ledger document links (CN/PR/refunds open their own doc) · stock reports "As of now" · live-check fix
(saved report no longer changes the plain report's look; wide statements print landscape). 3 commits + docs.

## State now — FRONTEND (this folder, branch `Prototype`, migration **v51**; 05a9ca0, b1d4193, 0836be0 + docs NOT pushed)
- Phases 1–10 committed; Phase 9 built. S51: 05a9ca0 server (`src/**`: export-routes, pdf-report, saved-reports*,
  journal-document.ts, reports-transactions) · b1d4193 screens (`web/src/screens/reports/**`: viewer/choices.ts = ReportChoices
  URL shape, ColumnsTable, SaveControls, hub/SavedReportsCard, ledgerShared rowDocument).
- Gates S51: backend **2,060 / 173**, web **984 / 94**, tsc 0, vite OK. Oct DB: `web/e2e/seed-october.ts` (figures matched).
- Untracked, NOT ours to stage without asking: `.claude/launch.json` (S51 added bb-api-s51 :3002 + bb-web-s51 :5175),
  `.claude/skills/*`, `context/design/*`, other `plan/*` files, `AGENTS.md`, `CLAUDE.local.md`, `orca.yaml`, `tools/`, `.agents/`,
  `.claude/CLAUDE.md` edits, `web/src/app/AppShell.tsx` (empty diff). **NEVER stage `.claude/settings.local.json`.**

## NEXT STEP — resume here (session 52)
1. **His October walk of Phase 9 (9.7)** → on his OK say "Phase 9 done"; he then gives a NEW PLAN (he asked for Phase 11
   + 12 next: 11 = dashboard D6 [rec: 4 tiles + Needs attention + profit card] + first run + whole-app review, needs a
   server dashboard route; 12 = October through the screens in one Playwright test + his TST walk; ask: 12 before 13/14?).
2. Ask: move the dev-only Agentation toolbar (covers "Apply changes"; `app/providers.tsx`) or leave it. Push needs his yes.
3. Gaps kept: P&L columns/filters by customer/supplier/item refused (journal has no party/item); Cash Flow has no columns;
   pdf-check ignores `display`; BS columns no A = L + E line; full-year by-month PDF refused (15 cols > 12 cap, plain msg →
   xlsx); landscape print NOT checked on paper; transaction exports lack documentType; doc resolver proven on Oct kinds
   only. His calls: presets listed in "Business overview"; account-type filter = Income/Expense only; Low Stock empty text. 4. Line grid Q1, Q3–Q5 · S49-2 · "form white" (S50-12).

## Waiting on him
1. **Phase 7 + bank table acceptance walk** on October HDFC data: NEFT 23,600 matched, UPI 1,180 = 1,000 + 180,
   bank charge 354, reconcile → 0, register ends 71,966. Needs a fresh scratch DB with an OPEN 23,600 invoice.
2. Polish: register memo ISO date; Debit/Credit in post confirm; "Receipt voucher reversal"; combobox. 3. **LATER (S45-6): Gmail SMTP email module**; customer advances (QBO unapplied credit) — own slice.
4. 4 stray gitignored `.xlsx` in `acceptance/results/files/` — delete only on his OK. **NO real DB (S11-16).**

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

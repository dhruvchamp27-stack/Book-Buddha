# HOT — Book Buddha
## STANDING ORDER (S27-1 + S28, 2 Dec)
FRONTEND and BACKEND FIXES run in PARALLEL as two sessions. HOW to work fast + well: decisions.md "WORKING METHOD"
(near the top) — read it first. **Dhruv alone decides (S28-2)**; never defer to anyone else.

## Last session
Session 51 (12 Dec): **Phase 9 build finished** (2 Sonnet workers, all checked by me on a fresh Oct DB): 9.8b screens
(columns by, compare, % columns, account filters, 9 hub presets) · 9.8b+ PDF follows Customize · 9.8c Save As (v51) ·
TB columns export · ledger document links (CN/PR/refunds open their own doc) · stock reports "As of now" · live-check fix
(saved report no longer changes the plain report's look; wide statements print landscape). Then **Phase 11 built**
(plan S51-9): 11.0 `GET /dashboard` 0d762f2 · 11.1 Home 008c821 · 11.2 invoice "+ New customer/item" 6492e7c · 11.3 nav review 5ae1ce4.

## State now — FRONTEND (this folder, branch `Prototype`, migration **v51**; 11 S51 commits NOT pushed; origin at 9bd2f1b)
- Phases 1–10 committed; Phase 9 built. S51: 05a9ca0 server (`src/**`: export-routes, pdf-report, saved-reports*,
  journal-document.ts, reports-transactions) · b1d4193 screens (`web/src/screens/reports/**`: viewer/choices.ts = ReportChoices
  URL shape, ColumnsTable, SaveControls, hub/SavedReportsCard, ledgerShared rowDocument).
- Gates S51 end: backend **2,078 / 174**, web **1,014 / 96**, tsc 0, vite OK. Blank first-run DB: bb-api-blank :3003 + bb-web-blank :5176. Oct DB: `web/e2e/seed-october.ts` (figures matched).
- Untracked, NOT ours to stage without asking: `.claude/launch.json` (S51 added bb-api-s51 :3002 + bb-web-s51 :5175),
  `.claude/skills/*`, `context/design/*`, other `plan/*` files, `AGENTS.md`, `CLAUDE.local.md`, `orca.yaml`, `tools/`, `.agents/`,
  `.claude/CLAUDE.md` edits, `web/src/app/AppShell.tsx` (empty diff). **NEVER stage `.claude/settings.local.json`.**

## NEXT STEP — resume here (session 52)
1. **His October walk of Phase 9 (9.7) — deferred by him ("later")** → on his OK say "Phase 9 done". Then his walk of
   Phase 11 (Home figures = reports; first run → first invoice). Then plan Phase 12 (ask: 12 before 13/14?). S51-10: other-
   device invoicing stays Phase 2 after MVP. His calls from 11: setup chart-of-accounts step (codes, GST, Rounding + Round off);
   ask opening cash/bank in setup?; confirm numbering words School/Library/College/Retail/General; sidebar "Payments"/"Supplier
   payments"/"Recurring" vs page titles "Payments received"/"Payments made"/"Recurring invoices"; no debit-note (supplier
   returns) list page; invoice/bill lists can't open on a filter from a link (Home rows go to plain lists).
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

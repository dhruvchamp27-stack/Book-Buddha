# HOT — Book Buddha
## STANDING ORDER (S27-1 + S28, 2 Dec)
FRONTEND and BACKEND FIXES run in PARALLEL as two sessions. HOW to work fast + well: decisions.md "WORKING METHOD"
(near the top) — read it first. **Dhruv alone decides (S28-2)**; never defer to anyone else.

## Last session
Session 50 (12 Dec): Phase 9 Reports planned on QBO (S50-1, AppFolio ignored), approved (S50-2) and built by 12 workers,
all checked: server 9.0b/9.0d (supplier balance detail, drill filter, gross profit, totals routes, 18 exports) · Oct seed
9.0c · hub, viewer, 31 reports, drill-down, Customize panel 9.8a · his fixes S50-3..7 (invoice ⋮ menu, dates take 2026,
switch, green star, top bar like QBO, toolbar icons). Gates green; 7 commits (6382dd4..docs), NOT pushed.

## State now — FRONTEND (this folder, branch `Prototype`, migration **v50**; 14 commits ahead of origin, unpushed)
- Phases 1–10 committed. S50 commits: 6382dd4 P9 server · b280c01 Oct seed · 8ac6ccd P9 screens · fcaa2e0 top bar ·
  e7df4be invoice ⋮ · 19f5c52 dates · docs. Phase 9 files: `src/**` (reports-suppliers.ts,
  report-totals.ts, server/exports/pdf, 2 new tests) · `web/src/screens/reports/**` · `web/src/app/{router,TopBar,Sidebar,
  BusinessSwitcher}` · `screens/invoices/*` · `lib/date-entry`, `ui/date-input` · `ui/icon-motion.css` · `web/e2e/seed-october.ts`.
- Gates S50: backend **2,030 / 170** (clean on rerun), web **915 / 90**, tsc 0 both, vite OK.
- October scratch DB: `…/scratchpad/oct/oct.db` (session 555194112291) via `web/e2e/seed-october.ts`; his 4 figures matched.
- Untracked, NOT ours to stage without asking: `.claude/launch.json`, `.claude/skills/*`, `context/design/*` (S50 added
  §6 to `qbo-review/07`), other `plan/*` files, `AGENTS.md`, `CLAUDE.local.md`, `orca.yaml`, `tools/`, `.agents/`,
  `.claude/CLAUDE.md` edits. **NEVER stage `.claude/settings.local.json`.** Commit and push run separately (hook).

## NEXT STEP — resume here (session 51)
1. ASK before push (14 ahead). 2. **9.8b** server: P&L/BS/TB filters, columns by
   period/party/project/business, compare + % columns, server PDF follows Customize (S50-8: list server gaps first,
   never fake them in the browser) → screens + hub preset variants → **9.8c** Save As. 3. His October walk of Phase 9 on
   the oct DB. 4. Polish: floating button covers the Customize "Apply changes"; ledger credit-note links (server
   distinction). 5. Line grid plan questions (5). 6. S49-2 confirm. 7. Then Phase 11, 13, 12.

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
I verify all + browser. Servers: `.claude/launch.json` bb-api-s46 (:3001, scratch DB; `npx tsc -p .` rebuilds dist,
then restart) + bb-web-s46 (:5174). Dev seed credential in `web/e2e/seed-dev.ts`.

# HOT — Book Buddha
## STANDING ORDER (S27-1 + S28, 2 Dec)
FRONTEND and BACKEND FIXES run in PARALLEL as two sessions. HOW to work fast + well: decisions.md "WORKING METHOD"
(near the top) — read it first. **Dhruv alone decides (S28-2)**; never defer to anyone else.

## Last session
Session 49 (11 Dec): Phase 10 browser-walked + 3 fixes (audit hid 85/109 entries, filter list, accounts table) → grey-green + green menu hover → line errors fit → 4 commits (c6e96a5, 53ffd56, fa8721e, f8a27c7) → bank review one picker "Supplier/Customer" (oldest-first pay, refuse over-payment) + QBO grid + top-bar date pill removed, built + checked, NOT committed. Nothing pushed.

## State now — FRONTEND (this folder, branch `Prototype`, migration **v50**; 7 commits ahead of origin, unpushed)
- Phases 1–8 + 10 committed. S49 commits: c6e96a5 theme · 53ffd56 backend 10.0c + audit fix · fa8721e Phase 10 screens ·
  f8a27c7 line-grid errors.
- **UNCOMMITTED (gates green):** bank party picker — `src/banking/review-queue.ts` (`partySplit`),
  `src/api/review-queue-routes.ts` (GET `/bank-feed/lines/:id/party-split`), `src/api/party-split-routes.test.ts` (new),
  `web/src/screens/banking/review/{api,ReviewTable,row-draft}.ts(x)` + 3 tests · top-bar date pill removed —
  `web/src/app/TopBar.tsx`, `AppShell.test.tsx` · context files + `plan/Frontend - {Bank review party picker, Line grid…,
  Phase 10 …}.md`, master plan row 13.
- Gates S49: backend **1,972 / 168** (clean), web **857 / 82** then touched folders 119/119, tsc 0 both, vite OK.
- Untracked, NOT ours to stage without asking: `.claude/launch.json`, `.claude/skills/*`, `context/design/*`, other
  `plan/*` files, `AGENTS.md`, `CLAUDE.local.md`, `orca.yaml`, `tools/`, `.agents/`, `.claude/CLAUDE.md` edits. **NEVER
  stage `.claude/settings.local.json`.** A hook blocks commit+push chained in one command and `rm` — run them separately.

## NEXT STEP — resume here (session 50)
1. Commit the picker + pill + docs if he has not yet (announced; ASK before push, 7+ ahead). Re-run full web gate once.
2. **Line grid plan** (`plan/Frontend - Line grid, line discount and custom fields (11 Dec 2026).md`): get his answers to
   its 5 questions (net vs Discount Allowed, header discount box, edit custom values after posting, figures, writer).
   No G1–G3 code before that.
3. Confirm **S49-2** (unstamped audit events read as the one company); one-company guard (Decision 6) is NOT built.
4. Unchecked at 1024: Today save, Import step 2, Add account; picker "Pays …" ok-path in tests only. 5. Then Phase 13 polish research (S48-5); Phase 9 waits for AppFolio screenshots (S48-1).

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

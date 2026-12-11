# HOT — Book Buddha
## STANDING ORDER (S27-1 + S28, 2 Dec)
FRONTEND and BACKEND FIXES run in PARALLEL as two sessions. HOW to work fast + well: decisions.md "WORKING METHOD"
(near the top) — read it first. **Dhruv alone decides (S28-2)**; never defer to anyone else.

## Last session
Session 47 (11 Dec): rename committed (S47-1) → UI polish, reload keeps sign-in, cream theme, "Pending" → QBO-style bank review table (A+C, row posts at once) → Lucide icons, one per area, with hover motion (S47-9); all committed AND pushed (HEAD 8fcd8ca = origin).

## State now — FRONTEND (this folder, branch `Prototype`, migration **v48**, GitHub matches the PC)
- Phases 1–7 + S46 rename (v48) committed; S47: 066b2ad · 8e5a008 · 863e5f7 · a0fed9e/a3371dd (S47-8) · 8fcd8ca (S47-9).
- Gates last run (S47): backend **1,918 / 161** (bank work), web **769 / 66**, tsc 0 (root + web), vite OK.
- Icons: `lucide-react` 1.90.0 only in `web/src/ui/icons.tsx`; motion `web/src/ui/icon-motion.css` (reduced motion not
  emulated). Picks: `context/design/Book Buddha icon library references.md` (untracked).
- Untracked, NOT ours to stage without asking: `.claude/launch.json`, `.claude/skills/*`, `context/design/*`, several
  `plan/*` files, `AGENTS.md` (modified), `CLAUDE.local.md`, `orca.yaml`, `tools/`, `.agents/`. **NEVER stage
  `.claude/settings.local.json`.** A hook blocks commit+push chained in one command and `rm` — run them separately.

## NEXT STEP — resume here (session 48): PHASE 8 PROJECTS
Plan: `plan/Frontend - Phase 8 Projects build plan (10 Dec 2026).md` — P8-Q1..Q7 all answered (S46-2/3/4). Order:
1. **8.R3 docs pass** (Haiku): no "fair" meaning the feature left in PRD, app-flow, Design Doc, architecture, database,
   CLAUDE.md. 2. **8.0b backend** (one writer): v49 status + notes, `PATCH /projects/:id` status rules,
   `GET /projects/summary`, `projectId` filter on invoices/bills/expenses lists. 3. **8.1–8.6 screens**: list, new/edit
   panel, project page Overview, Transactions + "Add to project ▾", Details + Files, wiring (sidebar "Projects" is
   still `/soon/projects`). 4. **P8-Q7:** he confirms Pune Book Fair figures by hand (accrual 12,000 − 8,650 = 3,350)
   before 8.3 is accepted.

## Waiting on him
1. **Phase 7 + bank table acceptance walk** on October HDFC data: NEFT 23,600 matched, UPI 1,180 = 1,000 + 180,
   bank charge 354, reconcile → 0, register ends 71,966. Needs a fresh scratch DB with an OPEN 23,600 invoice
   (current scratch: Raman Books INV-001 has only 13,600 outstanding).
2. Polish: register memo ISO date; post confirm says Debit/Credit; "Receipt voucher reversal" wording; combobox for
   long lists; Q-U1 date pill. 3. **LATER (S45-6): Gmail SMTP email module** — do NOT build yet.
4. Other session's servers (ports 3000/5173) run an old API → restart them. 4 stray gitignored `.xlsx` in
   `acceptance/results/files/` — delete only on his OK. **NO real DB (S11-16).**

## Corrections that must not be re-inherited
`getTrialBalance` = NET (S10-5) · `salesByItem` does NOT spread header discount/GST · a `SALE` stock row is NOT always
an invoice (S12-6) · cancelled payment = NO statement row · project invoices → project's customer · app numbers every
document (S17-4) · S21-3 on/before opening needs `confirmBeforeOpening` · a note NEVER moves cash (S25-2) · money =
integer paise, never computed in the browser · GST PARKED for MVP (S44-1) · rules never auto-post; reconcile finishes
only at 0 · `/bank-accounts` lists only BANK-role accounts · reconcile Undo marks UNDONE, never reopens · spacing
tokens ds-1/2/3/4/6/8 only · CBM project = `…-Book-Buddha-Prototype-book-buddha`.

## Workflow
Gates (`book-buddha/`): `npx tsc --noEmit -p .` · `-p web` · `npx vitest run --root . --dir src` · `npx vitest run --root
. web/src` · `npx vite build`; READ counts. Red ACCEPTANCE = STOP. ONE writer in repository.ts/server.ts. Sonnet
workers on disjoint folders; I verify all myself + browser 1280/1024 (dev seed credential in `web/e2e/seed-dev.ts`;
sign in again if the session timed out). Servers: `.claude/launch.json` bb-api-s46 (:3001, scratch v48 DB; `npx tsc`
rebuilds dist, then restart) + bb-web-s46 (:5174).

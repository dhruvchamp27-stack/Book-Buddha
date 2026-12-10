# HOT — Book Buddha
## STANDING ORDER (S27-1 + S28, 2 Dec)
FRONTEND and BACKEND FIXES run in PARALLEL as two sessions. HOW to work fast + well: decisions.md "WORKING METHOD"
(near the top) — read it first. **Dhruv alone decides (S28-2)**; never defer to anyone else.

## Last session
Session 45 (10 Dec): QBO banking study → Phase 7 plan approved → Phase 7 Bank BUILT (7.0b/7.0c/7.1–7.9 incl. v47 files on vouchers/transfers); his hand acceptance still open.

## State now — FRONTEND (this folder, branch `Prototype`, migration **v47**)
- Phases 1–6 committed. **Phase 7 Bank built** — plan `plan/Frontend - Phase 7 Bank build plan (10 Dec 2026).md`:
  bank accounts home + add/edit form, register (party/number/links), statement import, review queue (inline row,
  Split / Find other matches with the server difference), bank rules, reconcile (equation header, finish at 0, report,
  undo), transfers + receipt/payment vouchers (live server total), Files on voucher/transfer views.
- **v47 = attachments on VOUCHER + INTERNAL_TRANSFER** (table rebuild; number chosen by him, S45-5; v43–v46 stay reserved).
- Gates S45 (me): backend **1,901 / 160**, web **696 / 59**, tsc 0 (root + web), vite OK. Browser 1280 + 1024 checked.
- **Unpushed:** every commit since 489b228 (S45) — ask before any push.
Untracked, NOT ours to stage without asking: `.claude/launch.json`, `.claude/skills/*`, `context/design/*` (except
qbo-review if he OKs), several `plan/*` files, `AGENTS.md` (modified). **NEVER stage `.claude/settings.local.json`.**

## NEXT STEP — resume here (session 46)
1. **His acceptance walk of Phase 7** on October HDFC data (plan's 7.x "Done when"): NEFT 23,600 matched to its invoice,
   UPI 1,180 = Printing 1,000 + GST 180 (PV-001), reconcile −354 until the bank charge is posted → 0, November
   beginning 84,066, register ends 71,966. Needs a fresh scratch DB with a 23,600 invoice (S45 scratch had none).
2. Ask: push the S45 commits to `origin/Prototype` (only S45's are unpushed: 489b228 onward).
3. Polish noted, not done: register memo shows ISO date "2025-10-01" from server text; the review queue's post
   confirm shows Debit/Credit words (ask him).
4. Then: slice 3 non-GST parts (S44-1/S44-3) or the next roadmap Phase — his call.

## Waiting on him
1. Phase 7 acceptance · push OK · Debit/Credit wording in the post confirm.
2. **LATER task (S45-6): Gmail SMTP email module** (his paste, "we'll deal with it later") — do NOT build yet.
3. S42-3 calls · review A decisions · 4.0 dialog wording (S41-5) · N-4/N-6/N-7 backend · numbering codes ≤ 16 chars ·
   **NO real DB (S11-16)** · customer/supplier page layout · S40-5 · AppFolio study for report screens (S45-2).

## Corrections that must not be re-inherited
`getTrialBalance` = NET (S10-5) · `salesByItem` does NOT spread header discount/GST · a `SALE` stock row is NOT always
an invoice (S12-6) · cancelled payment = NO statement row · fair invoices → host customer · app numbers every document
(S17-4) · S21-3 on/before opening needs `confirmBeforeOpening` · a note NEVER moves cash (S25-2) · money = integer
paise, never computed in the browser · GST PARKED for MVP (S44-1) · rules never auto-post; reconcile finishes only at 0.
**S45:** `/bank-accounts` lists only BANK-role accounts (incl. OD/CC) · reconcile Undo marks UNDONE, never reopens ·
spacing tokens are ds-1/2/3/4/6/8 only (ds-5 silently = no gap) · CBM project = `…-Book-Buddha-Prototype-book-buddha`.

## Workflow
Gates (`book-buddha/`): `npx tsc --noEmit -p .` · `-p web` · `npx vitest run --root . --dir src` · `npx vitest run --root
. web/src` · `npx vite build`; READ counts. Red ACCEPTANCE = STOP. ONE writer in repository.ts/server.ts. Sonnet
workers on disjoint folders; I verify all myself + browser 1280/1024 (reload signs out; dev seed credential in
`web/e2e/seed-dev.ts`). Local servers: `.claude/launch.json` bb-api-s45 (needs `npx tsc` to rebuild dist) + bb-web.

# HOT — Book Buddha
## STANDING ORDER (S27-1 + S28, 2 Dec)
FRONTEND and BACKEND FIXES run in PARALLEL as two sessions. HOW to work fast + well: decisions.md "WORKING METHOD"
(near the top) — read it first. **Dhruv alone decides (S28-2)**; never defer to anyone else.

## Last session
Session 56 (14 Dec): magazine fix wave 2ce6934 checked by me (all gates + scoped re-review Approved); B-1 SKIPPED (his call,
drafts still on disk). V1 brainstorm (S55-10 + S56-2 manual JEs): recon done for all 4; JE spec drafted (plan/Spec - Manual
journal entries); item 1 waits on his answer (where is the PC during a fair?). He reviews later; nothing built.

## State now — FRONTEND (this folder, branch `Prototype`, migration **v52**; pushed at S55 end, origin 4a543ac)
- Phases 1–11 committed (9, 11 await his walk). Phase 12: 12.0–12.2 DONE; 12.3 storyline, 12.4 gate, 12.5 TST left.
- Gates S55 end: backend **2,216 / 183**, web **1,092 / 99** (1 known red AuthGate.test.tsx:276 = design drafts, B-1), tsc 0/0, vite OK.
- S53-1 Home overdue 5,000 accepted · S53-2 no long explainer text (short messages only after an action) · S53-3 walk
  fixes; SERVER text items listed there for the backend (memo names, books' date stamps, bill GST error wording).
- GL / Transaction Detail / List: every Type + amount opens its document (server `openType/openId`, journal-document.ts).
- Untracked, NOT ours to stage without asking: `.claude/launch.json` (bb-api-s53 :3006 + bb-web-s53 :5179), `.claude/skills/*`,
  `context/design/*`, other `plan/*`, `AGENTS.md`, `CLAUDE.local.md`, `orca.yaml`, `tools/`, `.agents/`, `.claude/CLAUDE.md` edits,
  `AppShell.tsx` (line endings), `test-results/`. **NEVER stage `.claude/settings.local.json`.** **NO real DB (S11-16).**

## STANDING ORDER S54-1 as revised by S54-2 — EVERY session (decisions.md). NO MERGE: `Prototype` = the one MVP line
(1) clean-up ✓ · (2) 12.3 October storyline (`web/e2e/story/october.story.ts`, plan's "12.3 brief notes", Sonnet worker,
I check) + 12.4 playwright in gates · (3) old folder read ✓, S35 rulings + stock plan carried in ✓ · (4) tidy uncommitted
files + bring the design branch's sign-in in once he approves it · (5) invoice-list speed at 5,000 · (6) gaps 4, 5, 9 ·
(7) SMTP OTP recovery (S37-2) · (8) e2e with him → ship to `main` when he says (hard rule 3 + hooks change first, his OK).
Gaps 1, 2, 3, 6, 8 + per-business stock (S35-1) = his call; 7 paper print = his hand check. Then 12.5, mobile/tablet.

## Design session (his ask, S53): bb-brand-design, branch `claude/brand-design-f22c74`, own worktree
Logo kept, L2 halo loader; his OK pending on sign-in lotus, 16 px tab icon, npm install, "documents"; messages before shared files.

## Waiting on him (his calls; list them when he asks)
0. Walks: Phase 9 (Oct figures) and Phase 11 (Home + first run) — deferred. Calls (11): setup chart step; opening
   cash/bank in setup; numbering words; sidebar labels vs titles; no debit-note list; list filters from links. Calls (9):
   presets in "Business overview"; account-type filter. Line grid Q1, Q3–Q5 · S49-2 · S50-12 · S53 left as is (S53-3).
1. Polish: Debit/Credit in post confirm; "Receipt voucher reversal"; combobox. 2. **LATER (S45-6): Gmail SMTP email**;
   customer advances — own slice. (SMTP OTP recovery is now S54-1 step 7.)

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

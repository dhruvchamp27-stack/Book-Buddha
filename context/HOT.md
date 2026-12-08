# HOT — Book Buddha
## STANDING ORDER (S27-1 + S28, 2 Dec)
FRONTEND and BACKEND FIXES run in PARALLEL as two sessions. HOW to work fast + well: decisions.md "WORKING METHOD"
(near the top) — read it first. **Dhruv alone decides (S28-2)**; never defer to anyone else.

## Last session
Session 42 (8 Dec, FRONTEND): "complete whole of Phase 4 and 5" (S42-1/2). Phase 4 (4.1–4.7) + Phase 5 slices 5.1–5.5
built, checked, committed (eef8fe2..8d5600a) and PUSHED. 5.6 blocked. Orchestrator calls: S42-3. PAUSED (S42-4).

## State now — FRONTEND (this folder, branch `Prototype`)
Phases 1–4 + 5.1–5.5 built. Gates 8 Dec: tsc 0 (root + web) · **2,340 / 198** · vite OK; browser figures matched
(Testing.md S42 row). Pushed to origin/Prototype on his yes (8 Dec).
Read-only backend routes now live in `book-buddha/src/api/document-read-routes.ts` (S42-2a, no migration).
Untracked, NOT ours to stage without asking: `.claude/launch.json` (S42 added config `bb-api-fresh`, scratch DB),
`.claude/skills/impeccable/`, `.claude/skills/unslop/`, `context/design/*` (UI track), `plan/Architecture review … (5 Dec
2026).md`. **NEVER stage `.claude/settings.local.json`.**

## State now — BACKEND (other folder, per S28 notes; NOT re-checked in S41)
Branch `autonomous/book-buddha-finish`, migration v42, gates 1 Dec 1,726 / 142. 39 commits not pushed; c730051 hooks
fix would be dropped by `merge -s ours` — re-apply only on his yes. A2/A3 slice 2 uncommitted; slice 3 plan waits (S26-12).

## NEXT STEP — resume here (session 43)
1. **S42-4 his words: "pause … I'll resume in new session with this slice 3 walkthrough ONLY".** Next session = walk him
   through `plan/A2-A3 Slice 3 - Party-level notes and discounts build plan (1 Dec 2026).md` (Q1, Q2, 13 calls) — nothing else.
   It unblocks 5.6. Later: his hand review of Phase 4+5 + S42-3; N-4/N-6 need a backend session. All S42 work pushed.
2. Plan: `plan/Frontend - Phase 4 and 5 build plan (8 Dec 2026).md`; review A fixes still wait for him (S41-4).

## Waiting on him — full list: decisions.md "OPEN QUESTIONS FOR DHRUV" + plan B Q1–Q26
1. S42-3 calls · review A decisions · 4.0 dialog wording (S41-5) · N-4/N-6/N-7 backend (N-1, B-3 done here, S42-2).
2. S28 reviews · A2/A3 slice 1+2 review · slice 3 plan + Q1/Q2 · backend push + hooks fix · flags S26-11, S26-10.
3. Review page one-"Agree"-per-card bug (unverified) · Batch A detail page unfinished · RC-6 deferred · journals by hand
   parked · **NO real DB (S11-16)** · **PENDING (S37-2) email OTP recovery over SMTP** (paused; needs a backend session).
4. Fair hidden at 1440 in "All businesses" OK? · "Rounding" vs "Round off"? · fonts timing · numbering codes
   School/Library/College/Retail/General? · customer/supplier record page layout · S40-5 which screens drop the top bar.

## Corrections that must not be re-inherited
`getTrialBalance` = NET (S10-5) · `salesByItem` does NOT spread header discount/GST · a `SALE` stock row is NOT always
an invoice (S12-6) · cancelled payment = NO statement row · NO restore route until MB-15 · fair invoices → host customer ·
app numbers every document (S17-4) · S21-3 on/before opening needs `confirmBeforeOpening` · S21-2 NO suggested refund
account · line ids INTEGER · bill discount lives in lot costs · a note NEVER moves cash (S25-2) · closing = Receivables −
Customer Credits · C3 OK · THREE gates (Playwright 4th from frontend Phase 0) · invoice lines have NO line discount /
terms / place of supply (server.ts:42-48) · money = integer paise, never computed in the browser (totals from backend).

## Workflow
Gates from `book-buddha/`: `npx tsc --noEmit -p .` · `-p web` · `npx vitest run --root .` · `npx vite build`; READ counts.
ACCEPTANCE red = STOP. ONE writer in repository.ts/server.ts; orchestrator owns migrations. Sonnet workers only (S41-2),
disjoint files; I verify every result myself + in browser at 1280/1024. Backend CBM `C-Users-Admin-Desktop-Book-Buddha-book-buddha`.
Browser: a reload signs out — navigate by clicking. `git commit -F <file>`; stage by explicit path only.

# HOT — Book Buddha
## STANDING ORDER (S27-1 + S28, 2 Dec)
FRONTEND and BACKEND FIXES run in PARALLEL as two sessions. HOW to work fast + well: decisions.md "WORKING METHOD"
(near the top) — read it first. **Dhruv alone decides (S28-2)**; never defer to anyone else.

## Last session
Session 41 (8 Dec, FRONTEND): sidebar/tooltips/side-panel/money-box redesign built (S41-1/3); full UI review A + plan B
+ Phase 4–5 build plan written (S41-4); Phase 4 slice 4.0 shared pieces built + committed (797599f); pushed; PAUSED (S41-6).

## State now — FRONTEND (this folder, branch `Prototype`)
Phases 1–3 built; S41 redesign + slice 4.0 committed and pushed to origin/Prototype. Gates 8 Dec: tsc 0 (root + web) ·
**2,187 / 186** · vite OK. Built-screen fixes from review A wait for HIS review (S41-4: "I'll have an eye on it").
Untracked, NOT ours to stage without asking: `.claude/launch.json`, `.claude/skills/impeccable/`, `.claude/skills/unslop/`,
`context/design/*` (UI track), `plan/Architecture review … (5 Dec 2026).md`. **NEVER stage `.claude/settings.local.json`.**

## State now — BACKEND (other folder, per S28 notes; NOT re-checked in S41)
Branch `autonomous/book-buddha-finish`, migration v42, gates 1 Dec 1,726 / 142. 39 commits not pushed; c730051 hooks
fix would be dropped by `merge -s ours` — re-apply only on his yes. A2/A3 slice 2 uncommitted; slice 3 plan waits (S26-12).

## NEXT STEP — resume here (session 42)
1. **He said (S41-6): "we'll resume with phase 5 later."** Phase 4 is NOT finished: only 4.0 is built; 4.1 invoice editor
   → 4.2 view → 4.3–4.6 → 4.7 remain. Phase 5's 5.1 opens from the invoice view (4.2). **First ask him in ONE line:**
   "Phase 5 now (receive payment from the list row / customer page first), or finish Phase 4 then 5?" Do not assume.
2. Plan: `plan/Frontend - Phase 4 and 5 build plan (8 Dec 2026).md`; blueprints + Q's: `plan/UI plan B …`; his review:
   `plan/UI review A …` (76 gaps). 4.7 + the 5.1 customer-panel button HELD until he reviews A. 4.0 pieces: Progress.md.

## Waiting on him — full list: decisions.md "OPEN QUESTIONS FOR DHRUV" + plan B Q1–Q26
1. **Plan B Q1** add totals route N-1 (editor shows no figures until it exists) · **Q2** where list amounts B-2/B-3 live ·
   **which backend folder** gets N-1, B-3, B-19, N-7, N-4 · review A decisions · 4.0 dialog wording (my words, S41-5).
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

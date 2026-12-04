# HOT — Book Buddha
## STANDING ORDER (S27-1, S28, S32-8)
Backend fixes on `autonomous/book-buddha-finish` (THIS folder); frontend on `Prototype`; later `mvp` = both combined +
full end-to-end test; then main → installable app. No branch retired. **Dhruv alone decides (S28-2).** HOW to work:
decisions.md "WORKING METHOD". One small step at a time; he asked for steps ONE BY ONE, not all at once.

## Last session — S32 (4 Dec): review rulings S32-1..9; backend stage 1 built + verified + committed; PUSHED autonomous + Prototype (both ca20479).

## State now
- Branch `autonomous/book-buddha-finish` = GitHub (ca20479). `Prototype` fast-forwarded to the same commit and pushed.
  Migration **v42**. Gates 4 Dec: tsc 0 · **1,831 / 155 files** · vite OK · acceptance 89/89.
- Stage 1 commits: 2a8f424 amount in words · d0b790a backend fixes (DEF-1/2/5–9, BF-6, P5, P9, F1/F2, E2, D3) ·
  d5d9385 acceptance re-run + slice 4 plan · 6d1755d merge `-s ours` of origin's 4 S18 commits · ca20479 hooks fix (c730051).
- Left out on purpose: `.claude/settings.local.json` (NEVER stage) · skill folders (S32-1) · `.playwright-mcp/`.

## Frontend folder = `C:\Users\Admin\Desktop\Book-Buddha-Prototype` (dashes!) — a SEPARATE CLONE, syncs only via GitHub
- On `Prototype` at 8e84333: **2 unpushed commits (15 Nov) + 19 unsaved changes** (UI design work 15–28 Nov). NOT touched.
- **Dhruv is reviewing** `plan/Review - Prototype folder design work (4 Dec 2026).md` (KEEP/DROP per row + 5 look
  questions: colour, fonts, dark mode, icons, row height; and UI-15 vs pilot-first). Main finding: that folder's UI-4..18
  say green+cream / Schibsted+Nunito / no dark mode = decided; main S19-1 says palette+fonts by eye, Lucide, dark values ready.
- Writing in that folder needs his explicit OK each time (outside this repo).

## NEXT STEP — resume here (session 33)
1. Take his review answers → record as S33-n in decisions.md (renumber kept UI-n; S20-1 id is taken in main).
2. In Book-Buddha-Prototype (on his OK): commit ONLY his KEEP rows by exact path (no PNGs, no skill folders) → `git fetch`
   → `git merge origin/Prototype` (NOT pull on dirty tree; no stash/reset; `merge --abort` = safe exit). Expect conflicts:
   HOT.md, decisions.md, todos.md (deleted in main b81cdcf), design-system.md, DESIGN.md, App.tsx (424 vs 769 lines).
   Show each conflict to him. Then npm install (ASK first) → gates → push on his yes.
3. Then write the two-folder routine into CLAUDE.md (ask) and split HOT/Progress into Backend/Frontend blocks (ask).
4. BACKEND stage 2 (next repo writer): DEF-6 summary + `/reports/inventory-valuation` asAtDate · DEF-3 + P4 · DEF-4 ·
   BF-10 · BF-9. Then stage 3 (slice 3 + BF-3/5/4), stage 4 (slice 4), stage 5 (110-card run + report). ~9–12 h left.
5. Frontend G2–G7 + FE-1 answers still owed (G1 answered by S32-8: Prototype).

## Small open items (backend)
FY-1 no-reason reopen is refused with generic "Request validation failed." (`src/api/error-envelope.ts:33`; 2 tests pin it)
→ make it plain English. ISO dates left in banking/import messages; paise in 2 internal-fault messages. 11 bare test apps
still use own error handler. P3 Rent account: ask after slice 3 (needs a migration slot).

## Corrections that must not be re-inherited
`getTrialBalance` = NET (S10-5) · `salesByItem` does NOT spread header discount/GST · a `SALE` stock row is NOT always an
invoice (S12-6) · cancelled payment = NO statement row · NO restore route until MB-15 · fair invoices → host customer ·
S21-3 everything posts, on/before opening needs `confirmBeforeOpening` · a note NEVER moves cash (S25-2) · closing =
Receivables − Customer Credits · acceptance harness RECORDS only: compare figures yourself.

## Workflow
Gates from `book-buddha/`: `npx tsc --noEmit -p .` · `npx vitest run --root .` · `npx vite build`; READ counts.
ACCEPTANCE red = STOP. ONE writer in repository.ts/server.ts; orchestrator owns migrations; `git commit -F <file>`.
Always `git fetch` at session start (S32-9 lesson). CBM `C-Users-Admin-Desktop-Book-Buddha-book-buddha`.
LF: repository/reports-customers/tests · CRLF: server.ts, export-routes, errors, audit-log, reconciliation, review-queue.

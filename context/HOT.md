# HOT — Book Buddha
## STANDING ORDER (S27-1, S28, S32-8, S33-9)
Backend on `autonomous/book-buddha-finish` (THIS folder); frontend on `Prototype`. The two run PARALLEL and are NEVER merged
into each other; context files kept at the same level BY HAND; they meet only at `mvp` (both combined + e2e) → main.
**Dhruv alone decides (S28-2).** One small step at a time, ONE BY ONE. HOW: decisions.md "WORKING METHOD".

## Last session — S33 (4 Dec): Prototype review answered (S33-1..10, committed 9ae7993); 7 Prototype-folder files backed up + reset; merge of origin/Prototype STARTED there, 3 conflicts open (a hook blocked resolving).

## State now
- Backend folder: `autonomous` 2 commits ahead of GitHub (0073620 S32 end, 9ae7993 S33 rulings) + this session-end
  commit — NOT pushed. Gates unchanged since 4 Dec: tsc 0 · 1,831/155 · vite OK · 89/89 · v42.
- Backup (uncommitted, keep): `plan/backups/S33-prototype-unsaved/` = 7 files + `unsaved-changes.patch` (checked).
- Never stage: `.claude/settings.local.json` · skill folders · `.playwright-mcp/` · `plan/backups/`.

## Frontend folder `C:\Users\Admin\Desktop\Book-Buddha-Prototype` (dashes) — added to the session as a working folder
- **MID-MERGE** of origin/Prototype (ca20479) into local 8e84333, NOT committed. Unmerged: context/HOT.md,
  context/decisions.md, context/todos.md. The rest is staged. `index.html` keeps its 2 logo lines (unstaged). 121 untracked
  (logo SVGs, design notes, QBO notes/PNGs, skill folders) untouched. Safe exit: `git merge --abort`.
- My resolve command was HARD-BLOCKED by `config/harness.config.json` → Dhruv runs it by hand (do not work around it):
  `checkout --theirs -- context/HOT.md context/decisions.md` · `add` those two · `rm -- context/todos.md` (S33-2).
- Its git fetch is refused for subagents by the permission check; the main session's fetch worked.

## NEXT STEP — resume here (session 34)
1. Ask Dhruv: did he run the 3 resolve commands (or abort)? Verify: no unmerged; HOT/decisions = ca20479 blobs.
2. Show him the result → commit the merge in the Prototype folder (announce; ask before any push).
3. Fold in his KEEP rows (S33-3/4): re-add the logo lines to the new 769-line App.tsx + styles.css; commit
   logo SVGs + index.html; Create-menu note (S33-8) and icon licence table; useful bits of A2/A4/A5/A9a into
   `frontend-report/` QBO + 02-components; 4 live todos (icon set, font files incl. ₹, logo brief, QBO terms warning).
   NOT kept: UI-BUILD-GUIDE, proposed-hook, design-system note, skill folders, PNGs.
4. Bring the Prototype branch's context files to the same level as here (S33-9: S32 end + S33 rulings), by hand.
5. Push both branches — ask first. Then npm install there (ASK) → gates.
6. Look (colour, fonts, dark mode, icons, row height, shadows) WAITS for his Claude Design share (S33-5); then a pilot
   screen (S33-6). BACKEND stage 2: DEF-6 summary + asAtDate · DEF-3+P4 · DEF-4 · BF-10 · BF-9; then stages 3–5.

## Small open items (backend)
FY-1 no-reason reopen → generic "Request validation failed." (`src/api/error-envelope.ts:33`) → plain English. ISO dates
in banking/import messages; paise in 2 fault messages. 11 bare test apps own error handler. P3 Rent account after slice 3.

## Corrections that must not be re-inherited
`getTrialBalance` = NET (S10-5) · `salesByItem` does NOT spread header discount/GST · a `SALE` stock row is NOT always an
invoice (S12-6) · cancelled payment = NO statement row · NO restore route until MB-15 · fair invoices → host customer ·
S21-3 everything posts, on/before opening needs `confirmBeforeOpening` · a note NEVER moves cash (S25-2) · closing =
Receivables − Customer Credits · acceptance harness RECORDS only: compare figures yourself.

## Workflow
Gates from `book-buddha/`: `npx tsc --noEmit -p .` · `npx vitest run --root .` · `npx vite build`; READ counts.
ACCEPTANCE red = STOP. ONE writer in repository.ts/server.ts; orchestrator owns migrations; `git commit -F <file>`.
`git fetch` at session start (S32-9). CBM `C-Users-Admin-Desktop-Book-Buddha-book-buddha`. Line-ending quirk (S33): a
file restored on Windows can still show "M"; if `git hash-object` = HEAD blob, `git add` that path clears it.

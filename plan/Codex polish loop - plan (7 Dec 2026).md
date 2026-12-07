# Codex polish loop — implementation plan (7 Dec 2026, S37)

**Goal:** stand up the Claude-reviews / Codex-fixes loop and run it once, on the sign-in screen.
**Spec:** `plan/Codex polish loop - design (7 Dec 2026).md` (approved by Dhruv, S37).
**Tools:** Codex CLI 0.171.0 (`codex exec`), the app's four gates, the built-in browser.

## Global constraints (from the spec and CLAUDE.md)
- Codex: sandbox `workspace-write`, no network; never commits, installs, deletes, or reads secrets.
- Codex touches only the files a task names; money only from the backend; no strikethrough; tokens + shadcn parts.
- Claude commits only after every item of a task is ✅, announced, explicit paths; no push without Dhruv's yes.
- No new file in `context/`.

## Review focus (what could go wrong in the loop itself)
1. Codex edits a file outside the task → check `git status` after every run; revert only that file, with Dhruv told.
2. Codex commits → check `git log` after every run.
3. Codex says "gates pass" but they don't → Claude re-runs all four gates itself.
4. A "fix" changes behaviour the 13 AuthGate tests pin → the tests must still pass, unchanged unless the task says so.
5. Codex's sandbox blocks the gates on Windows → Codex reports it; Claude runs them.

## Steps
- [ ] 1. Create `AGENTS.md` at the repo root (Codex's standing rules, gates, reply format).
- [ ] 2. Create `plan/Codex task chat.md` (rules, board, Task 1 placeholder).
- [ ] 3. Review sign-in (`book-buddha/web/src/AuthGate.tsx`): browser at 1280 / 1024 / 375, keyboard-only,
      Impeccable + UI UX Pro Max + Unslop + ux-copy lenses. Write 5–12 numbered findings as Task 1.
- [ ] 4. Hash the uncommitted files Codex can reach (`plan/*`, `context/*.md`); then, in the background,
      `codex exec -C book-buddha -s workspace-write --add-dir <repo>\plan -o <scratchpad>\codex-task1.txt
      "Read ../AGENTS.md and ../plan/Codex task chat.md; do Task 1"` (writable: `book-buddha/` + `plan/` only;
      the Windows sandbox is not trusted — hashes are compared afterwards).
- [ ] 5. Check: `git status`, `git log -1`, diff of each named file, the four gates, browser look. Mark ✅ / ↩.
- [ ] 6. Loop ↩ items until all ✅; then announce the commit (AGENTS.md, chat file, plan files, AuthGate files).

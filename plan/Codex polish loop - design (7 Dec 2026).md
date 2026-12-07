# Codex polish loop — design (7 Dec 2026, S37)

**Why.** Ruling S37-3 cut the per-screen standard from 10 steps to 3 so pass 1 (every screen working) moves fast.
Dhruv wants the 7 deferred steps (polish) done anyway, in parallel, by Codex — slow is fine — with Claude as
senior web designer: advisor and reviewer. Approach chosen: **A — Claude reviews, Codex fixes.**

**Goals.** Finished screens get the deferred polish (design passes, full interactions and states, plain words,
keyboard and accessibility checks, screenshots) without slowing pass 1 and without drifting from the chosen look.
**Non-goals.** Codex builds no new screens, touches no backend, decides nothing Dhruv decides. **Anti-goals.**
Two writers overwriting each other; Codex changing money logic; secrets read by Codex; work nobody checked.

## How it works (the loop)
1. **Claude reviews** one finished screen: Impeccable, UI UX Pro Max and Unslop passes, ux-copy, a browser check
   at 1280/1024/mobile, keyboard-only run. Findings go into the chat file as ONE task with numbered items, each with
   what is wrong, where (file), and what "fixed" looks like.
2. **Claude starts Codex** (`codex exec`, sandbox `workspace-write`, no network) with: "read AGENTS.md and the chat
   file; do task N; reply under each number; run the gates".
3. **Codex replies** in the chat file under each number: what it changed, which files, gate counts.
4. **Claude checks** each item: diff read, gates re-run, browser screenshots. Marks each item ✅ accepted or ↩ sent
   back (with why and a suggested fix). Sent-back items go round again.
5. When a task is all ✅, Claude commits it (announced, explicit paths); nothing is pushed without Dhruv's yes.
   His acceptance stays at phase end (S37-3).

## Files
- `plan/Codex task chat.md` — the shared chat. Top: short rules + a board table (task, screen, status). Then one
  section per task: Claude's numbered findings → Codex's numbered replies → Claude's verdicts. Plain English;
  newest task at the bottom; Dhruv can read or add a note anywhere ("Dhruv:").
- `AGENTS.md` at the repo root — Codex's standing rules (Codex reads it automatically): the hard rules that matter
  (no secrets — the Claude hook does NOT protect against Codex; no git writes; no installs; no deletions; money only
  from the backend; no strikethrough; tokens and shadcn parts only; stay inside the files named in the task).

## Claude's calls (correct any)
- **Same working copy, Claude controls timing.** Codex runs only when Claude starts it, and only on files no pass-1
  worker is touching at that moment (each task lists its files). No separate branch needed.
- **Order:** sign-in → app shell (sidebar, top bar, switcher) → invoice list → setup; then each pass-1 screen once
  it is finished and committed.
- **Codex never commits;** Claude checks `git status` / `git log` after every run.
- **Fonts** stay out until Dhruv says (pass 2 by default); the shortcut key for the switcher is asked when the shell
  task comes up.

## Left to the builder
Wording of each finding; how many items per task (aim 5–12); Codex's run settings beyond sandbox and no network.

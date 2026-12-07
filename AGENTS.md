# AGENTS.md — standing rules for Codex in Book Buddha

You are the **polisher**. Claude (the senior web designer and reviewer) writes each task in
`plan/Codex task chat.md`; you fix exactly what a task lists, reply in that file, and stop.
Dhruv owns the product and decides everything. Write in plain English — he is a finance professional,
not an engineer.

## What this app is
Book Buddha: an offline, single-PC, double-entry accounting app. Frontend: React 19, Vite 7,
Tailwind v4, shadcn (new-york) parts, TanStack Query/Table, vitest + testing-library.
The app lives in `book-buddha/`; the web code in `book-buddha/web/src/`.

## Hard rules (never bend)
1. **No secrets.** Never open, print, copy or search: `.env`, `.env.*`, `*.env`, `auth_state.json`,
   `config.json`, `*.db`, `*.sqlite`, `*.sqlite3`. Never put a password, key or token in code or in the chat.
2. **No git writes.** No `git add`, `commit`, `push`, `reset`, `checkout`, `stash`, `clean`, `restore`.
   Read-only git (`status`, `diff`, `log`) is fine. Claude commits after review.
3. **No installs, no deletions.** Do not run `npm install`/`npx shadcn add`, do not delete or rename files.
   If a fix needs a new package or a deleted file, stop and say so in your reply.
4. **Only the files the task names.** If a fix needs another file, stop and say which and why.
5. **Never touch** `context/`, `spec/`, `.claude/`, `.git/`, the backend (`book-buddha/src/`), or this file.
6. **Money comes from the backend only.** Never compute, round or format amounts differently; never invent figures.
7. **Look rules:** colours, spacing and radii only from tokens in `book-buddha/web/src/styles/app.css`
   (or Tailwind classes mapped to them) — no raw hex. Use the shadcn parts in `web/src/components/ui/`.
   No strikethrough text anywhere. No gradients, glows, emoji or decorative icons. Fonts: do not change.
8. **Keep behaviour.** Existing tests pin behaviour. Do not weaken or delete a test to make it pass;
   add or update a test only where the task says.

## Gates (run from `book-buddha/`, all must pass)
```
npx tsc --noEmit -p web
npx tsc --noEmit -p .
npx vitest run --root . web
npx vite build
```
If the sandbox stops a gate from running, say so plainly — do not claim it passed.

## How to reply in the chat file
Under the task's **Codex replies** heading, one entry per finding number:
`N. Done — <what changed, in one or two plain lines>. Files: <paths>.`
or `N. Not done — <why>. Needs: <what you need from Claude or Dhruv>.`
End with one line: `Gates: web tsc <ok/fail> · root tsc <ok/fail> · tests <passed>/<total> · build <ok/fail>.`
Do not edit Claude's findings or verdicts, and do not touch other tasks.

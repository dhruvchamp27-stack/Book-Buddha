# HOT — Book Buddha
## STANDING ORDER (S27-1, S28, S32-8, S33-9)
Backend on `autonomous/book-buddha-finish` (THIS folder); frontend on `Prototype`. The two run PARALLEL and are NEVER merged
into each other; context files kept at the same level BY HAND; they meet only at `mvp` (both combined + e2e) → main.
**Dhruv alone decides (S28-2).** One small step at a time, ONE BY ONE. HOW: decisions.md "WORKING METHOD".
**VERY IMPORTANT (S34-7): follow `plan/ROADMAP - Frontend to MVP (5 Dec 2026).md` every session — 118 screens, in order.**
Per screen (S34-8): backend → QBO test drive → generic norms → plan → build. Look rules S34-9/10: light type (no 700 body),
fluid at ANY size, text fits its box, NO strikethrough anywhere, cube-motion for resize/spacing. He reviews the BUILT UI (S34-6).

## Last session — S34 (5 Dec): merge done; roadmap (GPT-6 checked) + S34-1..10; backend B1/B2 + 33x speed-up; pilot Tasks 1–3 + dev seed built; first preview shown — he asked for lighter type, fluid layout, no strikethrough.

## State now (checked S35, 5 Dec) — backend S34 work COMMITTED + PUSHED; Prototype pilot not checked from here
- Backend folder: B1/B2 in da0a0a8 (repository.ts, server.ts, 3 tests, B1-B2 plan); roadmap + context in 3ca28f2;
  branch = origin. Gates: tsc 0 · 158 files / **1,853** passed. 5,000 invoices: list 15,987→256 ms, summary 15,291→235 ms.
  Design fix round (typography etc.) is FRONTEND → run it in a session opened on the Prototype folder.
- Prototype folder (uncommitted as of S34 end): package.json/lock (installs), web/** (lib, app shell, screens/invoices, ui, styles,
  e2e/seed-dev.ts), vite.config.ts, web/tsconfig.json, plan/Frontend Pilot design + build plan.
  Gates: tsc web 0 · tsc root 0 · web 60/60 · vite build OK · Agentation not in the bundle.
- Never stage: `.claude/settings.local.json` · skill folders · `.playwright-mcp/` · `plan/backups/`.

## Pilot S14.1 Invoice list — where each task is (SDD ledger: scratchpad of session 601548263920 `sdd-ledger.md`)
- T1 foundation: COMPLETE (GPT-6 approved after fixes). T2 shell: fix round 2 done, GPT-6 re-review was running.
- T3 list/tiles/tabs/table/states: built, gates OK; GPT-6 review was running. T4–T6 not started (dev seed of T6 done).
- Backend B1/B2: fix round 1 (batching) done + gates OK; GPT-6 re-review was running.
- Review outputs land in `C:\Users\Admin\AppData\Local\Temp\claude\s\601548263920\scratchpad\` as F-task2-rereview2.md,
  F-task3-codex-review.md, B-rereview.md (read them first; reports F-task*-report.md, B-report.md, F-seed-report.md there).
- Found in the preview: old `web/src/styles.css` (global `button {}`) loads on every page → grey buttons; load it only
  in the /legacy route. Table 1049px in a 959px card at 1280 → Action column cut off.

## NEXT STEP — resume here (session 35)
1. Read the 3 GPT-6 reviews above; fold their findings + the preview faults + S34-9/10 into ONE design fix round for
   T2/T3 (Impeccable + UI UX Pro Max passes; QBO type 400/500/600; fluid widths; cube-motion on resize).
2. QBO: open a NEW test-drive sample company (S34-10; Dhruv ticks any reCAPTCHA); check Invoices list type/buttons.
3. Re-show the preview: API `node dist/api/main.js` with BOOK_BUDDHA_DATABASE = scratchpad\preview\dev.db, web
   `npx vite`; dev password in `web/e2e/seed-dev.ts`. Seed: `npm run build` then `node web/e2e/seed-dev.ts`.
4. Then T4 → T5 → T6 → create `mvp` (approved S34-2) and combine. Commits: ANNOUNCE + his yes each time; push on ask.

## Corrections that must not be re-inherited
`getTrialBalance` = NET (S10-5) · `salesByItem` does NOT spread header discount/GST · a `SALE` stock row is NOT always an
invoice (S12-6) · cancelled payment = NO statement row · fair invoices → host customer · S21-3 everything posts, on/before
opening needs `confirmBeforeOpening` · a note NEVER moves cash (S25-2) · closing = Receivables − Customer Credits.

## Workflow
Gates from `book-buddha/`: `npx tsc --noEmit -p .` (+ `-p web` in Prototype) · `npx vitest run --root .` · `npx vite build`.
Install there: `npm install --ignore-scripts` + `node node_modules/esbuild/install.js` (no compiler for better-sqlite3).
GPT-6 = `codex exec --sandbox read-only --skip-git-repo-check -o <file> "<prompt>"` (reviewer/advisor, S34-7).
Harness hard-blocks rm -rf / Remove-Item -Recurse / force push / reset --hard / clean -fd: run git commands one at a time.

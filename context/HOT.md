# HOT — Book Buddha (UI / design track · `Prototype` branch)

## Last session
2026-11-15: Separated the tracks — this folder (`Book-Buddha-Prototype`, branch
`Prototype`) is now the **UI/design** workspace; backend lives in the `Book Buddha`
folder on `autonomous`. Design drafts preserved in `context/design/`.

## The project in one line
Local, offline-first, double-entry accounting app for one PC, organised fair-wise, built
for a non-accountant. Backend is being built slice-by-slice (other folder); this track
designs the UI to QuickBooks-Online grade.

## This folder vs the other one
- **This folder** = `Prototype` branch = **UI / design docs / frontend**. Work here.
- **`C:\Users\Admin\Desktop\Book Buddha`** = `autonomous/book-buddha-finish` = **backend**.
  Do NOT touch it from here. The two share one GitHub repo; they only meet on an
  intentional merge (expect a `context/HOT.md` conflict then — resolve by hand).

## Active now — design docs (DRAFTS, pending owner approval)
Three source-of-truth drafts in `context/design/`: `PRODUCT.md`, `DESIGN.md`,
`WORKFLOW.md`. Built from the ChatGPT design convo + `saas_design_development_handoff.md`
+ `app-flow.md`/`PRD.md`; two Fable advisor passes applied. **Nothing is built** — still
in design (brainstorming gate).

## Owner decisions to fold into the docs
1. **Quality = QuickBooks Online, Option B** — match QBO polish as the benchmark, keep our
   own modern-premium identity (NOT QBO's green look). *(in PRODUCT.md §1)*
2. **Components/blocks/motions/animations = shadcn/ui + 21st.dev** (⇒ Tailwind). Overrides
   the old bespoke-CSS plan in `WORKFLOW.md §4`. Our tokens still govern the look.
3. **Install the handoff's 6-skill stack** (Impeccable, Vercel WIG, UI-UX Pro Max, Taste,
   Unslop, Cube Motion) — Prototype-only. Overrides `WORKFLOW.md §5` ("install nothing").

## Open one-liners (owner to settle)
Rounding display (resolved in PRD 12 Nov — just reconfirm; HOT/todos carry a stale flag) ·
build pace (step-wise vs fast-iterate) · doc precedence (DESIGN.md vs design-system.md) ·
light/dark mode.

## Gated — need owner approval (brainstorming gate + ask-before-install)
Approve the 3 docs (after the decision 2/3 rewrite) → then installs (Tailwind + shadcn/ui
+ 21st.dev; the 6-skill stack), all here on Prototype. `node_modules` is NOT in this clone
— running the prototype app here needs an `npm install` first (ask).

## Next step
Revise `WORKFLOW.md` §4 (→ shadcn/ui + 21st.dev + Tailwind) and §5 (→ install the skills
stack), reconcile `DESIGN.md` to the same stack, elaborate the four one-liners — then take
the docs to the owner. Keep this file under 50 lines.

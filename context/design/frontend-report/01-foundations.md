# 01 — Design foundations (in the order we would build them)

Sources: `context/design/DESIGN.md` (§4 colour, §5 type, §6 spacing/radius/elevation/motion, §7 money/date, §10 accessibility, §11 responsive, §12 anti-patterns), `context/design/STATUS.md` (decision #2), `context/design/PRODUCT.md` §9, `context/design-system.md`, `context/design/WORKFLOW.md` §5. Nothing here is installed or built. Tags: SPEC / BUILT / PROTO / PROPOSAL / OPEN.

> **Reviewed 23 Nov 2026: O-F1 to O-F10 ruled (S19-1, `context/decisions.md`).** Rows marked `SPEC S19-1` are
> now decided. Still open: O-F11, the actual colour and font values (O-F8), and the PROPOSAL rows listed in (f).

Build order: (a) stack → (b) tokens → (c) spacing and layout rules → (d) money/number/date display → (e) accessibility and responsive → components (see `02-components.md`).

---

## (a) Stack

| Item | Detail | Tag |
|---|---|---|
| Owner decision | Components, blocks, motion and animation come from shadcn/ui and 21st.dev, on Tailwind CSS | SPEC STATUS.md #2 |
| Our tokens govern the look | shadcn is themed through CSS variables; we do not ship the default generic-shadcn look (anti-pattern) | SPEC STATUS.md #2; DESIGN §12 |
| Replaces | Earlier proposal of bespoke CSS (WORKFLOW §4, DESIGN §14 "Tailwind / shadcn vs bespoke") | SPEC STATUS.md #2 |
| Current prototype | Plain CSS in `book-buddha/web/src/styles.css`; no Tailwind, no UI library | PROTO `web/src/App.tsx`, `styles.css` |
| shadcn/ui | A set of copy-in components (Accordion to Tooltip) built on Radix primitives; the docs list Sidebar, Command, Combobox, Data Table, Calendar, Date Picker, Sheet, Skeleton, Breadcrumb, Pagination and the rest of our vocabulary (https://ui.shadcn.com/docs/components, checked) | PROPOSAL (mapping) |
| Toast | The docs page lists "Toast"; our vocabulary says Sonner. Which one to install must be confirmed at install time (https://ui.shadcn.com/docs/components/sonner did not resolve in my check) | SPEC S19-1 (Sonner; confirm at install) |
| 21st.dev | A community registry in shadcn registry format; each item installs through the shadcn command, code is copied into our repo, not a package (https://21st.dev, checked) | PROPOSAL |
| Charts | Use the `dataviz` skill before any chart | SPEC WORKFLOW §5 |

What would be installed (every line "needs approval" — rule: ask before installs; STATUS.md "Installs … each needs explicit approval"):

| Install | Purpose | Where | Tag |
|---|---|---|---|
| Tailwind CSS (+ its Vite plugin/PostCSS config) | Base for shadcn | `book-buddha/web` on the Prototype branch only | needs approval |
| shadcn/ui initialisation (adds `components.json`, utility helper, CSS variables) | Component base | same | needs approval |
| shadcn components, one by one as screens need them (Button, Input, Dialog, Sheet, Table, Tabs, Command, Sidebar, Sonner/Toast, …) | Vocabulary | same | needs approval |
| Radix UI packages (pulled in by shadcn components) | Accessible primitives | same | needs approval |
| `class-variance-authority`, `clsx`, `tailwind-merge`, `lucide-react` (usual shadcn companions) | Variants, class merge, icons | same | needs approval |
| `tanstack/react-table` | DataTable sorting, paging, column prefs | same | needs approval; PROPOSAL |
| `react-day-picker` (Calendar, DatePicker) | Dates | same | needs approval |
| Animation: CSS transitions first; a motion library only where earned (DESIGN §6) — candidate `motion` (Framer Motion) for list insert and page change | Motion | same | needs approval; SPEC S19-1: CSS only first |
| Font files (self-hosted, offline-first) | Typography | same | needs approval; OPEN family |
| The six-skill stack (STATUS #3) | Not part of the app build | Prototype branch | needs approval; see (c) |

| Rule | Detail | Tag |
|---|---|---|
| Branch | All installs on the Prototype branch only; the autonomous branch holds backend | SPEC STATUS.md |
| Offline | The app must work with no internet: fonts, icons, scripts served locally, no CDN at run time | SPEC PRODUCT §10 (local web app); PROPOSAL (self-host) |

---

## (b) Tokens

Method: semantic tokens only, never raw hex in components; every colour has a light and a dark value. SPEC DESIGN §4. Palette values are OPEN until the visual subtype is chosen (DESIGN §3, OPEN). Everything numeric below is PROPOSAL unless cited.

### Colour roles

| Role (token) | Used for | Value | Tag |
|---|---|---|---|
| `--bg` | Page background | OPEN | SPEC role DESIGN §4; value OPEN |
| `--surface` | Cards, tables | OPEN | same |
| `--surface-raised` | Dialogs, popovers, sheets | OPEN | same |
| `--border` | Lines, input borders | OPEN | same |
| `--text` | Body text | OPEN | same |
| `--text-muted` | Hints, secondary | OPEN | same |
| `--primary`, `--primary-contrast` | The one primary action per screen | OPEN | same; "one primary per screen" is a working principle (DESIGN §8) |
| `--success`, `--warning`, `--danger`, `--info` | Status, alerts, validation | OPEN | same |
| Focus ring | Keyboard focus | PROPOSAL: a dedicated `--focus` token, at least 3:1 against neighbours | PROPOSAL (WCAG 2.2 focus appearance) |
| Document-kind accents | Credit note distinct from invoice; Return distinct from bill; standalone challan badge | OPEN values; requirement fixed | SPEC app-flow §6.2, §6.3; DESIGN §8 |
| Tag colours | User-chosen name + colour pills | user data, not tokens | SPEC design-system §3; PRD §5.11 |
| Status-chip colours | Draft, Issued, Partial, Paid, Cancelled, Overdue, Locked | OPEN values; map to roles: Paid=success, Overdue=danger, Draft=neutral, Cancelled=neutral struck | PROPOSAL; SPEC vocabulary DESIGN §8 |
| Dark mode | Both modes defined for every token | required; v1 ships light only; dark values defined but not switchable | SPEC DESIGN §4; S19-1 |
| Not allowed | "Always green" palette; QBO look | | SPEC DESIGN §4, STATUS #1 |
| Contrast | WCAG 2.2 AA | | SPEC S19-1 |

### Type scale

| Step | Size / use | Tag |
|---|---|---|
| Families | One distinctive UI face + a tabular-numeral face or feature for money | OPEN (DESIGN §5); must support Indian rupee sign |
| 12 | Table meta, captions | SPEC S19-1 |
| 13 | Dense table body | SPEC S19-1 |
| 14 | Body, form fields (default) | SPEC S19-1 |
| 16 | Emphasised body, dialog titles | SPEC S19-1 |
| 20 | Section headings | SPEC S19-1 |
| 24 | Page title | SPEC S19-1 |
| 32 | Dashboard figures only | SPEC S19-1 |
| Headings | Restrained; no oversized headings that waste workspace | SPEC DESIGN §5, §12 |
| Numerals | Tabular (aligned) for all money and quantities | SPEC DESIGN §5, §7 |
| Weights, line-heights | Set once, e.g. 400/500/600 | OPEN |

### Spacing, radius, elevation, z-index

| Token set | Values | Tag |
|---|---|---|
| Spacing | One 4-based scale: 4, 8, 12, 16, 24, 32 (add 48 for page gutters if needed); no arbitrary spacing | SPEC S19-1 (DESIGN §6) |
| Radius | Small set: 4 (inputs, chips), 8 (cards, dialogs), pill (chips/tags) | SPEC S19-1 (DESIGN §6) |
| Elevation | Three levels: none (flat in-page), raised (popover, dropdown), overlay (dialog, sheet); shadows only where they show hierarchy | SPEC S19-1 (DESIGN §6) |
| Z-index | Named layers: base 0, sticky header 10, sidebar 20, dropdown/popover 30, sheet 40, dialog 50, toast 60, tooltip 70 | SPEC S19-1 |
| Density | Tables compact by default | SPEC S19-1 |
| Icons | Lucide, one stroke weight | SPEC S19-1 |

### Motion durations and easings

| Token | Value | Used for | Tag |
|---|---|---|---|
| `--dur-instant` | 100 ms | Hover, press, checkbox | SPEC S19-1 |
| `--dur-fast` | 150 ms | Tooltip, dropdown, chip change | SPEC S19-1 |
| `--dur-base` | 200 ms | Dialog, sheet, accordion, toast in | SPEC S19-1 |
| `--dur-slow` | 300 ms | Page change, skeleton to content | SPEC S19-1 |
| `--ease-out` | cubic-bezier(0.2, 0, 0, 1) | Things appearing | SPEC S19-1 |
| `--ease-in` | cubic-bezier(0.4, 0, 1, 1) | Things leaving (faster: 0.8 x duration) | SPEC S19-1 |
| `--ease-standard` | cubic-bezier(0.4, 0, 0.2, 1) | Moves and resizes | SPEC S19-1 |
| Skeleton shimmer | 1.5 s loop, low contrast | Loading | SPEC S19-1 |
| Principle | Motion shows state change, navigation, appearance, feedback; it must never slow a frequent workflow; CSS first; honour reduced motion | SPEC DESIGN §6 (handoff §9G) |
| Reduced motion | When the user asks for less motion: no movement, only instant opacity changes (or none); shimmer becomes static | SPEC S19-1 (SPEC principle) |
| Never | Glassmorphism, 3D, heavy motion | SPEC DESIGN §12; WORKFLOW §5 caveat |

---

## (c) Spacing and layout rules: "Cube Motion"

| Item | Finding | Tag |
|---|---|---|
| Where it is named | STATUS #3 and WORKFLOW §5 list "Cube Motion" as one of six skills from the owner's handoff; the handoff file is not in the repo | SPEC STATUS.md #3; WORKFLOW §5 |
| Web research (generic queries) | Two searches for a Claude skill or GitHub repo called "Cube Motion" found nothing by that name. Nearest motion-skill results: design-motion-principles (https://github.com/kylezantos/design-motion-principles), LottieFiles motion-design-skill (https://claudemarketplaces.com/skills/lottiefiles/motion-design-skill/motion-design) | Result: not found |
| Likelier meaning? | CUBE CSS (Composition, Utility, Block, Exception) is a real CSS method that builds on the cascade rather than fighting it (https://cube.fyi, checked; that page gives no spacing rules). It is about CSS structure, not motion, so "Cube Motion" is probably a different name or a mis-remembering. Cannot confirm | OPEN (O-F4) |
| Installed substitute | `anthropic-skills:premium-motion-frontend`, with the warning that its defaults (glass, 3D, heavy motion) are our anti-patterns; DESIGN.md overrides it | SPEC WORKFLOW §5 |
| Ask Dhruv | Where did the name come from (link, author, or file)? Until then use the rules below | OPEN |

Rules proposed from DESIGN §6 and the tokens above (not from Cube Motion):

| Rule | Detail | Tag |
|---|---|---|
| One scale | Only 4/8/12/16/24/32 for padding, gaps, margins | SPEC S19-1 DESIGN §6 |
| Page | 24 px page padding; 24 between page sections; 16 between cards; 8 inside tight groups | SPEC S19-1 |
| Form | Label above field; 4 between label and field; 16 between fields; 24 between sections | SPEC S19-1 |
| Table | Row height 36 compact (40 comfortable); cell padding 8 x 12; money right-aligned | SPEC S19-1 |
| Dialog | 24 padding; 16 between content blocks; buttons right-aligned, 8 apart | SPEC S19-1 |
| Composition rule (CUBE-style, optional) | Layout built from a few reusable arrangements (stack, row, grid, sidebar layout) rather than one-off margins | PROPOSAL |
| Motion rules | Durations and easings in (b); animate only opacity and transform; nothing over 300 ms; no motion on high-frequency actions (typing, row selection) | SPEC S19-1; SPEC principle |
| No arbitrary values | Any spacing outside the scale needs a reason noted | SPEC DESIGN §6 (handoff §9A, §10) |

---

## (d) Money, number and date display

| Rule | Detail | Tag |
|---|---|---|
| Storage | Integer paise everywhere; screens convert to rupees | SPEC DESIGN §7; BUILT (API uses `...Paise`) |
| Rupee sign | Show ₹ (PROTO `money()` helper in App.tsx) | PROTO |
| Grouping | Indian (10,00,000.00) or international (1,000,000.00), per Settings | SPEC DESIGN §7; default Indian (S19-1) |
| Decimals | Two for receipts and statements | SPEC DESIGN §7 |
| Invoice/quotation totals | Round to nearest whole rupee (50 paise up); show Amount before rounding, Round off, Total; receipts keep paise | SPEC PRD §5.5, DESIGN §7; Q23 backend not built |
| Alignment | Money and quantities right-aligned, tabular numerals; long numbers must not wrap | SPEC DESIGN §7 |
| Negative / credit | Brackets, e.g. (1,250.00); the word "Credit" on statements; never colour alone | SPEC S19-1 |
| Zero | Show `0.00`, not blank, in totals | PROPOSAL |
| Never | Debits or credits, "deferral" shown to a normal user | SPEC PRODUCT §9 |
| Typing | Inline maths in amount and quantity fields (e.g. 12*250) | SPEC PRD §5.5 |
| Dates entry | Compact DD/MM/YY; T = today, M = month start | SPEC DESIGN §7 |
| Dates display | Format per Settings (default DD/MM/YY, S19-1); long form in messages ("5 October 2026") | SPEC DESIGN §7; BUILT in server messages (`ist-date.ts` readableDate) |
| Date tokens | `:MONTH :QUARTER :YEAR :WEEK` resolve on save | SPEC DESIGN §7 |
| "Today" | Comes from TodayBadge, India time | SPEC S17-13; BUILT in code only |
| Quantities | Whole numbers on documents (server rejects fractions) | BUILT server.ts `invoiceLine` |

---

## (e) Accessibility and responsive stance

| Item | Detail | Tag |
|---|---|---|
| Goal | Accessibility matters | SPEC DESIGN §10 (confirmed) |
| Level | WCAG 2.2 AA | SPEC S19-1 |
| Covers | Keyboard navigation, visible focus, contrast, labels, semantic HTML, screen-reader messages, reduced motion, accessible charts, adequate touch targets | SPEC DESIGN §10 |
| Tool caveat | `design:accessibility-review` audits 2.1 AA; the 2.2 additions need a manual check | SPEC WORKFLOW §5 |
| Responsive, project spec | v1 is one PC, desktop-first, no phone breakpoints; tablet at a fair is Phase 2 | SPEC design-system §9; PRODUCT §10 |
| Responsive, handoff | Recommends desktop, tablet and mobile | SPEC DESIGN §11 (handoff §9F) |
| Proposal | Follow the project spec; build clean non-brittle layout so tablet is reachable | SPEC S19-1 |
| Conflict | The owner has also asked for responsive testing; the spec says no v1 breakpoints | RESOLVED S19-1: desktop only, tested at 1280 and 1024 |
| Minimum width to design for | Laptop (1280) with sidebar collapsing below ~1100 | SPEC S19-1 |
| Touch targets | At least 24 px (2.2 AA); 40 px on tablet later | PROPOSAL |

---

## (f) Foundations decisions: ruled 23 Nov 2026 (S19-1, "Accept all")

| # | Question | Ruling | Status |
|---|---|---|---|
| O-F1 | Toast or Sonner | **Sonner**; confirmed at install | ✅ S19-1 |
| O-F2 | Motion library or CSS only | **CSS only first**; add a library only if a list or page transition needs one | ✅ S19-1 |
| O-F3 | Dark mode in v1 | **Light only in v1**; dark values defined for every token, but no switch | ✅ S19-1 |
| O-F4 | What "Cube Motion" is | Still unknown. **The proposed spacing rules in (c) apply**; revisit if he sends a link | ✅ S19-1 (link pending) |
| O-F5 | Negative amounts and credits | **Brackets** (1,250.00), plus the word "Credit" on statements; never colour alone | ✅ S19-1 |
| O-F6 | Accessibility level | **WCAG 2.2 AA** | ✅ S19-1 |
| O-F7 | Screen sizes | **Desktop only**, tested at 1280 and 1024 wide; sidebar collapses when narrow; no phone layouts | ✅ S19-1 |
| O-F8 | Palette and font families | **By eye**: pick from 2–3 sample looks of the invoice list (mockup stage) | ✅ S19-1 (method); values still to choose |
| O-F9 | Table density; icon set | **Compact; Lucide** | ✅ S19-1 |
| O-F10 | Default grouping and date format | **Indian; DD/MM/YY** | ✅ S19-1 |
| O-F11 | Where the Tailwind/shadcn work happens | Deferred to install time | ⬜ OPEN |

Still `PROPOSAL` (not part of the ruling): focus-ring token, status-chip colour mapping, table library
(`tanstack/react-table`), "0.00 not blank", touch targets, CUBE-style composition rule. These get
confirmed when the components that use them are reviewed.

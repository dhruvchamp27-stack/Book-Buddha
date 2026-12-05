# ROADMAP — Book Buddha frontend to MVP (VERY IMPORTANT: follow every session, S34-7)

*Order source: master plan Part 2 + Appendix A (118 screens); rulings S33-5..9, S34-1..7. Tick a stage only when
Dhruv has accepted it on `mvp`. Change this order only with Dhruv's yes. Exact screen IDs per stage: master plan
Appendix A, "phase" column. Checked by GPT-6 (Codex) as advisor, 5 Dec: 8 points, all folded in.*

## A. The loop every screen goes through (same 6 steps, every time)
| # | Step | Who | Done when |
|---|---|---|---|
| 1 | Design (S34-8): backend first → QuickBooks test drive (do real accounting there when unsure, trace the effects) → generic accounting-software norms → Claude Design canvas → plan. Look rules S34-9: light type, fluid at any size, text fits its box, no strikethrough | Dhruv + Claude | Dhruv says "looks right" |
| 2 | Backend gap check: anything the screen needs that the backend lacks → backend item on `autonomous`, built in parallel (S34-5). **Blocks** the screen only if the screen can't show true figures without it; otherwise the screen ships with "Coming soon" | Claude | blocking gaps built + tested; the rest listed |
| 3 | Build on `Prototype` (Sonnet workers; Claude checks gates; Codex/GPT-6 reviews) | Claude | tsc 0 · component + screen tests · browser flow at 1280 & 1024 · keyboard-only run · axe check · build OK · review clean |
| 4 | Combine on `mvp`; backend tests; Claude uses it as a real user (accounting work) (S34-2) | Claude | real figures right; no fault open |
| 5 | Dhruv works the screen, asks for changes (Agentation notes) (S34-6) | Dhruv | his "accepted" recorded |
| 6 | Record (Progress, Testing, decisions) + commit (announced; push on his yes) | Claude | committed |

## B. Build order (118 screens)
| Stage | What gets built | Screens | Needs first | Proven by |
|---|---|---|---|---|
| 0 Foundation | **Look chosen** (Claude Design tokens, S33-5) + motion rules · formatters, API client, router, test kit, Agentation | — | installs ✅ | gates green |
| P Pilot | **Invoice list** + basic app shell (backend B1/B2 amounts) — a look-and-API pilot on seeded October data; finished for real use in Stage 4 | 1 | Stage 0 | October invoices on `mvp`, his figures |
| 1 Frame | Sign-in, password/recovery, session expiry, full shell + sidebar, business switcher, Today badge, back-date confirm, global states kit, **+ Create launcher** (S33-8), global search | 10 | Pilot | sign in → switch business → set today → confirms |
| 2 Set up the books | Create company/businesses, chart of accounts, financial year, numbering, bank accounts, setup complete | 7 | 1 | new business via UI, Trial Balance nil |
| 3 People & items | Customers, suppliers, items (barcode/ISBN), stock in/adjust/write-down, low-stock alerts, stock-vs-accounts check, opening balances, archive | 17 | 2 | October opening position typed in; TB matches |
| 4 Sell | Invoice editor + view, quotations, credit notes, recurring, attachments, challans | 7 | 3 | INV-001..004 figures match e2e |
| 5 Get paid | Receive payment, allocation, payments list, credits, refunds/returns, write-off, cancel payment | 7 | 4 + backend Batch A slices 3–4 | corners table rows |
| 6 Buy & pay | Purchase orders, bills (+OCR), returns, expenses (+import), pay supplier | 10 | 5 | PB-001/002, expenses |
| 7 Bank | Register, statement import, review queue, rules, reconciliation (+report), transfers, vouchers | 9 | 6 | HDFC Oct reconciliation −354 → 0 |
| 8 Fairs | Fair list/create/detail + P&L, fair invoicing, incentive, subscriptions | 9 | 4 | fair P&L ties; invoices to host |
| 9 Reports | Reports home + viewer, TB, P&L, BS, GL, ageing, statements, Customer + Supplier Balance Detail, cash flow, exports, builder | 19 | 4–8 | Oct: net 13,850 / cash 11,750 / BS 1,02,110 |
| 10 Control | Settings (all), audit log + verify, FY lock, import/export, backup/restore, integrity | 21 | 9 | lock FY refuses posting; tamper banner |
| 11 Home | Dashboard + first-run wizard | 1 | all | new install → first invoice, no help |
| 12 Look & feel finish | Final fonts + icon set (S34-4), logo + logo motion (S34-1), consistency sweep across all screens (look + motion were applied screen by screen from Stage 0), print/PDF layouts check | all | 11 | Dhruv's sign-off on the feel |
| 13 Proof → release | October 2025 entirely through the UI on `mvp`; all TST points by Dhruv; safeguards: screen money = API money, no double-submit, past-date confirm, inactive records not pickable, Hindi/Gujarati names fit screens + PDFs; then `main` | all | 12 | every hand-worked figure matches |

Total screens: 1 + 10 + 7 + 17 + 7 + 7 + 10 + 9 + 9 + 19 + 21 + 1 = 118.

## C. Runs through every stage (not a stage of its own)
| Track | Rule |
|---|---|
| Navigation | Shell, sidebar, + Create, breadcrumbs grow with each stage; no dead links ("Coming soon" where no backend, S34-4) |
| UI / UX quality | Impeccable + UI UX Pro Max + Unslop + `design:ux-copy` pass on every screen; WCAG 2.2 AA; 1280 & 1024 |
| Motion | Light cube-motion touches per screen (rows, dialogs, totals), reduced-motion respected; logo motion only in Stage 12 |
| Printed documents | Each document screen gets its print/PDF + Excel layout when built (S32-4, UI-11); amount in words (S32-3) |
| Backend changes | Any need found in the UI → backend item on `autonomous` in parallel (S34-5); meets on `mvp` |
| Review | Every task: Claude checks gates + Codex/GPT-6 review (S34-7); every stage: whole-stage review |

# Backend asks from the frontend — running stack (started 7 Dec 2026, S37)

*Ruling S37-5: the frontend session (this folder, `Prototype`) does NOT build backend. Every backend piece a screen
needs is added here, newest at the bottom of its section. Dhruv opens the backend session himself (folder
`C:\Users\Admin\Desktop\Book Buddha`, branch `autonomous/book-buddha-finish`) and asks the frontend session how to
brief it. Until then, the screens hide or show "—" / "Coming soon" for what is missing (S37-3).*

| # | Ask | Needed by (screen) | Today on screen | Priority |
|---|---|---|---|---|
| B-1 | **Frontend ↔ backend gap list:** compare every frontend need (`book-buddha/web/src/**`, `context/design/frontend-report/*.md` "Backend reality" tables, master plan Appendix A) with the backend; mark EXISTS / PARTIAL / MISSING | all | — | first, read-only |
| B-2 | **Which backend does this folder run?** This folder's `book-buddha/src` lacks routes the backend folder may already have (see B-3). Decide how backend work reaches `Prototype` (merge / copy / run the API from the backend folder) | all screens | — | first |
| B-3 | **Invoice list money:** row fields `totalPaise`, `balanceDuePaise`, `listStatus` (plan B1) and `GET /invoices/summary` (plan B2) | S14.1 invoice list | Amount, Balance due and the four tiles show "—"; summary returns 404 | high |
| B-4 | **Email OTP recovery over SMTP (S37-2, paused):** recovery email on the account (set at setup, changeable with password); code sent ONLY to that stored address; SMTP config from env / local file outside git with sender email + app password BLANK, Gmail defaults; blank config → "Email recovery is not set up yet"; 6 digits, hashed, 10 min, single use, 5 tries, 60 s resend wait + hourly cap; success clears lock and ends sessions; audit without the code; fake transport in tests; ask before installing nodemailer; full API contract for the frontend. NOTE: `POST /auth/setup` already accepts an `email` (the dev seed sends one) — check what it stores before adding a new column. OPEN: replaces or sits beside the recovery code (rec: beside) | S10.8 setup, S10.12 forgot password | recovery code only | when he un-pauses |
| B-5 | **Rename / retire a business** (O10.5) | S10.3, Settings | create only | pass 2 |
| B-6 | **Numbering patterns: read route** (O10.8; editing stays out, S17-9 fixed format) | S10.6, Settings | format shown as text | low |
| B-7 | **Company address and logo fields** | S10.2, invoice print | name only | pass 2 |
| B-8 | **`GET /customers/:id` and `GET /suppliers/:id`** (detail pages compose today from lists) | S12.3, S20.3 | built from list data | medium (Phase 3) |
| B-9 | **The 16 screens with no backend (G3 D10, hidden in v1):** customer merge, challans, payment allocation across invoices, write-off, purchase orders, subscriptions and settlement (4), report builder, 4 settings screens, error log, restore | various | hidden | pass 2, one by one |
| B-10 | **Amount owed per supplier on the list** (one figure per supplier from the backend, e.g. `owedPaise` on `GET /suppliers` or a payables summary by supplier); the screen must not add up payables rows itself (money only from the backend). Same ask for customers' "Balance owed" (O12.1) | S20.1, S12.1 | column left out | medium (Phase 3/6) |
| B-11 | **Supplier duplicate check route** (`GET /suppliers/duplicates`, like customers: name, phone, email, GSTIN) | S20.2 | warn-and-allow against the loaded list (name, GSTIN) | low |

*Add a row whenever a screen finds a gap. Close a row only when the backend has it AND this folder can call it.*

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
| B-4 | **Email OTP recovery over SMTP (S37-2, paused):** recovery email on the account (set at setup, changeable with password); code sent ONLY to that stored address; SMTP config from env / local file outside git with sender email + app password BLANK, Gmail defaults; blank config → "Email recovery is not set up yet"; 6 digits, hashed, 10 min, single use, 5 tries, 60 s resend wait + hourly cap; success clears lock and ends sessions; audit without the code; fake transport in tests; ask before installing nodemailer; full API contract for the frontend. NOTE: `POST /auth/setup` already accepts an `email` (the dev seed sends one) — check what it stores before adding a new column. SETTLED S40-4: sits BESIDE the recovery code | S10.8 setup, S10.12 forgot password | recovery code only | when he un-pauses |
| B-5 | **Rename / retire a business** (O10.5) | S10.3, Settings | create only | pass 2 |
| B-6 | **Numbering patterns: read route** (O10.8; editing stays out, S17-9 fixed format) | S10.6, Settings | format shown as text | low |
| B-7 | **Company address and logo fields** | S10.2, invoice print | name only | pass 2 |
| B-8 | **`GET /customers/:id` and `GET /suppliers/:id`** (detail pages compose today from lists) | S12.3, S20.3 | built from list data | medium (Phase 3) |
| B-9 | **The 16 screens with no backend (G3 D10, hidden in v1):** customer merge, challans, payment allocation across invoices, write-off, purchase orders, subscriptions and settlement (4), report builder, 4 settings screens, error log, restore | various | hidden | pass 2, one by one |
| B-10 | **Amount owed per supplier on the list** (one figure per supplier from the backend, e.g. `owedPaise` on `GET /suppliers` or a payables summary by supplier); the screen must not add up payables rows itself (money only from the backend). Same ask for customers' "Balance owed" (O12.1) | S20.1, S12.1 | column left out | medium (Phase 3/6) |
| B-11 | **Supplier duplicate check route** (`GET /suppliers/duplicates`, like customers: name, phone, email, GSTIN) | S20.2 | warn-and-allow against the loaded list (name, GSTIN) | low |
| B-12 | **Capitals rule E2-F2 for barcodes:** upper-case in-house codes at save, scan and import (keep stripping spaces/hyphens). First list existing codes that would collide after upper-casing and let Dhruv resolve them, then the one-time conversion. `normaliseBarcode` (src/database/barcode.ts) does not upper-case today | S13.2 item form, scan | code saved as typed; the form shows what the server stored | medium (Phase 3) |
| B-13 | **Change "Track stock" after creation (O13.3):** `trackStock` in `PATCH /items/:id`, refused with "Reduce stock to 0 first" while stock, drafts or quotations remain | S13.2 | switch is create-only; read-only with a reason on edit | low |
| B-14 | **Item name duplicate check route** (e.g. `GET /items/duplicates?name=`; today it checks barcode only) | S13.2 | warns against the loaded list (same name ignoring capitals) | low |
| B-15 | **Stock totals for the item list** (total stock value, from the backend) — spec S13.1 test 7 compares it with Inventory Valuation; the screen must not add rows up | S13.1 | no total shown | low |
| B-16 | **ISBN check-digit warning wording (BF-8):** the warning comes back AFTER the item is saved but ends "You can still save it." Reword for after-save, e.g. "Saved as typed. Check it against the book." (found S39 walk, 0306406153) | S13.2 | server text shown as is | low |
| B-17 | **`outstandingPaise` on opening customer and supplier balance records** (the credit records already send it); today the screen shows Left = amount − received/paid for that one row | S10.7 opening balances | per-row figure worked out on screen | low |
| B-18 | **Stock movements carry their business and posting date** (`GET /inventory/movements` has no businessId, no journal date; add a `businessId` / `movementType` filter) — the opening stock list cannot be limited to one business | S10.7 opening stock, S13.3 | list shows opening stock for all businesses, with a note | medium (Phase 3) |
| B-19 | **Default GST rate on the item (S40-2):** a rate field on items (create, `PATCH /items/:id`, list, import/export); the invoice editor fills it into the line and the user may change it per line | S13.2 item form, S14 invoice editor | no rate on the item | medium (before Phase 4) |

*Add a row whenever a screen finds a gap. Close a row only when the backend has it AND this folder can call it.*

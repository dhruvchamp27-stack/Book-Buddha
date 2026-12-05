/**
 * S30-1 acceptance harness. RECORD ONLY: a card run holds no expected figures and makes no
 * assertions about them. It enters the card's situation through the real HTTP routes
 * (buildApi + app.inject, the same path the screens use) on a throwaway in-memory database and
 * writes down what the app returned. The comparison with the workbook is a separate step
 * (build-report.cjs), so a run can never echo the expected figure back.
 */
import { afterAll, it } from "vitest";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildApi } from "../src/api/server.js";
import { AccountingRepository } from "../src/database/repository.js";
import { moveToday, todayAt } from "../src/database/test-clock.js";

const RESULTS_DIR = join(dirname(fileURLToPath(import.meta.url)), "results");

/** Paise -> "Rs 5,000" / "-Rs 2,000" / "Rs 1,234.50" with Indian digit grouping. */
export function rs(paise: number | null | undefined): string {
  if (paise === null || paise === undefined) return "—";
  const neg = paise < 0;
  const abs = Math.abs(paise);
  const rupees = Math.floor(abs / 100);
  const p = abs % 100;
  const s = rupees.toString();
  const last3 = s.slice(-3);
  const rest = s.slice(0, -3);
  const grouped = rest === "" ? last3 : `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${last3}`;
  return `${neg ? "-" : ""}Rs ${grouped}${p === 0 ? "" : `.${p.toString().padStart(2, "0")}`}`;
}

/** "2026-03-31" -> "31 Mar 2026". */
export function d(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [y, m, day] = iso.slice(0, 10).split("-");
  const mon = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(m) - 1];
  return `${Number(day)} ${mon} ${y}`;
}

export interface StepRecord {
  readonly text: string;
  readonly method?: string;
  readonly url?: string;
  readonly sent?: unknown;
  readonly status?: number;
  /** "done" (2xx), "refused" (4xx, with the app's own message) or "error" (5xx). */
  readonly outcome?: "done" | "refused" | "error";
  readonly message?: string;
}
export interface JournalRecord {
  readonly label: string;
  readonly entryId: string;
  readonly date: string | null;
  readonly lines: ReadonlyArray<{ account: string; dr: string; cr: string }>;
}
export interface CardResult {
  id: string;
  area: string;
  how: string;
  today: string;
  steps: StepRecord[];
  got: Array<{ label: string; value: string }>;
  tables: Array<{ title: string; columns: string[]; rows: string[][] }>;
  journals: JournalRecord[];
  notes: string[];
  /** Files the app produced (PDF, .xlsx, CSV), saved so Dhruv can open them. Paths relative to acceptance/results/. */
  files: Array<{ label: string; path: string }>;
  error?: string;
  ranAt: string;
}

export interface CallResult {
  readonly status: number;
  readonly ok: boolean;
  readonly body: any;
}

export class World {
  readonly r: AccountingRepository;
  readonly app: ReturnType<typeof buildApi>;
  companyId = "";
  businessId = "";
  constructor(private readonly rec: Recorder, readonly today: string) {
    this.r = new AccountingRepository(":memory:", todayAt(today));
    this.app = buildApi(this.r, { __unsafeDisableAuthForTests: true });
    rec.result.today = today;
  }

  /** One HTTP call, recorded as a plain-English step with what the app answered. */
  async step(text: string, method: string, url: string, body?: unknown): Promise<CallResult> {
    const res = await this.app.inject({ method: method as "GET", url, ...(body === undefined ? {} : { payload: body as object }) });
    let parsed: any = undefined;
    try { parsed = res.json(); } catch { parsed = res.body; }
    const outcome = res.statusCode < 300 ? "done" : res.statusCode < 500 ? "refused" : "error";
    const message = outcome === "done" ? undefined : (parsed?.message ?? parsed?.error ?? String(res.body)).toString();
    this.rec.result.steps.push({ text, method, url, ...(body === undefined ? {} : { sent: body }), status: res.statusCode, outcome, ...(message === undefined ? {} : { message }) });
    return { status: res.statusCode, ok: outcome === "done", body: parsed };
  }

  /** Like step, but also returns the raw bytes and content type (for PDF / .xlsx / CSV exports). */
  async download(text: string, url: string): Promise<CallResult & { bytes: Buffer; contentType: string }> {
    const res = await this.app.inject({ method: "GET", url });
    const outcome = res.statusCode < 300 ? "done" : res.statusCode < 500 ? "refused" : "error";
    let message: string | undefined;
    if (outcome !== "done") { try { const j = res.json(); message = String(j.message ?? j.error); } catch { message = res.body.slice(0, 300); } }
    this.rec.result.steps.push({ text, method: "GET", url, status: res.statusCode, outcome, ...(message === undefined ? {} : { message }) });
    return { status: res.statusCode, ok: outcome === "done", body: undefined, bytes: res.rawPayload, contentType: String(res.headers["content-type"] ?? "") };
  }

  /** A setup call that must succeed (company, customer, item ...). Recorded too, so nothing is hidden. */
  async setup(text: string, method: string, url: string, body?: unknown): Promise<any> {
    const res = await this.step(text, method, url, body);
    if (!res.ok) throw new Error(`Setup step failed (${res.status}): ${text} -> ${JSON.stringify(res.body)}`);
    return res.body;
  }

  /** A read the app does for a screen (statement, list, report). Recorded as a step. */
  async read(text: string, url: string): Promise<any> {
    const res = await this.step(text, "GET", url);
    if (!res.ok) throw new Error(`Read failed (${res.status}): ${text} -> ${JSON.stringify(res.body)}`);
    return res.body;
  }

  async company(name = "Book Buddha Test Co", basis: "ACCRUAL" | "CASH" = "ACCRUAL"): Promise<void> {
    this.companyId = (await this.setup(`Create company "${name}" (${basis.toLowerCase()} basis)`, "POST", "/companies", { name, accountingBasis: basis })).id;
    this.businessId = (await this.setup(`Create business "Books"`, "POST", "/businesses", { companyId: this.companyId, name: "Books" })).id;
  }
  async customer(name: string): Promise<string> {
    return (await this.setup(`Create customer "${name}"`, "POST", "/customers", { companyId: this.companyId, name })).id;
  }
  async supplier(name: string): Promise<string> {
    return (await this.setup(`Create supplier "${name}"`, "POST", "/suppliers", { companyId: this.companyId, name })).id;
  }
  async item(name: string, extra: object = {}): Promise<string> {
    return (await this.setup(`Create item "${name}"`, "POST", "/items", { companyId: this.companyId, name, unit: "each", trackStock: false, ...extra })).id;
  }
  /** A bank account (e.g. SBI, HDFC). Returns its account code, which money routes take as moneyAccount. */
  async bank(name: string): Promise<string> {
    const body = await this.setup(`Create bank account "${name}"`, "POST", "/bank-accounts", { companyId: this.companyId, name, kind: "CURRENT" });
    return body.bankAccount.code;
  }

  /** Moves the app's "today" (e.g. to act in a later month). Recorded as a step. */
  moveToday(iso: string): void {
    moveToday(this.r, iso);
    this.rec.result.steps.push({ text: `App's "today" moved to ${d(iso)}` });
  }

  /** Reads the lines the app actually posted for one journal entry, straight from journal_lines. */
  journal(label: string, entryId: string): void {
    const lines = this.r.db.prepare(
      "SELECT jl.account AS account, COALESCE(ca.name, jl.account) AS name, jl.debit_paise AS dr, jl.credit_paise AS cr FROM journal_lines jl LEFT JOIN chart_accounts ca ON ca.code = jl.account AND ca.company_id = ? WHERE jl.journal_entry_id = ? ORDER BY jl.id",
    ).all(this.companyId, entryId) as Array<{ account: string; name: string; dr: number; cr: number }>;
    const head = this.r.db.prepare("SELECT entry_date FROM journal_entries WHERE id = ?").get(entryId) as { entry_date: string } | undefined;
    this.rec.result.journals.push({
      label, entryId, date: head?.entry_date ?? null,
      lines: lines.map((l) => ({ account: l.name, dr: l.dr ? rs(l.dr) : "", cr: l.cr ? rs(l.cr) : "" })),
    });
  }

  /** Every journal entry posted so far, oldest first (id + date + description), for finding entry ids. */
  entries(): Array<{ id: string; entry_date: string; description: string | null }> {
    return this.r.db.prepare("SELECT id, entry_date, description FROM journal_entries ORDER BY rowid").all() as Array<{ id: string; entry_date: string; description: string | null }>;
  }

  /** Records every journal entry posted since `mark` (from entryCount()), labelled. Use it to show
   *  what a step posted without guessing entry ids; a refused step shows "posted nothing". */
  journalsSince(mark: number, label: string): void {
    const rows = this.entries().slice(mark);
    if (rows.length === 0) { this.rec.result.journals.push({ label: `${label}: posted nothing`, entryId: "", date: null, lines: [] }); return; }
    rows.forEach((e, i) => this.journal(rows.length === 1 ? label : `${label} (${i + 1} of ${rows.length})`, e.id));
  }

  /** Number of journal entries, to show that a refused step posted nothing. */
  entryCount(): number {
    return (this.r.db.prepare("SELECT COUNT(*) AS n FROM journal_entries").get() as { n: number }).n;
  }

  async close(): Promise<void> {
    await this.app.close();
    this.r.close();
  }
}

export class Recorder {
  readonly result: CardResult;
  constructor(id: string, area: string) {
    this.result = { id, area, how: "API", today: "", steps: [], got: [], tables: [], journals: [], notes: [], files: [], ranAt: new Date().toISOString() };
  }
  /** How the card was driven, e.g. "API" or "API + repository (no route for X)". */
  how(text: string): void { this.result.how = text; }
  /** A figure the app gave, already in plain words / rupees. */
  got(label: string, value: string | number): void { this.result.got.push({ label, value: String(value) }); }
  table(title: string, columns: string[], rows: Array<Array<string | number>>): void {
    this.result.tables.push({ title, columns, rows: rows.map((r) => r.map(String)) });
  }
  note(text: string): void { this.result.notes.push(text); }
  /** Saves a file the app produced (e.g. a PDF export) under acceptance/results/files/ and lists it on the card. */
  file(label: string, fileName: string, content: Buffer | string): void {
    const safe = `${this.result.id}-${fileName}`.replace(/[^A-Za-z0-9._-]/g, "_");
    mkdirSync(join(RESULTS_DIR, "files"), { recursive: true });
    writeFileSync(join(RESULTS_DIR, "files", safe), content);
    this.result.files.push({ label, path: `files/${safe}` });
  }
  /** Starts a fresh in-memory world with the app's "today" pinned. */
  world(today: string): World { return new World(this, today); }
}

/** One area = one results file. `card` runs one workbook card and records it, never asserting figures. */
export function area(key: string): { card: (id: string, run: (rec: Recorder) => Promise<void>) => void } {
  const done: CardResult[] = [];
  afterAll(() => {
    mkdirSync(RESULTS_DIR, { recursive: true });
    done.sort((a, b) => a.id.localeCompare(b.id, "en", { numeric: true }));
    writeFileSync(join(RESULTS_DIR, `${key}.json`), JSON.stringify({ area: key, ranAt: new Date().toISOString(), cards: done }, null, 2));
  });
  return {
    card(id, run) {
      it(id, async () => {
        const rec = new Recorder(id, key);
        try {
          await run(rec);
        } catch (e) {
          rec.result.error = e instanceof Error ? (e.stack ?? e.message) : String(e);
          throw e;
        } finally {
          done.push(rec.result);
        }
      });
    },
  };
}

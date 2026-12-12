import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent, type ReactElement, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { useBusinessesQuery, useCompany, useCompanyQuery } from "../../app/BusinessSwitcher.js";
import { apiGet, apiPost } from "../../lib/api.js";
import { financialYearContaining, formatDate } from "./financialYear.js";
import { SetupFrame } from "./SetupFrame.js";

/**
 * First-run setup, five plain steps. Every step only ever ADDS: "Back" goes back to look and
 * never deletes. A step that finds its work already done (company exists, a business already
 * has a year) shows it read-only and simply lets you continue, so resuming never duplicates.
 */

const TOTAL_STEPS = 5;

interface FinancialYearRow {
  id: string;
  businessId: string;
  startsOn: string;
  endsOn: string;
}
interface AccountRow {
  code: string;
  name: string;
  type: string;
}
interface BankAccountRow {
  code: string;
  name: string;
  kind: string | null;
}

const ACCOUNT_TYPE_LABELS: Array<[string, string]> = [
  ["ASSET", "Assets"],
  ["LIABILITY", "Liabilities"],
  ["EQUITY", "Equity"],
  ["INCOME", "Income"],
  ["EXPENSE", "Expenses"],
];
const BANK_KINDS: Array<[string, string]> = [
  ["CURRENT", "Current account"],
  ["SAVINGS", "Savings account"],
  ["OVERDRAFT", "Overdraft account"],
  ["CASH_CREDIT", "Cash credit account"],
];

function messageOf(e: unknown): string {
  return e instanceof Error && e.message !== "" ? e.message : "Could not reach Book Buddha.";
}

interface StepProps {
  onNext(): void;
  onBack(): void;
}

function StepShell(props: {
  step: number;
  title: string;
  line: string;
  error: string | null;
  busy: boolean;
  continueLabel?: string;
  continueDisabled?: boolean;
  onBack?: () => void;
  onSubmit: () => void;
  children: ReactNode;
}): ReactElement {
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    props.onSubmit();
  };
  return (
    <SetupFrame>
      <form className="flex flex-col gap-6" onSubmit={submit} noValidate>
        <div className="flex flex-col gap-1">
          <p className="text-sm text-muted-foreground">{`Step ${props.step} of ${TOTAL_STEPS}`}</p>
          <h1 className="font-display text-2xl font-bold text-foreground">{props.title}</h1>
          <p className="text-sm text-muted-foreground">{props.line}</p>
        </div>
        <FieldGroup>{props.children}</FieldGroup>
        {props.error !== null && <FieldError>{props.error}</FieldError>}
        <div className="flex items-center gap-3">
          <Button type="submit" disabled={props.busy || props.continueDisabled === true}>
            {props.busy ? "Working…" : (props.continueLabel ?? "Continue")}
          </Button>
          {props.onBack !== undefined && (
            <Button type="button" variant="outline" onClick={props.onBack} disabled={props.busy}>
              Back
            </Button>
          )}
        </div>
      </form>
    </SetupFrame>
  );
}

function Loading({ text }: { text: string }): ReactElement {
  return (
    <SetupFrame>
      <p className="text-center text-sm text-muted-foreground">{text}</p>
    </SetupFrame>
  );
}

// ---- Step 1: company ----

function CompanyStep({ onNext }: StepProps): ReactElement {
  const qc = useQueryClient();
  const companies = useCompanyQuery();
  const existing = useCompany();
  const [name, setName] = useState("");
  const [basis, setBasis] = useState<"ACCRUAL" | "CASH">("ACCRUAL");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (): Promise<void> => {
    if (existing !== undefined) {
      onNext();
      return;
    }
    const trimmed = name.trim();
    if (trimmed === "") {
      setError("Enter the company name.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await apiPost("/companies", { name: trimmed, accountingBasis: basis });
      await qc.invalidateQueries({ queryKey: ["companies"] });
      onNext();
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  };

  if (companies.isPending) return <Loading text="Checking your books…" />;

  return (
    <StepShell
      step={1}
      title="Your company"
      line="The company is the legal entity that owns the books."
      error={error}
      busy={busy}
      onSubmit={() => void submit()}
    >
      {existing !== undefined ? (
        <p className="text-sm text-foreground">
          Company: <span className="font-medium">{existing.name}</span> (already created)
        </p>
      ) : (
        <>
          <Field>
            <FieldLabel htmlFor="company-name">Company name</FieldLabel>
            <Input
              id="company-name"
              value={name}
              autoComplete="off"
              onChange={(e) => setName(e.target.value)}
              disabled={busy}
            />
          </Field>
          <fieldset className="flex flex-col gap-2" disabled={busy}>
            <legend className="mb-2 text-sm font-medium text-foreground">How should profit be counted?</legend>
            <div className="flex items-start gap-2 text-sm text-foreground">
              <input
                type="radio"
                id="basis-accrual"
                name="basis"
                value="ACCRUAL"
                className="mt-1"
                checked={basis === "ACCRUAL"}
                onChange={() => setBasis("ACCRUAL")}
              />
              <label htmlFor="basis-accrual">When you invoice or are billed (accrual) — recommended</label>
            </div>
            <div className="flex items-start gap-2 text-sm text-foreground">
              <input
                type="radio"
                id="basis-cash"
                name="basis"
                value="CASH"
                className="mt-1"
                checked={basis === "CASH"}
                onChange={() => setBasis("CASH")}
              />
              <label htmlFor="basis-cash">When money is received or paid (cash)</label>
            </div>
            <FieldDescription>Most businesses use accrual. Ask your accountant if unsure.</FieldDescription>
          </fieldset>
        </>
      )}
    </StepShell>
  );
}

// ---- Step 2: businesses ----

interface NameField {
  key: number;
  value: string;
}

function BusinessesStep({ onNext, onBack }: StepProps): ReactElement {
  const qc = useQueryClient();
  const company = useCompany();
  const businessesQuery = useBusinessesQuery(company?.id ?? null);
  const existing = businessesQuery.data ?? [];
  const [fields, setFields] = useState<NameField[]>([{ key: 0, value: "" }]);
  const [nextKey, setNextKey] = useState(1);
  const [focusKey, setFocusKey] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setValue = (key: number, value: string): void =>
    setFields((fs) => fs.map((f) => (f.key === key ? { ...f, value } : f)));

  const submit = async (): Promise<void> => {
    if (company === undefined) return;
    const typed = fields.map((f) => f.value.trim());
    const entered = typed.filter((v) => v !== "");
    if (fields.length > 1 && entered.length !== typed.length) {
      setError("Fill in or remove the empty business name.");
      return;
    }
    if (existing.length === 0 && entered.length === 0) {
      setError("Enter at least one business name.");
      return;
    }
    const seen = new Set(existing.map((b) => b.name.trim().toLowerCase()));
    for (const n of entered) {
      const k = n.toLowerCase();
      if (seen.has(k)) {
        setError(`"${n}" is used more than once. Each business needs its own name.`);
        return;
      }
      seen.add(k);
    }
    setBusy(true);
    setError(null);
    const created = new Set<string>();
    try {
      for (const n of entered) {
        await apiPost("/businesses", { companyId: company.id, name: n });
        created.add(n);
      }
      await qc.invalidateQueries({ queryKey: ["businesses"] });
      onNext();
    } catch (e) {
      setError(messageOf(e));
      // Names that did get created now show above as existing; keep only the rest in the form.
      const remaining = fields.filter((f) => !created.has(f.value.trim()));
      setFields(remaining.length > 0 ? remaining : [{ key: nextKey, value: "" }]);
      setNextKey((k) => k + 1);
      await qc.invalidateQueries({ queryKey: ["businesses"] });
    } finally {
      setBusy(false);
    }
  };

  if (company === undefined || businessesQuery.isPending) return <Loading text="Checking your books…" />;

  return (
    <StepShell
      step={2}
      title="Your businesses"
      line="Each business keeps its own invoices and numbering, inside one company."
      error={error}
      busy={busy}
      onBack={onBack}
      onSubmit={() => void submit()}
    >
      {existing.length > 0 && (
        <ul className="flex flex-col gap-1 text-sm text-foreground" aria-label="Businesses already created">
          {existing.map((b) => (
            <li key={b.id} className="rounded-md bg-muted px-3 py-2">
              {b.name}
            </li>
          ))}
        </ul>
      )}
      {fields.map((f, i) => (
        <Field key={f.key}>
          <FieldLabel htmlFor={`business-${f.key}`}>{i === 0 ? "Business name" : `Business name ${i + 1}`}</FieldLabel>
          <div className="flex items-center gap-2">
            <Input
              id={`business-${f.key}`}
              value={f.value}
              autoComplete="off"
              autoFocus={f.key === focusKey}
              onChange={(e) => setValue(f.key, e.target.value)}
              disabled={busy}
            />
            {i > 0 && (
              <Button
                type="button"
                variant="outline"
                aria-label={`Remove business name ${i + 1}`}
                disabled={busy}
                onClick={() => setFields((fs) => fs.filter((x) => x.key !== f.key))}
              >
                Remove
              </Button>
            )}
          </div>
        </Field>
      ))}
      <div>
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => {
            setFields((fs) => [...fs, { key: nextKey, value: "" }]);
            setFocusKey(nextKey);
            setNextKey((k) => k + 1);
          }}
        >
          Add another business
        </Button>
      </div>
    </StepShell>
  );
}

// ---- Step 3: financial year ----

function FinancialYearStep({ onNext, onBack }: StepProps): ReactElement {
  const qc = useQueryClient();
  const company = useCompany();
  const businessesQuery = useBusinessesQuery(company?.id ?? null);
  const businesses = businessesQuery.data ?? [];
  const yearQueries = useQueries({
    queries: businesses.map((b) => ({
      queryKey: ["financial-years", b.id],
      queryFn: () => apiGet<FinancialYearRow[]>("/financial-years", { businessId: b.id }),
    })),
  });
  const today = useQuery({
    queryKey: ["settings-today"],
    queryFn: () => apiGet<{ today: string; source: string }>("/settings/today"),
  });
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const suggested = today.data === undefined ? "" : (financialYearContaining(today.data.today)?.startsOn ?? "");
  const date = picked ?? suggested;
  const range = financialYearContaining(date);
  const lacking = businesses.filter((_, i) => yearQueries[i]?.data?.length === 0);

  const submit = async (): Promise<void> => {
    if (lacking.length === 0) {
      onNext();
      return;
    }
    if (range === null) {
      setError("Choose the date your books start.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      for (const b of lacking) {
        await apiPost("/financial-years", { businessId: b.id, startsOn: range.startsOn, endsOn: range.endsOn });
      }
      await qc.invalidateQueries({ queryKey: ["financial-years"] });
      onNext();
    } catch (e) {
      setError(messageOf(e));
      await qc.invalidateQueries({ queryKey: ["financial-years"] });
    } finally {
      setBusy(false);
    }
  };

  if (company === undefined || businessesQuery.isPending || yearQueries.some((q) => q.isPending) || today.isPending) {
    return <Loading text="Checking your books…" />;
  }

  return (
    <StepShell
      step={3}
      title="Financial year"
      line="Indian financial years run from April to March."
      error={error}
      busy={busy}
      continueDisabled={lacking.length > 0 && range === null}
      onBack={onBack}
      onSubmit={() => void submit()}
    >
      {lacking.length === 0 ? (
        <p className="text-sm text-foreground">Every business already has a financial year.</p>
      ) : (
        <Field>
          <FieldLabel htmlFor="books-start">When do your books start?</FieldLabel>
          <Input
            id="books-start"
            type="date"
            value={date}
            onChange={(e) => setPicked(e.target.value)}
            disabled={busy}
          />
          {range !== null && (
            <FieldDescription>
              {`Financial year ${range.label}: ${formatDate(range.startsOn)} to ${formatDate(range.endsOn)}`}
            </FieldDescription>
          )}
          {today.isError && <FieldDescription>Could not read today's date. Choose the date yourself.</FieldDescription>}
        </Field>
      )}
    </StepShell>
  );
}

// ---- Step 4: chart of accounts ----

function AccountsStep({ onNext, onBack }: StepProps): ReactElement {
  const company = useCompany();
  const accounts = useQuery({
    queryKey: ["accounts", company?.id ?? null],
    queryFn: () => apiGet<AccountRow[]>("/accounts", { companyId: company?.id }),
    enabled: company !== undefined,
  });

  if (company === undefined || accounts.isPending) return <Loading text="Loading the chart of accounts…" />;

  const rows = accounts.data ?? [];
  const known = new Set(ACCOUNT_TYPE_LABELS.map(([t]) => t));
  const groups: Array<[string, AccountRow[]]> = [
    ...ACCOUNT_TYPE_LABELS.map(([t, label]): [string, AccountRow[]] => [label, rows.filter((a) => a.type === t)]),
    ["Other", rows.filter((a) => !known.has(a.type))],
  ];

  return (
    <StepShell
      step={4}
      title="Chart of accounts"
      line="This is the standard chart of accounts. You can add accounts later."
      error={accounts.isError ? messageOf(accounts.error) : null}
      busy={false}
      onBack={onBack}
      onSubmit={onNext}
    >
      {rows.length === 0 && !accounts.isError && (
        <p className="text-sm text-muted-foreground">There are no accounts yet.</p>
      )}
      <div className="flex max-h-96 flex-col gap-4 overflow-y-auto">
        {groups
          .filter(([, list]) => list.length > 0)
          .map(([label, list]) => (
            <section key={label} aria-label={label} className="flex flex-col gap-1">
              <h2 className="text-sm font-medium text-foreground">{label}</h2>
              <Separator />
              <ul className="flex flex-col text-sm">
                {list.map((a) => (
                  <li key={a.code} className="flex justify-between gap-3 py-1">
                    <span className="text-foreground">{a.name}</span>
                    <span className="text-muted-foreground">{a.code}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
      </div>
    </StepShell>
  );
}

// ---- Step 5: cash and bank ----

function BankStep({ onBack, onFinish }: { onBack(): void; onFinish(): Promise<void> }): ReactElement {
  const qc = useQueryClient();
  const company = useCompany();
  const banks = useQuery({
    queryKey: ["bank-accounts", company?.id ?? null],
    queryFn: () => apiGet<{ bankAccounts: BankAccountRow[] }>("/bank-accounts", { companyId: company?.id }),
    enabled: company !== undefined,
  });
  const businessesQuery = useBusinessesQuery(company?.id ?? null);
  const yearQueries = useQueries({
    queries: (businessesQuery.data ?? []).map((b) => ({
      queryKey: ["financial-years", b.id],
      queryFn: () => apiGet<FinancialYearRow[]>("/financial-years", { businessId: b.id }),
    })),
  });
  // The year chosen in step 3 (or, on resume, the latest year that already exists); none known: no year part.
  const latestStart = yearQueries
    .flatMap((q) => q.data ?? [])
    .map((y) => y.startsOn)
    .sort()
    .pop();
  const yearLabel = latestStart === undefined ? undefined : financialYearContaining(latestStart)?.label;
  const numberingExample = yearLabel === undefined ? "INV-001" : `INV-001/${yearLabel.slice(2)}`;
  const [name, setName] = useState("");
  const [kind, setKind] = useState("CURRENT");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const add = async (): Promise<void> => {
    if (company === undefined) return;
    const trimmed = name.trim();
    if (trimmed === "") {
      setError("Enter a name for the bank account.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await apiPost("/bank-accounts", { companyId: company.id, name: trimmed, kind });
      setName("");
      await qc.invalidateQueries({ queryKey: ["bank-accounts"] });
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  };

  const finish = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await onFinish();
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
    }
  };

  if (company === undefined || banks.isPending) return <Loading text="Checking your books…" />;

  const list = banks.data?.bankAccounts ?? [];

  return (
    <StepShell
      step={5}
      title="Cash and bank"
      line="Cash is ready to use."
      error={error ?? (banks.isError ? messageOf(banks.error) : null)}
      busy={busy}
      continueLabel="Finish"
      onBack={onBack}
      onSubmit={() => void finish()}
    >
      {list.length > 0 && (
        <ul className="flex flex-col gap-1 text-sm text-foreground" aria-label="Bank accounts">
          {list.map((b) => (
            <li key={b.code} className="rounded-md bg-muted px-3 py-2">
              {b.name}
            </li>
          ))}
        </ul>
      )}
      <fieldset className="flex flex-col gap-3" disabled={busy}>
        <legend className="mb-2 text-sm font-medium text-foreground">Add a bank account (optional)</legend>
        <Field>
          <FieldLabel htmlFor="bank-name">Bank account name</FieldLabel>
          <Input
            id="bank-name"
            value={name}
            autoComplete="off"
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void add();
              }
            }}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="bank-kind">Kind</FieldLabel>
          <Select id="bank-kind" value={kind} onChange={(e) => setKind(e.target.value)}>
            {BANK_KINDS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <div>
          <Button type="button" variant="outline" onClick={() => void add()}>
            Add bank account
          </Button>
        </div>
      </fieldset>
      <FieldDescription>{`Documents are numbered for you, for example ${numberingExample}.`}</FieldDescription>
    </StepShell>
  );
}

// ---- The wizard ----

export function SetupWizard({
  initialStep,
  onFinish,
}: {
  initialStep: number;
  onFinish: () => void;
}): ReactElement {
  const qc = useQueryClient();
  const [step, setStep] = useState(Math.min(Math.max(initialStep, 1), TOTAL_STEPS));
  const next = (): void => setStep((s) => Math.min(s + 1, TOTAL_STEPS));
  const back = (): void => setStep((s) => Math.max(s - 1, 1));

  const finish = async (): Promise<void> => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["companies"] }),
      qc.invalidateQueries({ queryKey: ["businesses"] }),
      qc.invalidateQueries({ queryKey: ["financial-years"] }),
    ]);
    onFinish();
  };

  switch (step) {
    case 1:
      return <CompanyStep onNext={next} onBack={back} />;
    case 2:
      return <BusinessesStep onNext={next} onBack={back} />;
    case 3:
      return <FinancialYearStep onNext={next} onBack={back} />;
    case 4:
      return <AccountsStep onNext={next} onBack={back} />;
    default:
      return <BankStep onBack={back} onFinish={finish} />;
  }
}

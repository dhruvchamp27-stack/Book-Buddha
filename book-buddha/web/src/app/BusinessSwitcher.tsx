import { useQuery } from "@tanstack/react-query";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
} from "react";
import { apiGet } from "../lib/api.js";
import { BusinessIcon, CheckIcon, ChevronDownIcon } from "../ui/icons.js";

export interface Company {
  id: string;
  name: string;
  accountingBasis: string;
}
export interface Business {
  id: string;
  companyId: string;
  name: string;
}

const STORAGE_KEY = "bb.businessId";
export const FOCUS_RING =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

export interface CurrentBusiness {
  companyId: string | null;
  /** null = All businesses */
  businessId: string | null;
  setBusinessId(id: string | null): void;
}

const CurrentBusinessContext = createContext<CurrentBusiness | null>(null);

/** The first company by name (the app is single-company for now), or undefined while loading / none. */
export function useCompanyQuery() {
  return useQuery({ queryKey: ["companies"], queryFn: () => apiGet<Company[]>("/companies") });
}

export function useCompany(): Company | undefined {
  const { data } = useCompanyQuery();
  return useMemo(
    () => (data && data.length > 0 ? [...data].sort((a, b) => a.name.localeCompare(b.name))[0] : undefined),
    [data],
  );
}

export function useBusinessesQuery(companyId: string | null) {
  return useQuery({
    queryKey: ["businesses", companyId],
    queryFn: () => apiGet<Business[]>("/businesses", { companyId: companyId ?? undefined }),
    enabled: companyId !== null,
  });
}

export function useBusinesses(companyId: string | null): Business[] | undefined {
  const q = useBusinessesQuery(companyId);
  return q.isError ? undefined : q.data;
}

function readStored(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function BusinessProvider({ children }: { children: ReactNode }): ReactElement {
  const company = useCompany();
  const companyId = company?.id ?? null;
  const businesses = useBusinesses(companyId);
  const [businessId, setId] = useState<string | null>(readStored);

  const setBusinessId = useCallback((id: string | null) => {
    setId(id);
    try {
      if (id === null) localStorage.removeItem(STORAGE_KEY);
      else localStorage.setItem(STORAGE_KEY, id);
    } catch {
      // storage unavailable: the choice lasts for this visit only
    }
  }, []);

  // Only once the list has LOADED and lacks the remembered id does it fall back to "All businesses"
  // (and clear bb.businessId). While loading or failed, the stored id is kept: scope is never widened silently.
  useEffect(() => {
    if (businessId !== null && businesses && !businesses.some((b) => b.id === businessId)) setBusinessId(null);
  }, [businessId, businesses, setBusinessId]);

  const value = useMemo(() => ({ companyId, businessId, setBusinessId }), [companyId, businessId, setBusinessId]);
  return <CurrentBusinessContext.Provider value={value}>{children}</CurrentBusinessContext.Provider>;
}

export function useCurrentBusiness(): CurrentBusiness {
  const ctx = useContext(CurrentBusinessContext);
  if (!ctx) throw new Error("useCurrentBusiness must be used inside the app shell");
  return ctx;
}

export function BusinessSwitcher({ collapsed }: { collapsed: boolean }): ReactElement {
  const { companyId, businessId, setBusinessId } = useCurrentBusiness();
  const company = useCompany();
  const companyQuery = useCompanyQuery();
  const businessesQuery = useBusinessesQuery(companyId);
  const businesses = (businessesQuery.isError ? undefined : businessesQuery.data) ?? [];
  const failed = companyQuery.isError || businessesQuery.isError;
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const current = businesses.find((b) => b.id === businessId);
  let currentName = current?.name ?? "All businesses";
  if (businessId !== null && !current) {
    currentName = businessesQuery.isError ? "Business list unavailable" : "Loading…";
  }
  const retry = (): void => {
    if (companyQuery.isError) void companyQuery.refetch();
    if (businessesQuery.isError) void businessesQuery.refetch();
  };

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent): void => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  // Move focus to the chosen (or first) option when the list opens.
  useEffect(() => {
    if (!open) return;
    const options = wrapRef.current?.querySelectorAll<HTMLElement>('[role="option"]');
    const selected = wrapRef.current?.querySelector<HTMLElement>('[role="option"][aria-selected="true"]');
    (selected ?? options?.[0])?.focus();
  }, [open]);

  const onListKey = (e: KeyboardEvent<HTMLDivElement>): void => {
    const options = [...(wrapRef.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])];
    const i = options.indexOf(document.activeElement as HTMLElement);
    if (e.key === "Escape") {
      e.preventDefault();
      close(true);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      options[(i + 1) % options.length]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      options[(i - 1 + options.length) % options.length]?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      options[0]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      options[options.length - 1]?.focus();
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  };

  const choose = (id: string | null): void => {
    setBusinessId(id);
    close(true);
  };

  const optionClass = `flex min-h-9 w-full items-center gap-2 rounded-md px-3 text-left text-body hover:bg-surface-sunken ${FOCUS_RING}`;

  return (
    <div ref={wrapRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-label={`Switch business: ${currentName}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        title={collapsed ? `${company?.name ?? "Business"}: ${currentName}` : undefined}
        onClick={() => setOpen((o) => !o)}
        className={`flex w-full items-center gap-2 rounded-md border bg-bg px-3 py-2 text-left text-text ${FOCUS_RING} ${
          collapsed ? "h-9 justify-center border-transparent bg-transparent p-0" : "border-border"
        }`}
      >
        <BusinessIcon size={16} />
        {!collapsed && (
          <>
            <span className="flex min-w-0 flex-1 flex-col">
              {company && !companyQuery.isError && <span className="truncate text-caption text-text-muted" title={company.name}>{company.name}</span>}
              <span className="truncate text-body-medium" title={currentName}>{currentName}</span>
            </span>
            <ChevronDownIcon size={16} />
          </>
        )}
      </button>
      {failed && (
        <button
          type="button"
          onClick={retry}
          title="Couldn't load your businesses"
          aria-label="Retry loading businesses"
          className={`mt-1 w-full rounded-md px-3 text-left text-small text-danger underline hover:bg-surface-sunken ${FOCUS_RING}`}
        >
          {collapsed ? "Retry" : "Couldn't load businesses. Retry"}
        </button>
      )}
      {open && (
        <div
          role="listbox"
          aria-label="Businesses"
          onKeyDown={onListKey}
          className="absolute left-0 top-full z-30 mt-1 w-60 rounded-md border border-border bg-surface p-1 shadow-md"
        >
          {[{ id: null as string | null, name: "All businesses" }, ...businesses].map((b) => {
            const selected = b.id === businessId;
            return (
              <button
                key={b.id ?? "all"}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => choose(b.id)}
                className={optionClass}
              >
                <span className="min-w-0 flex-1 truncate">{b.name}</span>
                {selected && <CheckIcon size={16} className="text-primary" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

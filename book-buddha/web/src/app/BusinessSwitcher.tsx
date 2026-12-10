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
import { Popover } from "radix-ui";
import { Tip } from "../components/ui/tooltip.js";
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
  const listRef = useRef<HTMLDivElement>(null);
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

  // Move focus to the chosen (or first) option when the list opens.
  const focusFirst = (e: Event): void => {
    e.preventDefault();
    const list = listRef.current;
    const selected = list?.querySelector<HTMLElement>('[role="option"][aria-selected="true"]');
    (selected ?? list?.querySelector<HTMLElement>('[role="option"]'))?.focus();
  };

  const onListKey = (e: KeyboardEvent<HTMLDivElement>): void => {
    const options = [...(listRef.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])];
    const i = options.indexOf(document.activeElement as HTMLElement);
    if (e.key === "ArrowDown") {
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
      // Close and hand focus back to the button; the next Tab then moves on from there.
      e.preventDefault();
      close(true);
    }
  };

  const choose = (id: string | null): void => {
    setBusinessId(id);
    close(true);
  };

  const optionClass = `flex min-h-9 w-full items-center gap-2 rounded-md px-3 text-left text-body hover:bg-surface-sunken ${FOCUS_RING}`;

  const triggerLabel = collapsed ? `${company?.name ?? "Business"}: ${currentName}` : undefined;

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <div className="relative">
        <Tip label={triggerLabel} side="right">
          <Popover.Anchor asChild>
            <button
              ref={triggerRef}
              type="button"
              aria-label={`Switch business: ${currentName}`}
              aria-haspopup="listbox"
              aria-expanded={open}
              onClick={() => setOpen((o) => !o)}
              className={`flex items-center gap-2 rounded-md border text-left text-text ${FOCUS_RING} ${
                collapsed
                  ? "size-8 justify-center border-transparent bg-transparent hover:bg-surface-sunken"
                  : "w-full border-border bg-bg px-3 py-2"
              }`}
            >
              <BusinessIcon size={16} />
              {!collapsed && (
                <>
                  <span className="flex min-w-0 flex-1 flex-col">
                    {company && !companyQuery.isError && (
                      <Tip whenTruncated label={company.name}>
                        <span className="truncate text-caption text-text-muted">{company.name}</span>
                      </Tip>
                    )}
                    <Tip whenTruncated label={currentName}>
                      <span className="truncate text-body-medium">{currentName}</span>
                    </Tip>
                  </span>
                  <ChevronDownIcon size={16} />
                </>
              )}
            </button>
          </Popover.Anchor>
        </Tip>
        {failed && (
          <Tip label="Couldn't load your businesses">
            <button
              type="button"
              onClick={retry}
              aria-label="Retry loading businesses"
              className={`mt-1 w-full rounded-md px-3 text-left text-small text-danger underline hover:bg-surface-sunken ${FOCUS_RING}`}
            >
              {collapsed ? "Retry" : "Couldn't load businesses. Retry"}
            </button>
          </Tip>
        )}
      </div>
      <Popover.Portal>
        <Popover.Content
          side={collapsed ? "right" : "bottom"}
          align="start"
          sideOffset={4}
          onOpenAutoFocus={focusFirst}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            triggerRef.current?.focus();
          }}
          // Pressing the button again is a toggle, not "click outside then reopen".
          onInteractOutside={(e) => {
            if (triggerRef.current?.contains(e.target as Node)) e.preventDefault();
          }}
          className="z-50 w-60 rounded-md border border-border bg-surface p-1 shadow-md outline-none"
        >
          <div ref={listRef} role="listbox" aria-label="Businesses" onKeyDown={onListKey}>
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
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

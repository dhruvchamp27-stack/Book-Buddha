import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ReactElement } from "react";
import { Tip } from "../components/ui/tooltip.js";
import { apiGet, apiPost } from "../lib/api.js";
import { formatDate } from "../lib/format.js";
import { endSession } from "../session.js";
import { HelpIcon, LockIcon, MenuIcon, SearchIcon } from "../ui/icons.js";
import { FOCUS_RING } from "./BusinessSwitcher.js";
import { IdleSignOut } from "./IdleSignOut.js";

/** India financial year (April to March) for an ISO date: "FY 2025-26" for 1 Apr 2025 to 31 Mar 2026. */
export function fyLabel(isoDate: string): string {
  const year = Number(isoDate.slice(0, 4));
  const month = Number(isoDate.slice(5, 7));
  const start = month >= 4 ? year : year - 1;
  return `FY ${start}-${String(start + 1).slice(-2)}`;
}

const iconButton = `inline-flex size-9 items-center justify-center rounded-md text-text-muted hover:bg-surface-sunken hover:text-text ${FOCUS_RING}`;

export function TopBar({ onOpenMenu }: { onOpenMenu?: () => void }): ReactElement {
  const searchRef = useRef<HTMLInputElement>(null);
  const [tip, setTip] = useState(false);
  const [locking, setLocking] = useState(false);
  const today = useQuery({
    queryKey: ["settings", "today"],
    queryFn: () => apiGet<{ today: string; source: string }>("/settings/today"),
  });

  // Ctrl K jumps to the search box.
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const lock = async (): Promise<void> => {
    setLocking(true);
    try {
      await apiPost("/auth/logout", {});
    } catch {
      // the local session is ended below regardless
    } finally {
      endSession();
    }
  };

  return (
    <header className="sticky top-0 z-20 flex flex-wrap items-center gap-4 border-b border-border bg-bg px-ds-4 py-3 md:px-ds-6 xl:px-ds-8">
      <IdleSignOut />
      {onOpenMenu && (
        <button type="button" aria-label="Open menu" onClick={onOpenMenu} className={iconButton}>
          <MenuIcon />
        </button>
      )}
      <div className="relative flex max-w-[560px] flex-[1_1_320px]">
        <label className="flex h-9 w-full items-center gap-2 rounded-md border border-border-strong bg-surface px-3 text-text-muted shadow-sm focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary">
          <SearchIcon size={16} />
          <span className="sr-only">Search everything</span>
          <input
            ref={searchRef}
            type="search"
            placeholder="Search customers, items, invoices, reports…"
            aria-describedby={tip ? "search-tip" : undefined}
            onFocus={() => setTip(true)}
            onBlur={() => setTip(false)}
            onMouseEnter={() => setTip(true)}
            onMouseLeave={() => {
              if (document.activeElement !== searchRef.current) setTip(false);
            }}
            className="min-w-0 flex-1 border-0 bg-transparent text-body text-text caret-primary outline-0"
          />
          <kbd className="rounded-sm border border-border bg-surface-sunken px-1.5 text-caption text-text-muted">
            Ctrl K
          </kbd>
        </label>
        {tip && (
          <div
            id="search-tip"
            role="tooltip"
            className="absolute left-0 top-full z-30 mt-1 rounded-md bg-text px-3 py-1 text-small text-primary-contrast shadow-md"
          >
            Coming soon
          </div>
        )}
      </div>
      <div className="ml-auto flex items-center gap-2">
        {today.isError && (
          <Tip label="Couldn't load today's date. Click to retry">
            <button
              type="button"
              onClick={() => void today.refetch()}
              aria-label="Couldn't load today's date. Retry"
              className={`inline-flex items-center rounded-pill bg-danger-tint px-3 py-0.5 text-caption text-danger ${FOCUS_RING}`}
            >
              FY —
            </button>
          </Tip>
        )}
        {!today.isError && today.data && (
          <Tip label={today.data.source === "set" ? "Today's date is set by hand in Settings" : undefined}>
            <span className="inline-flex items-center rounded-pill bg-neutral-tint px-3 py-0.5 text-caption text-neutral">
              {`${formatDate(today.data.today)} · ${fyLabel(today.data.today)}`}
            </span>
          </Tip>
        )}
        <button type="button" aria-label="Help" className={iconButton}>
          <HelpIcon />
        </button>
        <button
          type="button"
          aria-label="Lock the app"
          disabled={locking}
          onClick={() => void lock()}
          className={iconButton}
        >
          <LockIcon />
        </button>
        <span
          role="img"
          aria-label="Signed in as owner"
          className="inline-flex size-8 items-center justify-center rounded-pill bg-primary text-[13px] font-semibold text-primary-contrast"
        >
          OW
        </span>
      </div>
    </header>
  );
}

import { Star } from "lucide-react";
import { useMemo, useState, type ReactElement } from "react";
import { Link } from "react-router";
import { Input } from "@/components/ui/input";
import { Tip } from "../../../components/ui/tooltip.js";
import { REPORTS, REPORT_GROUPS, findReport, reportPath, type ReportDef } from "../catalogue.js";
import { useCurrentBusiness } from "../../../app/BusinessSwitcher.js";
import { useSavedReports } from "../viewer/savedReports.js";
import { useFavourites } from "./favourites.js";
import { SavedReportsCard } from "./SavedReportsCard.js";

function matches(r: ReportDef, needle: string): boolean {
  return needle === "" || r.title.toLowerCase().includes(needle) || r.description.toLowerCase().includes(needle);
}

function ReportRow({ report, starred, onToggle }: { report: ReportDef; starred: boolean; onToggle: () => void }): ReactElement {
  // `popped` is set only by a click that stars the report, so the pop plays at that moment and not on every load.
  const [popped, setPopped] = useState(false);
  return (
    <li className="flex items-center gap-ds-2 py-ds-1">
      <button
        type="button"
        aria-pressed={starred}
        aria-label={starred ? `Remove ${report.title} from favourites` : `Add ${report.title} to favourites`}
        onClick={() => {
          setPopped(!starred);
          onToggle();
        }}
        onAnimationEnd={() => setPopped(false)}
        className={`inline-flex size-6 shrink-0 items-center justify-center rounded-full text-text-muted hover:bg-hover-tint hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${popped ? "star-ring" : ""}`}
      >
        {/* Green star (S50-7): the brand green, filled when starred. */}
        <Star size={16} aria-hidden="true" className={`${starred ? "fill-primary text-primary" : ""} ${popped ? "star-pop" : ""}`} />
      </button>
      <Tip label={report.description} side="right">
        <Link
          to={reportPath(report)}
          className="min-w-0 truncate text-body text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          {report.title}
        </Link>
      </Tip>
    </li>
  );
}

function Card({ title, children }: { title: string; children: ReactElement }): ReactElement {
  return (
    <section aria-label={title} className="rounded-lg border border-border bg-surface p-ds-4">
      <h2 className="m-0 mb-ds-2 text-h3">{title}</h2>
      {children}
    </section>
  );
}

/** /reports: find a report, star the ones you use most, open one. */
export function ReportsHubPage(): ReactElement {
  const [search, setSearch] = useState("");
  const { favourites, isFavourite, toggle } = useFavourites();
  const needle = search.trim().toLowerCase();
  const { companyId } = useCurrentBusiness();
  const savedQuery = useSavedReports(companyId);
  const savedMatches = useMemo(
    () => (savedQuery.data ?? []).filter((r) => needle === "" || r.name.toLowerCase().includes(needle)),
    [savedQuery.data, needle],
  );

  const visible = useMemo(() => REPORTS.filter((r) => matches(r, needle)), [needle]);
  const favouriteReports = favourites.map((k) => findReport(k)).filter((r): r is ReportDef => r !== undefined && matches(r, needle));

  return (
    <div className="flex flex-col gap-ds-6">
      <h1 className="m-0 text-h1">Reports</h1>
      <div className="flex max-w-md flex-col gap-1">
        <label htmlFor="reports-search" className="text-small text-text-muted">
          Find a report
        </label>
        <Input id="reports-search" type="search" autoComplete="off" placeholder="Search reports" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      <div className="grid grid-cols-1 gap-ds-4 lg:grid-cols-2">
        <Card title="Favourites">
          {favouriteReports.length === 0 ? (
            <p className="m-0 text-small text-text-muted">
              {favourites.length === 0 ? "Click the star next to a report to keep it here." : "No favourite matches your search."}
            </p>
          ) : (
            <ul className="m-0 list-none p-0">
              {favouriteReports.map((r) => (
                <ReportRow key={r.key} report={r} starred onToggle={() => toggle(r.key)} />
              ))}
            </ul>
          )}
        </Card>
        <SavedReportsCard reports={savedMatches} companyId={companyId} searching={needle !== ""} />
        {REPORT_GROUPS.map((group) => {
          const rows = visible.filter((r) => r.group === group);
          if (rows.length === 0) return null;
          return (
            <Card key={group} title={group}>
              <ul className="m-0 list-none p-0">
                {rows.map((r) => (
                  <ReportRow key={r.key} report={r} starred={isFavourite(r.key)} onToggle={() => toggle(r.key)} />
                ))}
              </ul>
            </Card>
          );
        })}
      </div>
      {visible.length === 0 && savedMatches.length === 0 && <p className="m-0 text-body text-text-muted">No report matches “{search.trim()}”.</p>}
    </div>
  );
}

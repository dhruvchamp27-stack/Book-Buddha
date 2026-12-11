import { useState, type ReactElement } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCurrentBusiness } from "../../../app/BusinessSwitcher.js";
import { useProject, useProjectSummary, type Basis, type ProjectRecord } from "../api.js";
import { DetailsTab } from "./DetailsTab.js";
import { FilesTab } from "./FilesTab.js";
import { OverviewTab } from "./OverviewTab.js";
import { ProjectHeader } from "./ProjectHeader.js";
import { TransactionsTab } from "./TransactionsTab.js";

const TABS = ["overview", "transactions", "details", "files"] as const;
type TabName = (typeof TABS)[number];
const isTab = (value: string | null): value is TabName => TABS.some((t) => t === value);

/** One project: header, then Overview, Transactions, Details and Files. The tab is kept in the address (?tab=). */
export function ProjectPage({ onEdit }: { onEdit?: (project: ProjectRecord) => void }): ReactElement {
  const { projectId = "" } = useParams();
  const { companyId } = useCurrentBusiness();
  const [params, setParams] = useSearchParams();
  const [basis, setBasis] = useState<Basis>("ACCRUAL");
  const project = useProject(projectId);
  // The Details tab and the header read the same query; the summary row feeds the Overview cards.
  const summary = useProjectSummary(companyId, basis);
  const tabParam = params.get("tab");
  const tab: TabName = isTab(tabParam) ? tabParam : "overview";

  if (project.isPending) {
    return (
      <p role="status" className="m-0 p-ds-8 text-body text-text-muted">
        Loading project…
      </p>
    );
  }
  if (project.isError) {
    return (
      <div role="alert" className="flex flex-col gap-ds-2 p-ds-8">
        <p className="m-0 text-body text-danger">This project could not be opened. It may not exist, or the server is not reachable.</p>
        <Link to="/projects" className="text-body text-primary underline">
          Back to all projects
        </Link>
      </div>
    );
  }
  const record = project.data;
  const row = summary.data?.find((r) => r.projectId === record.id);

  return (
    <div className="flex flex-col gap-ds-6 p-ds-8">
      <ProjectHeader project={record} {...(onEdit ? { onEdit } : {})} />
      <Tabs
        value={tab}
        onValueChange={(next) => {
          const copy = new URLSearchParams(params);
          copy.set("tab", next);
          setParams(copy, { replace: true });
        }}
      >
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="transactions">Transactions</TabsTrigger>
          <TabsTrigger value="details">Details</TabsTrigger>
          <TabsTrigger value="files">Files</TabsTrigger>
        </TabsList>
        <TabsContent value="overview">
          <OverviewTab project={record} basis={basis} onBasis={setBasis} summaryRow={row} summaryFailed={summary.isError} />
        </TabsContent>
        <TabsContent value="transactions">
          <TransactionsTab project={record} />
        </TabsContent>
        <TabsContent value="details">
          <DetailsTab project={record} {...(onEdit ? { onEdit } : {})} />
        </TabsContent>
        <TabsContent value="files">
          <FilesTab projectId={record.id} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

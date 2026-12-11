import { useState, type ReactElement } from "react";
import { useCurrentBusiness } from "../../app/BusinessSwitcher.js";
import { ProjectFormPanel } from "./form/ProjectFormPanel.js";
import type { ProjectRecord } from "./api.js";
import { ProjectPage } from "./view/ProjectPage.js";

/** /projects/:projectId: the project page, with Edit opening the project form in its side panel. Saving refreshes the page. */
export function ProjectDetailRoute(): ReactElement {
  const { companyId } = useCurrentBusiness();
  const [editing, setEditing] = useState<ProjectRecord | null>(null);
  return (
    <>
      <ProjectPage onEdit={setEditing} />
      {companyId !== null && editing !== null && (
        <ProjectFormPanel open companyId={companyId} project={editing} onClose={() => setEditing(null)} onSaved={() => setEditing(null)} />
      )}
    </>
  );
}

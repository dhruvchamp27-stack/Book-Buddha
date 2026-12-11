import type { ReactElement } from "react";
import { AttachmentDrop } from "@/components/ui/attachment-drop";
import { AttachmentList } from "@/components/ui/attachment-list";

/** Files kept with the project (entity type PROJECT): upload, list, download, remove. */
export function FilesTab({ projectId }: { projectId: string }): ReactElement {
  return (
    <section aria-label="Project files" className="flex max-w-[640px] flex-col gap-ds-4">
      <AttachmentDrop entityType="PROJECT" entityId={projectId} />
      <AttachmentList entityType="PROJECT" entityId={projectId} />
    </section>
  );
}

import { useState, type ReactElement } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { useCustomers } from "../../customers/api.js";
import { useAppToday } from "../../invoices/api.js";
import {
  PROJECT_STATUSES,
  STATUS_WORDS,
  useCreateProject,
  useUpdateProject,
  type NewProjectBody,
  type ProjectPatchBody,
  type ProjectRecord,
  type ProjectStatus,
} from "../api.js";

export const END_BEFORE_START = "The end date can't be before the start date.";

interface Values {
  name: string;
  customerId: string;
  startsAt: string;
  endsAt: string;
  status: ProjectStatus;
  notes: string;
}

const isoDay = (s: string | null | undefined): string => (s ? s.slice(0, 10) : "");

function initialValues(project: ProjectRecord | undefined): Values {
  return {
    name: project?.name ?? "",
    customerId: project?.customerId ?? "",
    startsAt: isoDay(project?.startsAt),
    endsAt: isoDay(project?.endsAt),
    status: project?.status ?? "IN_PROGRESS",
    notes: project?.notes ?? "",
  };
}

/** The fields that differ from the saved project, as a PATCH body. A cleared date or note is sent as null. */
function changedFields(project: ProjectRecord, v: Values): ProjectPatchBody {
  const was = initialValues(project);
  const patch: ProjectPatchBody = {};
  const name = v.name.trim();
  if (name !== was.name) patch.name = name;
  if (v.customerId !== was.customerId) patch.customerId = v.customerId;
  if (v.startsAt !== was.startsAt) patch.startsAt = v.startsAt === "" ? null : v.startsAt;
  if (v.endsAt !== was.endsAt) patch.endsAt = v.endsAt === "" ? null : v.endsAt;
  if (v.status !== was.status) patch.status = v.status;
  const notes = v.notes.trim();
  if (notes !== was.notes.trim()) patch.notes = notes === "" ? null : notes;
  return patch;
}

/** New project (no `project`) or edit one. Saved by the server; nothing is worked out here. */
export function ProjectFormPanel(props: {
  open: boolean;
  companyId: string;
  project?: ProjectRecord;
  onClose: () => void;
  onSaved: (id: string) => void;
}): ReactElement | null {
  return (
    <Sheet open={props.open} onOpenChange={() => undefined}>
      {props.open && <Body {...props} />}
    </Sheet>
  );
}

function Body({ companyId, project, onClose, onSaved }: { companyId: string; project?: ProjectRecord; onClose: () => void; onSaved: (id: string) => void }): ReactElement {
  const editing = project !== undefined;
  const today = useAppToday() ?? "";
  const customers = useCustomers(companyId);
  const create = useCreateProject();
  const update = useUpdateProject(project?.id ?? "");
  const [values, setValues] = useState<Values>(() => initialValues(project));
  const [errors, setErrors] = useState<Partial<Record<"name" | "customerId" | "endsAt", string>>>({});
  const [top, setTop] = useState<string | undefined>(undefined);
  const [asking, setAsking] = useState(false);
  const busy = create.isPending || update.isPending;

  const was = initialValues(project);
  const dirty = (Object.keys(was) as Array<keyof Values>).some((k) => values[k] !== was[k]);

  const set = <K extends keyof Values>(key: K, value: Values[K]): void => {
    setValues((v) => ({ ...v, [key]: value }));
    setTop(undefined);
    if (key === "name" || key === "customerId") setErrors((e) => ({ ...e, [key]: undefined }));
    if (key === "startsAt" || key === "endsAt") setErrors((e) => ({ ...e, endsAt: undefined }));
  };

  function requestClose(): void {
    if (busy) return;
    if (dirty) setAsking(true);
    else onClose();
  }

  async function save(): Promise<void> {
    if (busy) return;
    const next: typeof errors = {};
    if (values.name.trim() === "") next.name = "Enter a name for the project.";
    if (values.customerId === "") next.customerId = "Choose the customer this project is for.";
    if (values.startsAt !== "" && values.endsAt !== "" && values.endsAt < values.startsAt) next.endsAt = END_BEFORE_START;
    setErrors(next);
    const first = (["name", "customerId", "endsAt"] as const).find((k) => next[k] !== undefined);
    if (first !== undefined) {
      setTop(undefined);
      document.getElementById(first === "name" ? "project-name" : first === "customerId" ? "project-customer" : "project-end")?.focus();
      return;
    }
    try {
      if (project === undefined) {
        const body: NewProjectBody = { companyId, customerId: values.customerId, name: values.name.trim(), status: values.status };
        if (values.startsAt !== "") body.startsAt = values.startsAt;
        if (values.endsAt !== "") body.endsAt = values.endsAt;
        if (values.notes.trim() !== "") body.notes = values.notes.trim();
        const made = await create.mutateAsync(body);
        toast.success(`Project "${body.name}" created.`);
        onSaved(made.id);
        return;
      }
      const patch = changedFields(project, values);
      if (Object.keys(patch).length > 0) {
        await update.mutateAsync(patch);
        toast.success("Project saved.");
      }
      onSaved(project.id);
    } catch (error) {
      setTop(error instanceof Error ? error.message : "Something went wrong. Try again.");
    }
  }

  const label = "text-small text-text-muted";
  const star = <span aria-hidden="true" className="text-danger"> *</span>;
  const list = customers.data ?? [];

  return (
    <SheetContent
      aria-describedby="project-form-intro"
      onEscapeKeyDown={(e) => { e.preventDefault(); requestClose(); }}
      onInteractOutside={(e) => { e.preventDefault(); requestClose(); }}
    >
      <SheetHeader>
        <div className="flex flex-col gap-1">
          <SheetTitle>{editing ? "Edit project" : "New project"}</SheetTitle>
          <SheetDescription id="project-form-intro">
            {editing ? "Change the project's details." : "A project groups one customer's invoices, bills and expenses so you can see its profit."}
          </SheetDescription>
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={requestClose} disabled={busy}>Close</Button>
      </SheetHeader>
      <SheetBody className="flex flex-col gap-ds-4">
        {top !== undefined && (
          <p role="alert" className="m-0 rounded-md border border-danger bg-danger-tint px-ds-3 py-ds-2 text-small text-danger">{top}</p>
        )}
        <div className="flex flex-col gap-1">
          <label htmlFor="project-name" className={label}>Name{star}</label>
          <Input id="project-name" value={values.name} aria-invalid={errors.name !== undefined} aria-describedby={errors.name ? "project-name-error" : undefined} onChange={(e) => set("name", e.target.value)} autoComplete="off" />
          {errors.name !== undefined && <p id="project-name-error" className="text-small text-danger">{errors.name}</p>}
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="project-customer" className={label}>Customer{star}</label>
          <Select id="project-customer" value={values.customerId} aria-invalid={errors.customerId !== undefined} aria-describedby={errors.customerId ? "project-customer-error" : undefined} onChange={(e) => set("customerId", e.target.value)}>
            <option value="">Select a customer…</option>
            {list
              .filter((c) => c.active || c.id === values.customerId)
              .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }))
              .map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
          {errors.customerId !== undefined && <p id="project-customer-error" className="text-small text-danger">{errors.customerId}</p>}
          {customers.isError && <p role="alert" className="text-small text-danger">Couldn't load your customers. Close this panel and try again.</p>}
        </div>
        <div className="flex flex-wrap gap-ds-4">
          <DateInput id="project-start" label="Start date" value={values.startsAt} today={today} onChange={(iso) => set("startsAt", iso)} />
          <DateInput id="project-end" label="End date" value={values.endsAt} today={today} onChange={(iso) => set("endsAt", iso)} error={errors.endsAt} />
        </div>
        <div className="flex w-[220px] flex-col gap-1">
          <label htmlFor="project-status" className={label}>Status</label>
          <Select id="project-status" value={values.status} onChange={(e) => set("status", e.target.value as ProjectStatus)}>
            {PROJECT_STATUSES.map((s) => <option key={s} value={s}>{STATUS_WORDS[s]}</option>)}
          </Select>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="project-notes" className={label}>Notes</label>
          <Textarea id="project-notes" rows={4} value={values.notes} onChange={(e) => set("notes", e.target.value)} />
        </div>
      </SheetBody>
      <SheetFooter className="flex-row items-center justify-end">
        {asking ? (
          <div role="alertdialog" aria-label="Discard changes?" className="flex flex-1 flex-wrap items-center justify-between gap-ds-3">
            <p className="m-0 text-body">Discard changes?</p>
            <div className="flex gap-ds-2">
              <Button type="button" variant="outline" onClick={onClose}>Discard</Button>
              <Button type="button" onClick={() => setAsking(false)} autoFocus>Keep editing</Button>
            </div>
          </div>
        ) : (
          <>
            <Button type="button" variant="outline" onClick={requestClose} disabled={busy}>Cancel</Button>
            <Button type="button" onClick={() => void save()} disabled={busy}>{busy ? "Saving…" : "Save"}</Button>
          </>
        )}
      </SheetFooter>
    </SheetContent>
  );
}

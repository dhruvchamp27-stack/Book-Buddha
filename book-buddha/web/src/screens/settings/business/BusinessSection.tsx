import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState, type ReactElement } from "react";
import { toast } from "sonner";
import { useCompany } from "../../../app/BusinessSwitcher.js";
import { Button } from "../../../components/ui/button.js";
import { Input } from "../../../components/ui/input.js";
import { useLeaveGuard } from "../../../components/ui/leave-guard.js";
import { Textarea } from "../../../components/ui/textarea.js";
import { apiGet, apiPatch } from "../../../lib/api.js";
import { RetryIcon } from "../../../ui/icons.js";
import { messageOf } from "../api.js";

interface BusinessRow {
  id: string;
  companyId: string;
  name: string;
  address?: string | null;
}

/** Same key the business switcher reads, so a new name shows there at once. */
const businessesKey = (companyId: string | null) => ["businesses", companyId] as const;

function useBusinessRows(companyId: string | null) {
  return useQuery({
    queryKey: businessesKey(companyId),
    queryFn: () => apiGet<BusinessRow[]>("/businesses", { companyId: companyId ?? undefined }),
    enabled: companyId !== null,
  });
}

function useSaveBusiness() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; body: { name?: string; address?: string | null } }) =>
      apiPatch<{ ok: true }>(`/businesses/${encodeURIComponent(v.id)}`, v.body),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["businesses"] });
    },
  });
}

/** Settings: the name and address printed for each business. */
export function BusinessSection(): ReactElement {
  const company = useCompany();
  const query = useBusinessRows(company?.id ?? null);
  const [dirty, setDirty] = useState<ReadonlySet<string>>(new Set());
  const guard = useLeaveGuard(dirty.size > 0);
  // Stable across renders: each card's effect depends on it, and a new function every render made the
  // cards switch their "unsaved" flag off and on again forever once one had changes (S48: test hung).
  const markDirty = useCallback(
    (id: string, on: boolean): void =>
      setDirty((prev) => {
        if (prev.has(id) === on) return prev;
        const next = new Set(prev);
        if (on) next.add(id);
        else next.delete(id);
        return next;
      }),
    [],
  );
  return (
    <div className="flex min-w-0 flex-col gap-ds-6">
      {guard}
      <h1 className="text-h1">Business</h1>
      {query.data !== undefined ? (
        <>
          {query.data.map((b) => (
            <BusinessCard key={b.id} business={b} onDirty={markDirty} />
          ))}
          <p className="text-small text-text-muted">GSTIN and logo come with GST.</p>
        </>
      ) : query.isError ? (
        <div role="alert" className="flex flex-col items-start gap-ds-3 rounded-md border border-border bg-surface p-ds-4">
          <p className="text-body text-danger">Couldn't load your businesses.</p>
          <Button type="button" variant="outline" onClick={() => void query.refetch()}>
            <RetryIcon size={16} />
            Try again
          </Button>
        </div>
      ) : (
        <p className="text-body text-text-muted" aria-busy="true">Loading…</p>
      )}
    </div>
  );
}

function BusinessCard({ business, onDirty }: { business: BusinessRow; onDirty: (id: string, on: boolean) => void }): ReactElement {
  const save = useSaveBusiness();
  const [name, setName] = useState(business.name);
  const [address, setAddress] = useState(business.address ?? "");
  const [error, setError] = useState<string | undefined>(undefined);
  const savedAddress = business.address ?? null;
  const nextAddress = address.trim() === "" ? null : address.trim();
  const nameChanged = name.trim() !== business.name;
  const addressChanged = nextAddress !== savedAddress;
  const dirty = nameChanged || addressChanged;

  useEffect(() => {
    onDirty(business.id, dirty);
    return () => onDirty(business.id, false);
  }, [business.id, dirty, onDirty]);

  async function send(): Promise<void> {
    setError(undefined);
    const body: { name?: string; address?: string | null } = {};
    if (nameChanged) body.name = name.trim();
    if (addressChanged) body.address = nextAddress;
    try {
      await save.mutateAsync({ id: business.id, body });
      setName(name.trim());
      setAddress(nextAddress ?? "");
      toast.success("Business saved.");
    } catch (e) {
      setError(messageOf(e));
    }
  }

  const nameId = `business-name-${business.id}`;
  const addressId = `business-address-${business.id}`;
  return (
    <section aria-label={`Business: ${business.name}`} className="flex max-w-[640px] flex-col gap-ds-4 rounded-md border border-border bg-surface p-ds-4 shadow-md">
      {error !== undefined && (
        <p role="alert" className="m-0 rounded-md border border-danger bg-danger-tint px-ds-3 py-ds-2 text-small text-danger">{error}</p>
      )}
      <div className="flex flex-col gap-ds-1">
        <label htmlFor={nameId} className="text-small text-text-muted">Business name</label>
        <Input id={nameId} value={name} onChange={(e) => { setName(e.target.value); setError(undefined); }} autoComplete="off" />
      </div>
      <div className="flex flex-col gap-ds-1">
        <label htmlFor={addressId} className="text-small text-text-muted">Address</label>
        <Textarea id={addressId} value={address} rows={3} onChange={(e) => { setAddress(e.target.value); setError(undefined); }} />
      </div>
      <div className="flex justify-end">
        <Button type="button" disabled={!dirty || save.isPending} onClick={() => void send()}>
          Save
        </Button>
      </div>
    </section>
  );
}

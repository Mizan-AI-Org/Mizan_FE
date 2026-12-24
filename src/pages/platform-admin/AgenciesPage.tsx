import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { Loader2, Plus, X } from "lucide-react";
import { count, plural } from "@/lib/opsFormat";
import { NO_NAME, personName } from "@/lib/opsPeople";
import { platformApi } from "@/lib/platformApi";
import { OpsTable, PageHeader, PageState, SearchBox, Section, Status, opsWide } from "@/components/platform-admin/opsUi";
import { opsBtnGhost, opsBtnPrimary, opsCard, opsInput, opsLink, opsMuted } from "@/components/platform-admin/opsStyles";

/** Facility agencies: tenants with agency status. Promote a tenant here (or on its tenant page); connect
 * restaurants on its page. Miya routes incidents to the agency. */
export default function AgenciesPage() {
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);
  const { data: d, error, isFetching, refetch } = useQuery({
    queryKey: ["platform-agencies", q], queryFn: () => platformApi.agencies(q), placeholderData: (old) => old,
  });
  if (!d || error) return <div className={opsWide}><PageState error={error} onRetry={refetch} /></div>;
  return (
    <div className={opsWide}>
      <PageHeader title="Agencies" actions={
        <button type="button" className={opsBtnPrimary} onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> Make a business an agency</button>
      }>
        Maintenance agencies and the businesses they look after.
      </PageHeader>
      {creating ? <PromoteTenant onClose={() => setCreating(false)} /> : null}
      <Section title={plural(d.count, "agency", "agencies")} action={<SearchBox label="Search agencies" placeholder="Name or email" onSearch={setQ} />}>
        <OpsTable rows={d.results || []} rowKey={(a) => a.id} busy={isFetching} empty={q ? "No agency matches." : "No agencies yet."} columns={[
          { head: "Agency", cell: (a) => <Link to={`/admin/agencies/${a.id}`} className={opsLink}>{a.name}</Link> },
          { head: "Owner", cell: (a) => (a.ownerName ? personName(a.ownerName) : NO_NAME) },
          { head: "Businesses", right: true, cell: (a) => count(a.linkedCount) },
          { head: "Open jobs", right: true, cell: (a) => count(a.openJobs) },
          { head: "Status", cell: (a) => <Status tone={a.suspended ? "off" : "ok"}>{a.suspended ? "Suspended" : "Active"}</Status> },
        ]} />
      </Section>
    </div>
  );
}

function PromoteTenant({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [tenantId, setTenantId] = useState("");
  const tenants = useQuery({
    queryKey: ["platform-tenants-promote", search],
    queryFn: () => platformApi.tenants({ q: search, status: "active", page_size: "10" }),
    enabled: search.trim().length >= 2,
  });
  const choices = (tenants.data?.results || []).filter((t) => t.restaurant_type !== "agency");
  const promote = useMutation({
    mutationFn: () => platformApi.promoteToAgency(tenantId),
    onSuccess: (agency) => {
      queryClient.invalidateQueries({ queryKey: ["platform-agencies"] });
      navigate(`/admin/agencies/${agency.id}`);
    },
  });

  return (
    <form
      className={`${opsCard} space-y-4 p-5`}
      onSubmit={(e) => {
        e.preventDefault();
        if (tenantId) promote.mutate();
      }}
    >
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-slate-900 dark:text-white">Make a business an agency</h3>
        <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600" aria-label="Close">
          <X className="h-4 w-4" />
        </button>
      </div>
      <p className={opsMuted}>
        The agency signs up like any business. Pick its business here: it keeps everything it has and gets agency status,
        then you connect the restaurants that send it their issues.
      </p>
      <Field label="Business">
        <input
          className={`${opsInput} w-full`}
          placeholder="Name or email"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </Field>
      <div className="flex flex-wrap gap-2">
        {choices.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTenantId(t.id)}
            className={tenantId === t.id ? opsBtnPrimary : opsBtnGhost}
          >
            {t.name}
          </button>
        ))}
      </div>
      {promote.error ? <p className="text-sm text-rose-600">{(promote.error as Error).message}</p> : null}
      <div className="flex gap-2">
        <button type="submit" className={opsBtnPrimary} disabled={!tenantId || promote.isPending}>
          {promote.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null} Promote to agency
        </button>
        <button type="button" className={opsBtnGhost} onClick={onClose}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-medium text-slate-600 dark:text-slate-300">{label}</span>
      {children}
    </label>
  );
}

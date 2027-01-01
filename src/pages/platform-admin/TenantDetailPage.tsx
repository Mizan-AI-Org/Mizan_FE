import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams, useSearchParams } from "react-router-dom";
import TenantSnapshot from "@/components/platform-admin/TenantSnapshot";
import TenantModuleBilling from "@/components/platform-admin/TenantModuleBilling";
import TenantAgencyStatus from "@/components/platform-admin/TenantAgencyStatus";
import { platformApi } from "@/lib/platformApi";
import { Loader2, LogIn, Trash2 } from "lucide-react";
import { plural, when } from "@/lib/opsFormat";
import { personName, plainWord } from "@/lib/opsPeople";
import { ConfirmDialog } from "@/components/platform-admin/OpsDialog";
import { Choice, OpsTable, PageState, Section, Status } from "@/components/platform-admin/opsUi";
import OpsBackNav from "@/components/platform-admin/OpsBackNav";
import { startImpersonation } from "@/lib/impersonation";
import OpsPagination from "@/components/platform-admin/OpsPagination";
import { opsBad, opsBtnGhost, opsBtnPrimary, opsGood, opsLink, opsPage, opsTitle } from "@/components/platform-admin/opsStyles";

const STAFF_PAGE_SIZE = 15;
type TabId = "overview" | "people" | "modules" | "activity";
const TABS: { value: TabId; label: string }[] = [
  { value: "overview", label: "Overview" }, { value: "people", label: "People" }, { value: "modules", label: "Modules" }, { value: "activity", label: "Activity" },
];

export default function TenantDetailPage() {
  const { id = "" } = useParams();
  const qc = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);
  const [staffPage, setStaffPage] = useState(1);
  const [asking, setAsking] = useState<"suspend" | "delete" | null>(null);
  const [params, setParams] = useSearchParams();
  const tab: TabId = TABS.find((t) => t.value === params.get("tab"))?.value ?? "overview";

  const { data, error: loadError, refetch } = useQuery({
    queryKey: ["platform-tenant", id],
    queryFn: () => platformApi.tenant(id),
    enabled: !!id,
  });

  const suspend = useMutation({
    mutationFn: (suspended: boolean) => platformApi.patchTenant(id, { suspended }),
    onSuccess: (_res, suspended) => {
      setError(null);
      setAsking(null);
      setOkMsg(suspended ? "Business suspended. Its people cannot use Mizan, Miya or WhatsApp until you open it again." : "Business open again.");
      qc.invalidateQueries({ queryKey: ["platform-tenant", id] });
      qc.invalidateQueries({ queryKey: ["platform-tenants"] });
      qc.invalidateQueries({ queryKey: ["ops-tenants"] });
      qc.invalidateQueries({ queryKey: ["ops-tenant", id] });
      qc.invalidateQueries({ queryKey: ["ops-today"] });
    },
  });

  const purgeTenant = useMutation({
    mutationFn: (name: string) => platformApi.deleteTenant(id, { confirm_name: name }),
    onSuccess: () => {
      setError(null);
      setAsking(null);
      qc.removeQueries({ queryKey: ["platform-tenant", id] });
      qc.invalidateQueries({ queryKey: ["platform-tenants"] });
      qc.invalidateQueries({ queryKey: ["ops-tenants"] });
      qc.invalidateQueries({ queryKey: ["ops-tenant", id] });
      qc.invalidateQueries({ queryKey: ["ops-today"] });
      qc.invalidateQueries({ queryKey: ["platform-users"] });
      qc.invalidateQueries({ queryKey: ["platform-overview"] });
      window.location.replace("/admin/tenants");
    },
  });

  const impersonate = useMutation({
    mutationFn: () => platformApi.impersonate(id),
    onSuccess: (res) => {
      // Drop ops caches so a back/bfcache restore cannot refetch /api/platform/* as the tenant.
      qc.removeQueries({ queryKey: ["platform-me"] });
      qc.removeQueries({ queryKey: ["platform-tenant"] });
      qc.removeQueries({ queryKey: ["platform-tenants"] });
      qc.removeQueries({ queryKey: ["platform-plans"] });
      qc.removeQueries({ queryKey: ["platform-users"] });
      qc.removeQueries({ queryKey: ["platform-subscriptions"] });
      qc.removeQueries({ queryKey: ["platform-overview"] });
      qc.removeQueries({ predicate: (query) => String(query.queryKey[0]).startsWith("ops-") });
      qc.removeQueries({ queryKey: ["platform-audit"] });
      qc.removeQueries({ queryKey: ["platform-operators"] });
      qc.removeQueries({ queryKey: ["platform-health"] });
      startImpersonation({
        access: res.access,
        refresh: res.refresh,
        restaurant: res.restaurant,
        returnTo: `/admin/tenants/${id}`,
      });
      // replace so Back does not reopen /admin with the restaurant JWT
      window.location.replace("/dashboard");
    },
    onError: (e: Error) => setError(e.message),
  });

  const staff = data?.staff || [];
  const staffRows = useMemo(() => {
    const start = (staffPage - 1) * STAFF_PAGE_SIZE;
    return staff.slice(start, start + STAFF_PAGE_SIZE);
  }, [staff, staffPage]);

  if (!data || loadError) return <div className={opsPage}><PageState error={loadError} onRetry={refetch} /></div>;

  const owner = data.owner ? personName(data.owner.first_name, data.owner.last_name) : "No owner account";
  return (
    <div className={opsPage}>
      <OpsBackNav to="/admin/tenants" label="Businesses" />

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className={opsTitle}>{data.name}</h2>
          <div className="mt-2"><Status tone={data.suspended ? "warn" : "ok"}>{data.suspended ? "Suspended" : "Open"}</Status></div>
        </div>
        <button type="button" disabled={impersonate.isPending} onClick={() => { setError(null); impersonate.mutate(); }} className={opsBtnPrimary}
          title="See Mizan exactly as this business sees it" data-testid="enter-as-tenant">
          {impersonate.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <LogIn className="h-4 w-4" aria-hidden />}
          Open their Mizan
        </button>
      </header>

      <Choice<TabId> label="About this business" value={tab} onChange={(id) => setParams(id === "overview" ? {} : { tab: id }, { replace: true })} options={TABS} />

      {okMsg ? <p role="status" className={opsGood}>{okMsg}</p> : null}
      {error ? <p role="alert" className={opsBad}>{error}</p> : null}

      {tab === "overview" ? (
        <>
          <TenantSnapshot id={id} people={staff} part="overview" />
          <Section title="Details">
            <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
              <Info label="Owner" link={data.owner ? `/admin/users/${data.owner.id}` : undefined}>{owner}</Info>
              <Info label="Email">{data.email || "Not given"}</Info>
              <Info label="Setup">{data.onboarding_done ? "Finished" : "Not finished"}</Info>
              <Info label="Joined">{when(data.created_at)}</Info>
              <Info label="Country and currency">{[data.country_code, data.currency].filter(Boolean).join(", ") || "Not given"}</Info>
              <Info label="Time zone">{data.timezone || "Not given"}</Info>
              <Info label="Till">{!data.pos_provider || data.pos_provider === "NONE" ? "Not connected" : plainWord(data.pos_provider)}</Info>
              <Info label="Address">{data.address || "Not given"}</Info>
            </dl>
          </Section>
          <Section title="Close this account" note="Two different things: a pause you can undo, and a deletion you cannot.">
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              <Closing title={data.suspended ? "Open it again" : "Suspend"} text={data.suspended ? "Briefings, reminders and recurring tasks start again. People can use Mizan again." : "People cannot sign in, use Miya or WhatsApp. Briefings and reminders stop. Nothing is deleted."}>
                <button type="button" className={opsBtnGhost} onClick={() => { suspend.reset(); setAsking("suspend"); }}>{data.suspended ? "Open again" : "Suspend"}</button>
              </Closing>
              <Closing title="Delete for good" text="Removes the business, its people and everything they recorded. It cannot be brought back.">
                <button type="button" className={`${opsBtnGhost} text-rose-800 dark:text-rose-300`} onClick={() => { purgeTenant.reset(); setAsking("delete"); }}><Trash2 className="h-4 w-4" aria-hidden />Delete</button>
              </Closing>
            </div>
          </Section>
        </>
      ) : null}

      {tab === "people" ? (
        <Section title={plural(staff.length, "person", "people")}>
          <OpsTable rows={staffRows} rowKey={(u) => u.id} empty="Nobody has an account here yet." columns={[
            { head: "Person", cell: (u) => <Link to={`/admin/users/${u.id}`} className={opsLink}>{personName(u.first_name, u.last_name)}</Link> },
            { head: "Role", cell: (u) => plainWord(u.role) },
            { head: "Account", cell: (u) => <Status tone={u.is_active ? "ok" : "off"}>{u.is_active ? "Active" : "Disabled"}</Status> },
          ]} />
          <OpsPagination page={staffPage} pageSize={STAFF_PAGE_SIZE} total={staff.length} onPageChange={setStaffPage} />
        </Section>
      ) : null}

      {tab === "modules" ? <><TenantModuleBilling restaurantId={id} /><TenantAgencyStatus tenantId={id} restaurantType={data.restaurant_type} /></> : null}
      {tab === "activity" ? <TenantSnapshot id={id} people={staff} part="activity" /> : null}

      {asking === "suspend" ? (
        <ConfirmDialog title={data.suspended ? `Open ${data.name} again?` : `Suspend ${data.name}?`} action={data.suspended ? "Open again" : "Suspend"} danger={!data.suspended}
          busy={suspend.isPending} error={suspend.error} onConfirm={() => suspend.mutate(!data.suspended)} onClose={() => setAsking(null)}>
          <p>{data.suspended ? "Its people can use Mizan, Miya and WhatsApp again." : "Its people will be locked out of Mizan, Miya and WhatsApp until you open the business again. You can reverse this at any time."}</p>
        </ConfirmDialog>
      ) : null}
      {asking === "delete" ? (
        <ConfirmDialog title="Delete this business for good?" action="Delete everything" danger typeToConfirm={data.name}
          busy={purgeTenant.isPending} error={purgeTenant.error} onConfirm={(name) => purgeTenant.mutate(name)} onClose={() => setAsking(null)}>
          <p>This removes the business, {plural(staff.length, "account")}, everything they recorded, their chats with Miya and their invoices. This cannot be undone.</p>
          <p>Their emails and WhatsApp numbers can be used to sign up again.</p>
        </ConfirmDialog>
      ) : null}
    </div>
  );
}

function Closing({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 py-4 first:pt-0 last:pb-0">
      <div className="min-w-0 max-w-prose">
        <h4 className="font-semibold text-slate-900 dark:text-white">{title}</h4>
        <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">{text}</p>
      </div>
      {children}
    </div>
  );
}

function Info({ label, link, children }: { label: string; link?: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="mt-0.5 break-words text-slate-900 dark:text-slate-100">{link ? <Link to={link} className={opsLink}>{children}</Link> : children}</dd>
    </div>
  );
}

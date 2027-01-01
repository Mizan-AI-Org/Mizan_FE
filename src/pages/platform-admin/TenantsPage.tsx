import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { opsGet, type OpsTenant, type Stamp, type Use } from "@/lib/opsApi";
import { count, mad, plural } from "@/lib/opsFormat";
import { personName } from "@/lib/opsPeople";
import { Choice, PageHeader, PageState, Section, Status, USE, When, opsWide } from "@/components/platform-admin/opsUi";
import { OpsDataTable, type OpsDataColumn } from "@/components/platform-admin/OpsDataTable";
import { BillingState } from "@/pages/platform-admin/RevenuePage";
import { opsInput, opsLink, opsMuted } from "@/components/platform-admin/opsStyles";

/** What the status word already says is not repeated under it. */
const SAID = ["Never started using Mizan", "New, still setting up", "Account switched off"];
const ORDER: Record<Use, number> = { stopped: 0, never: 1, new: 2, using: 3, closed: 4 };

export default function TenantsPage() {
  const [q, setQ] = useState("");
  const [params, setParams] = useSearchParams();
  const wanted = params.get("show") ?? "";
  const show: Use | "all" = wanted in USE ? (wanted as Use) : "all";
  const { data, error, refetch } = useQuery({
    queryKey: ["ops-tenants"], queryFn: () => opsGet<Stamp & { count: number; results: OpsTenant[] }>("tenants"),
  });
  if (!data || error) return <div className={opsWide}><PageState error={error} onRetry={refetch} /></div>;
  const words = q.trim().toLowerCase();
  const digits = words.replace(/\D/g, "");
  const found = data.results.filter((t) =>
    `${t.name} ${t.email} ${t.owner?.name ?? ""} ${t.owner?.email ?? ""}`.toLowerCase().includes(words)
    || (digits.length >= 4 && `${t.phone} ${t.owner?.phone ?? ""}`.replace(/[^\d ]/g, "").includes(digits)));
  const n = (use: Use) => found.filter((t) => t.use === use).length;
  const rows = (show === "all" ? [...found] : found.filter((t) => t.use === show)).sort((a, b) => ORDER[a.use] - ORDER[b.use]);
  // The backend calls every open business "free" while charging is off, and none while it is on.
  const billed = !data.results.some((t) => t.money.state === "free");
  const columns: OpsDataColumn<OpsTenant>[] = [
    {
      id: "name",
      head: "Business",
      sortValue: (t) => t.name,
      cell: (t) => (
        <div>
          <Link to={`/admin/tenants/${t.id}`} className={opsLink}>
            {t.name}
          </Link>
          <p className={opsMuted}>{t.owner ? personName(t.owner.name) : "No owner account"}</p>
        </div>
      ),
    },
    {
      id: "status",
      head: "Status",
      cell: (t) => {
        const more = t.reasons.filter((r) => !SAID.includes(r) && !r.startsWith("Not used for"));
        return (
          <div className="space-y-1">
            <Status tone={USE[t.use].tone}>{USE[t.use].word}</Status>
            {more.map((r) => (
              <p key={r} className="text-sm text-slate-600 dark:text-slate-300">
                {r}
              </p>
            ))}
          </div>
        );
      },
    },
    { id: "joined", head: "Joined", sortValue: (t) => t.created_at, cell: (t) => <When at={t.created_at} /> },
    { id: "last", head: "Last used", sortValue: (t) => t.last_used_at, cell: (t) => <When at={t.last_used_at} /> },
    {
      id: "people",
      head: "Active, 7 days",
      right: true,
      sortValue: (t) => t.people_used_7d,
      cell: (t) => `${count(t.people_used_7d)} of ${count(t.people)}`,
    },
    ...(billed
      ? ([
          { id: "billing", head: "Billing", cell: (t: OpsTenant) => <BillingState money={t.money} /> },
          {
            id: "owes",
            head: "Owes",
            right: true,
            sortValue: (t: OpsTenant) => t.money.balance_ttc,
            cell: (t: OpsTenant) => (t.money.balance_ttc ? mad(t.money.balance_ttc) : "Nothing"),
          },
        ] as OpsDataColumn<OpsTenant>[])
      : []),
  ];
  return (
    <div className={opsWide}>
      <PageHeader title="Businesses" updatedAt={data.updated_at}>
        Every customer business, the ones that may need a call first. Open one to see its people, modules and numbers.
      </PageHeader>
      <Section title={plural(rows.length, "business", "businesses")} action={
        <div className="flex flex-wrap items-center gap-2">
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, email, owner or phone" aria-label="Search businesses" className={`${opsInput} w-full sm:w-64`} />
          <Choice<Use | "all"> label="Show" value={show} onChange={(v) => setParams(v === "all" ? {} : { show: v }, { replace: true })} options={[
            { value: "all", label: `All ${found.length}` },
            ...(["using", "stopped", "never", "new", "closed"] as const).filter((u) => n(u) || u === show).map((u) => ({ value: u, label: `${USE[u].word} ${n(u)}` })),
          ]} />
        </div>
      }>
        <OpsDataTable
          rows={rows}
          rowKey={(t) => t.id}
          empty="No business matches."
          columns={columns}
          exportFileName={rows.length ? "mizan-businesses.csv" : undefined}
          exportRow={(t) => [
            t.name,
            USE[t.use].word,
            t.created_at ?? "",
            t.last_used_at ?? "",
            String(t.people_used_7d),
          ]}
          onRowClick={(t) => {
            window.location.assign(`/admin/tenants/${t.id}`);
          }}
        />
        <p className="mt-4 text-sm text-slate-600 dark:text-slate-300">
          Stopped using it: nobody has used Mizan for 7 days or more. Never started: the account exists, but nobody has ever used it.
        </p>
      </Section>
    </div>
  );
}

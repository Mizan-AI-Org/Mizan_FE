import React, { useCallback, useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { opsGet, type Activity, type AdminAction } from "@/lib/opsApi";
import { when } from "@/lib/opsFormat";
import { More, OpsTable, PageHeader, PageState, Section, Status, opsWide } from "@/components/platform-admin/opsUi";
import OpsPagination from "@/components/platform-admin/OpsPagination";
import OpsDateRangeFilter from "@/components/platform-admin/OpsDateRangeFilter";
import { opsInput, opsLink, opsMuted } from "@/components/platform-admin/opsStyles";

export function ActionDetail({ action }: { action: AdminAction }) {
  const rows = Object.entries(action.detail);
  if (!rows.length) return null;
  return (
    <More label="What was sent">
      <dl className="space-y-0.5 text-left text-xs">
        {rows.map(([k, v]) => <div key={k}><dt className="inline font-medium">{k.replace(/_/g, " ")}: </dt><dd className="inline break-words">{typeof v === "object" && v ? JSON.stringify(v) : String(v)}</dd></div>)}
      </dl>
    </More>
  );
}

export default function ActivityPage() {
  const [typed, setTyped] = useState("");
  const [filters, setFilters] = useState({ q: "", actor: "", date_from: "", date_to: "" });
  const [page, setPage] = useState(1);
  const change = useCallback((next: Partial<typeof filters>) => { setFilters((old) => ({ ...old, ...next })); setPage(1); }, []);
  useEffect(() => {
    const timer = setTimeout(() => change({ q: typed.trim() }), 350);
    return () => clearTimeout(timer);
  }, [typed, change]);
  const { data: d, error, refetch, isFetching } = useQuery({
    queryKey: ["ops-activity", filters, page], queryFn: () => opsGet<Activity>("activity", { ...filters, page }), placeholderData: (old) => old,
  });
  if (!d || error) return <div className={opsWide}><PageState error={error} onRetry={refetch} /></div>;
  return (
    <div className={opsWide}>
      <PageHeader title="Admin activity" updatedAt={d.updated_at}>
        Everything your team did in this admin: who, what, to whom and when.{" "}
        {d.recording_since ? `Recorded since ${when(d.recording_since)}; anything earlier was not recorded.` : "Recording starts with this release; anything earlier was not recorded."}
      </PageHeader>
      <Section title="Actions">
        <div className="mb-4 flex flex-wrap items-end gap-2">
          <input type="search" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Action, person or business" aria-label="Search actions" className={`${opsInput} w-full sm:w-64`} />
          <select aria-label="Who" value={filters.actor} onChange={(e) => change({ actor: e.target.value })} className={`${opsInput} max-w-full`}>
            <option value="">Anyone</option>
            {d.actors.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
          <OpsDateRangeFilter dateFrom={filters.date_from} dateTo={filters.date_to} onChange={({ dateFrom, dateTo }) => change({ date_from: dateFrom, date_to: dateTo })} />
        </div>
        <OpsTable rows={d.results} rowKey={(a) => a.id} busy={isFetching} empty="No actions match." columns={[
          { head: "Action", cell: (a) => <div className="space-y-1"><p className="font-semibold text-slate-900 dark:text-white">{a.label}</p><ActionDetail action={a} /></div> },
          { head: "About", cell: (a) => (
            <div>
              {a.restaurant_name ? <Link className={opsLink} to={`/admin/tenants/${a.restaurant_id}`}>{a.restaurant_name}</Link> : null}
              {a.target && a.target !== a.restaurant_name ? <p>{a.target}</p> : null}
              {!a.target && !a.restaurant_name ? <span className={opsMuted}>The whole platform</span> : null}
            </div>
          ) },
          { head: "Who", cell: (a) => <div className="break-all">{a.actor_email || "Unknown"}<p className={opsMuted}>{a.ip}</p></div> },
          { head: "When", cell: (a) => when(a.created_at) },
          { head: "Result", cell: (a) => <Status tone={a.ok ? "ok" : "bad"}>{a.ok ? "Done" : `Refused (${a.status_code})`}</Status> },
        ]} />
        <OpsPagination page={d.page} pageSize={d.page_size} total={d.count} onPageChange={setPage} />
      </Section>
    </div>
  );
}

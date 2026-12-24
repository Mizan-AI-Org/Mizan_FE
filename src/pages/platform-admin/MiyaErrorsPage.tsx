import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { opsGet, type MiyaErrors } from "@/lib/opsApi";
import { count, duration, plural, when } from "@/lib/opsFormat";
import { Choice, OpsTable, PERIODS, PageHeader, PageState, Section, When, opsWide, periodText } from "@/components/platform-admin/opsUi";
import OpsPagination from "@/components/platform-admin/OpsPagination";
import { opsBtnGhost, opsLink, opsMuted } from "@/components/platform-admin/opsStyles";

export default function MiyaErrorsPage() {
  const [days, setDays] = useState(7);
  const [code, setCode] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const { data: d, error, refetch, isFetching } = useQuery({
    queryKey: ["ops-miya-errors", days, code, page],
    // An empty code is a real filter ("no reason recorded"), so it goes in the address itself.
    queryFn: () => opsGet<MiyaErrors>("miya/errors", { days, page, code: code === "" ? " " : code ?? undefined }),
    placeholderData: (old) => old,
  });
  if (!d || error) return <div className={opsWide}><PageState error={error} onRetry={refetch} /></div>;
  const chosen = d.groups.find((g) => g.code === code);
  return (
    <div className={opsWide}>
      <PageHeader title="Miya's errors" updatedAt={d.updated_at} actions={
        <Choice label="Period" value={days} options={PERIODS} onChange={(v) => { setDays(v); setCode(null); setPage(1); }} />
      }>
        {plural(d.failed, "failed answer")} out of {count(d.turns)}, for {periodText(d.days)}.
      </PageHeader>
      <Section title="What went wrong">
        <OpsTable rows={d.groups} rowKey={(g) => g.code || "none"} empty="Miya had no errors in this period." columns={[
          { head: "Problem", cell: (g) => <div><p className="font-semibold text-slate-900 dark:text-white">{g.label}</p><p className={opsMuted}>{g.meaning}</p></div> },
          { head: "Times", right: true, cell: (g) => count(g.count) },
          { head: "Last time", cell: (g) => <When at={g.last_at} /> },
          { head: "Customers", cell: (g) => (
            <ul className="space-y-0.5">
              {g.tenants.slice(0, 5).map((t) => <li key={t.id}><Link className={opsLink} to={`/admin/tenants/${t.id}`}>{t.name}</Link> {count(t.count)}</li>)}
              {g.tenants.length > 5 ? <li className={opsMuted}>and {g.tenants.length - 5} more</li> : null}
            </ul>
          ) },
          { head: "Answers", cell: (g) => <button type="button" className={opsBtnGhost} onClick={() => { setCode(g.code); setPage(1); }}>Show them</button> },
        ]} />
      </Section>
      <Section title={chosen ? `Failed answers: ${chosen.label}` : "Every failed answer"} action={chosen ? <button type="button" className={opsBtnGhost} onClick={() => { setCode(null); setPage(1); }}>Show all</button> : undefined}>
        <OpsTable rows={d.results} rowKey={(r) => r.id} busy={isFetching} empty="No failed answers." columns={[
          { head: "When", cell: (r) => when(r.created_at) },
          { head: "Who", cell: (r) => <div>{r.user_name || "Unknown"}<p className={opsMuted}>{r.restaurant_name}</p></div> },
          { head: "They wrote", cell: (r) => r.input_text || "Nothing typed" },
          { head: "Problem", cell: (r) => <div>{r.label}<p className={opsMuted}>{r.total_ms ? `After ${duration(r.total_ms)}` : "Time not measured"}</p></div> },
          { head: "Open", cell: (r) => (
            <div className="flex flex-col gap-1">
              {r.conversation_id ? <Link className={opsLink} to={`/admin/agent/conversations/${encodeURIComponent(r.conversation_id)}`}>Conversation</Link> : null}
              <Link className={opsLink} to={`/admin/agent/turns/${r.id}`}>Details</Link>
            </div>
          ) },
        ]} />
        <OpsPagination page={d.page} pageSize={d.page_size} total={d.count} onPageChange={setPage} />
      </Section>
    </div>
  );
}

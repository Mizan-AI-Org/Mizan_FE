import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { plainInput, plainMessage } from "@/lib/opsConversationMessage";
import { personName } from "@/lib/opsPeople";
import { opsGet, type MiyaErrors } from "@/lib/opsApi";
import { count, duration, plural, when } from "@/lib/opsFormat";
import { Choice, OpsTable, PERIODS, PageHeader, PageState, Section, When, opsWide, periodText } from "@/components/platform-admin/opsUi";
import OpsPagination from "@/components/platform-admin/OpsPagination";
import { opsBtnGhost, opsLink, opsMuted } from "@/components/platform-admin/opsStyles";

export default function MiyaErrorsPage() {
  const [params, setParams] = useSearchParams();
  const days = PERIODS.find((p) => String(p.value) === params.get("days"))?.value ?? 7;
  const checking = params.get("show") === "corrected";
  const go = (next: { days?: number; checking?: boolean }) => {
    setParams({ days: String(next.days ?? days), ...(next.checking ?? checking ? { show: "corrected" } : {}) }, { replace: true });
    setCode(null);
    setPage(1);
  };
  const [code, setCode] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const { data: d, error, refetch, isFetching } = useQuery({
    queryKey: ["ops-miya-errors", days, checking, code, page],
    // An empty code is a real filter ("no reason recorded"), so it goes in the address itself.
    queryFn: () => opsGet<MiyaErrors>("miya/errors", { days, page, show: checking ? "corrected" : undefined, code: code === "" ? " " : code ?? undefined }),
    placeholderData: (old) => old,
  });
  if (!d || error) return <div className={opsWide}><PageState error={error} onRetry={refetch} /></div>;
  const chosen = d.groups.find((g) => g.code === code);
  return (
    <div className={opsWide}>
      <PageHeader title="Miya's errors" updatedAt={d.updated_at} actions={
        <Choice label="Period" value={days} options={PERIODS} onChange={(v) => go({ days: v })} />
      }>
        {plural(d.failed, "failed answer")} out of {count(d.turns)}, for {periodText(d.days)}.
      </PageHeader>
      <Choice<"failed" | "corrected"> label="Which answers" value={checking ? "corrected" : "failed"} onChange={(v) => go({ checking: v === "corrected" })}
        options={[{ value: "failed", label: `Failed ${count(d.failed)}` }, { value: "corrected", label: `Worth checking ${count(d.corrected)}` }]} />
      {checking ? (
        <Section title="Worth checking" note="These answers were sent, but Mizan added a correction such as &quot;this is not done&quot;. Sometimes the correction itself is the mistake, so compare the two.">
          <OpsTable rows={d.results} rowKey={(r) => r.id} busy={isFetching} empty="No corrected answers in this period." columns={[
            { head: "Who", cell: (r) => <div>{personName(r.user_name)}<p className={opsMuted}>{r.restaurant_name}</p></div> },
            { head: "They wrote", className: "md:max-w-xs", cell: (r) => <span className="line-clamp-4">{plainInput(r.input_text)}</span> },
            { head: "Miya answered", className: "md:max-w-md", cell: (r) => <span className="line-clamp-6 whitespace-pre-wrap">{plainMessage(r.response_text)}</span> },
            { head: "When", cell: (r) => when(r.created_at) },
            { head: "Answer", right: true, cell: (r) => <Link className={opsLink} to={`/admin/agent/turns/${r.id}`}>Details</Link> },
          ]} />
          <OpsPagination page={d.page} pageSize={d.page_size} total={d.count} onPageChange={setPage} />
        </Section>
      ) : <>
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
          { head: "Who", cell: (r) => <div>{personName(r.user_name)}<p className={opsMuted}>{r.restaurant_name}</p></div> },
          { head: "They wrote", cell: (r) => <span className="line-clamp-4">{plainInput(r.input_text)}</span> },
          { head: "Problem", cell: (r) => <div>{r.label}<p className={opsMuted}>{r.total_ms ? `After ${duration(r.total_ms)}` : "Time not measured"}</p></div> },
          { head: "Open", cell: (r) => (
            <div className="flex flex-col gap-1">
              {r.conversation_id ? <Link className={opsLink} to={`/admin/agent/conversations/${encodeURIComponent(r.conversation_id)}`}>Whole chat</Link> : null}
              <Link className={opsLink} to={`/admin/agent/turns/${r.id}`}>Details</Link>
            </div>
          ) },
        ]} />
        <OpsPagination page={d.page} pageSize={d.page_size} total={d.count} onPageChange={setPage} />
      </Section>
      </>}
    </div>
  );
}

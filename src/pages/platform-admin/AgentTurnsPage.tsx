import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import OpsPagination from "@/components/platform-admin/OpsPagination";
import { dateRangeQueryParams, rangeForWindowPreset, type OpsWindowPreset } from "@/lib/opsDateRange";
import { plural, when } from "@/lib/opsFormat";
import { channelName } from "@/lib/opsPeople";
import { plainInput } from "@/lib/opsConversationMessage";
import { platformApi } from "@/lib/platformApi";
import { Choice, OpsTable, PageHeader, PageState, Person, SearchBox, Section, Status, WINDOWS, opsWide } from "@/components/platform-admin/opsUi";
import { opsInput, opsLink } from "@/components/platform-admin/opsStyles";

const PAGE_SIZE = 25;

export function AnswerResult({ ok }: { ok: boolean | null }) {
  if (ok === true) return <Status tone="ok">Worked</Status>;
  return ok === false ? <Status tone="bad">Failed</Status> : <Status tone="unknown">Not recorded</Status>;
}

export default function AgentTurnsPage() {
  const [params, setParams] = useSearchParams();
  const person = params.get("user_id") || "";
  const [q, setQ] = useState("");
  const [channel, setChannel] = useState("");
  const [page, setPage] = useState(1);
  const [span, setSpan] = useState<OpsWindowPreset>("");
  const { dateFrom, dateTo } = rangeForWindowPreset(span);
  const { data: d, error, isFetching, refetch } = useQuery({
    queryKey: ["platform-agent-turns", q, channel, person, span, page],
    queryFn: () => platformApi.agentTurns({
      ...(q ? { q } : {}), ...(channel ? { channel } : {}), ...(person ? { user_id: person } : {}),
      ...dateRangeQueryParams(dateFrom, dateTo), page: String(page), page_size: String(PAGE_SIZE),
    }),
    placeholderData: (old) => old,
  });
  if (!d || error) return <div className={opsWide}><PageState error={error} onRetry={refetch} /></div>;
  return (
    <div className={opsWide}>
      <PageHeader title="Answers">Every answer Miya gave, with what the person wrote and whether it worked.</PageHeader>
      <Section
        title={plural(d.count, "answer")}
        note={person ? (
          <>Only <Link to={`/admin/users/${person}`} className={opsLink}>one person</Link>. <button type="button" className={opsLink} onClick={() => { setParams({}); setPage(1); }}>Show everyone</button></>
        ) : undefined}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <SearchBox label="Search answers" placeholder="Words in the message or answer" onSearch={(words) => { setQ(words); setPage(1); }} />
            <Choice<OpsWindowPreset> label="Period" value={span} onChange={(v) => { setSpan(v); setPage(1); }} options={[...WINDOWS]} />
            <select value={channel} onChange={(e) => { setChannel(e.target.value); setPage(1); }} className={opsInput} aria-label="Where">
              <option value="">WhatsApp and web</option><option value="whatsapp">WhatsApp</option><option value="web">Web app</option>
              <option value="dashboard">Dashboard</option><option value="mobile">Phone app</option>
            </select>
          </div>
        }
      >
        <OpsTable rows={d.results} rowKey={(r) => r.id} busy={isFetching} empty="No answers match." columns={[
          { head: "Person", cell: (r) => <Person id={r.user} name={r.user_name} businessId={r.restaurant} business={r.restaurant_name} /> },
          { head: "They wrote", className: "md:max-w-sm", cell: (r) => <span className="line-clamp-2">{plainInput(r.input_text)}</span> },
          { head: "When", cell: (r) => when(r.created_at) },
          { head: "Where", cell: (r) => channelName(r.channel) },
          { head: "Result", cell: (r) => <AnswerResult ok={r.execution_success} /> },
          { head: "Answer", right: true, cell: (r) => <Link to={`/admin/agent/turns/${r.id}`} className={opsLink}>Details</Link> },
        ]} />
        <OpsPagination page={page} pageSize={PAGE_SIZE} total={d.count} onPageChange={setPage} />
      </Section>
    </div>
  );
}

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import OpsPagination from "@/components/platform-admin/OpsPagination";
import { dateRangeQueryParams, rangeForWindowPreset, type OpsWindowPreset } from "@/lib/opsDateRange";
import { count, plural, when } from "@/lib/opsFormat";
import { channelName } from "@/lib/opsPeople";
import { platformApi } from "@/lib/platformApi";
import { Choice, OpsTable, PageHeader, PageState, Person, Section, Status, WINDOWS, opsWide } from "@/components/platform-admin/opsUi";
import { opsInput, opsLink } from "@/components/platform-admin/opsStyles";

const PAGE_SIZE = 25;

export default function ConversationsPage() {
  const [channel, setChannel] = useState("");
  const [page, setPage] = useState(1);
  const [span, setSpan] = useState<OpsWindowPreset>("");
  const { dateFrom, dateTo } = rangeForWindowPreset(span);
  const { data: d, error, isFetching, refetch } = useQuery({
    queryKey: ["platform-agent-conversations", channel, span, page],
    queryFn: () => platformApi.agentConversations({
      ...(channel ? { channel } : {}), ...dateRangeQueryParams(dateFrom, dateTo), page: String(page), page_size: String(PAGE_SIZE),
    }),
    placeholderData: (old) => old,
    refetchInterval: 60_000,
  });
  if (!d || error) return <div className={opsWide}><PageState error={error} onRetry={refetch} /></div>;
  return (
    <div className={opsWide}>
      <PageHeader title="Chats with Miya">What people ask Miya, one line per chat. The newest come first, and the list refreshes itself every minute.</PageHeader>
      <Section title={plural(d.count, "chat")} action={
        <div className="flex flex-wrap items-center gap-2">
          <Choice<OpsWindowPreset> label="Period" value={span} onChange={(v) => { setSpan(v); setPage(1); }} options={[...WINDOWS]} />
          <select value={channel} onChange={(e) => { setChannel(e.target.value); setPage(1); }} className={opsInput} aria-label="Where">
            <option value="">WhatsApp and web</option><option value="whatsapp">WhatsApp</option><option value="web">Web app</option>
            <option value="dashboard">Dashboard</option><option value="mobile">Phone app</option>
          </select>
        </div>
      }>
        <OpsTable rows={d.results} rowKey={(r) => `${r.conversation_id} ${r.restaurant_id} ${r.channel}`} busy={isFetching} empty="No chats match." columns={[
          { head: "Person", cell: (r) => <Person id={r.user_id} name={r.user_name} businessId={r.restaurant_id} business={r.restaurant_name} /> },
          { head: "Last message", cell: (r) => when(r.last_at) },
          { head: "Where", cell: (r) => channelName(r.channel) },
          { head: "Answers", right: true, cell: (r) => count(r.turn_count) },
          { head: "Result", cell: (r) => r.fail_count
            ? <Status tone="bad">{count(r.fail_count)} failed</Status>
            : r.success_count ? <Status tone="ok">All worked</Status> : <Status tone="unknown">Not recorded</Status> },
          { head: "Chat", right: true, cell: (r) => <Link to={`/admin/agent/conversations/${encodeURIComponent(r.conversation_id)}`} className={opsLink}>Read it</Link> },
        ]} />
        <OpsPagination page={page} pageSize={PAGE_SIZE} total={d.count} onPageChange={setPage} />
      </Section>
    </div>
  );
}

import React, { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { opsGet, type MessageCounts, type MessageDay, type OpsMessage, type OpsTenant, type Paged, type Stamp } from "@/lib/opsApi";
import { count, dayLabel, percent, when } from "@/lib/opsFormat";
import { Choice, OpsTable, PERIODS, PageHeader, PageState, Section, Stat, Stats, Status, opsWide, periodText, type Tone } from "@/components/platform-admin/opsUi";
import { OpsChart } from "@/components/platform-admin/OpsCharts";
import OpsPagination from "@/components/platform-admin/OpsPagination";
import OpsDateRangeFilter from "@/components/platform-admin/OpsDateRangeFilter";
import { opsBtnGhost, opsInput, opsLink, opsMuted } from "@/components/platform-admin/opsStyles";

type Data = Paged<OpsMessage> & { summary: MessageCounts; by_day: MessageDay[]; days: number };

const STATUS: Record<OpsMessage["status"], { tone: Tone; word: string }> = {
  queued: { tone: "off", word: "Waiting" }, sent: { tone: "unknown", word: "Sent, not confirmed" },
  delivered: { tone: "ok", word: "Delivered" }, read: { tone: "ok", word: "Read" }, failed: { tone: "bad", word: "Failed" },
};

function MessageText({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const { data, error, isFetching } = useQuery({
    queryKey: ["ops-message", id], queryFn: () => opsGet<OpsMessage>(`messages/${id}`), enabled: open, staleTime: Infinity,
  });
  if (!open) return <button type="button" className={opsBtnGhost} onClick={() => setOpen(true)}>Read the text</button>;
  if (error) return <p className="text-xs text-rose-700 dark:text-rose-400">{(error as Error).message}</p>;
  if (isFetching || !data) return <p className={opsMuted}>Loading</p>;
  return (
    <div className="max-w-sm text-left">
      <p className="whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-3 text-xs dark:bg-slate-800">{data.body || "The text is no longer kept."}</p>
      <button type="button" className="mt-1 text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-400" onClick={() => setOpen(false)}>Hide</button>
    </div>
  );
}

export default function MessagesPage() {
  const [params, setParams] = useSearchParams();
  const [typed, setTyped] = useState(params.get("q") ?? "");
  const get = (key: string) => params.get(key) ?? "";
  const days = Number(get("days")) || 7;
  const page = Number(get("page")) || 1;
  const set = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params);
    next.delete("page");
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace: true });
  };
  useEffect(() => {
    const timer = setTimeout(() => { if (typed !== get("q")) set({ q: typed.trim() }); }, 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typed]);

  const query = { days, page, status: get("status"), restaurant_id: get("restaurant_id"), q: get("q"), date_from: get("date_from"), date_to: get("date_to") };
  const { data: d, error, refetch, isFetching } = useQuery({
    queryKey: ["ops-messages", query], queryFn: () => opsGet<Data>("messages", query), placeholderData: (old) => old,
  });
  const tenants = useQuery({ queryKey: ["ops-tenants"], queryFn: () => opsGet<Stamp & { results: OpsTenant[] }>("tenants") });
  if (!d || error) return <div className={opsWide}><PageState error={error} onRetry={refetch} /></div>;
  const s = d.summary;
  const tenant = tenants.data?.results.find((t) => t.id === query.restaurant_id);
  return (
    <div className={opsWide}>
      <PageHeader title="WhatsApp messages" updatedAt={d.updated_at} actions={
        <Choice label="Period" value={days} options={PERIODS} onChange={(v) => set({ days: String(v), date_from: "", date_to: "" })} />
      }>
        Every message Mizan starts: briefings, tasks, reminders, invitations. Miya's replies in a chat are under Conversations.
      </PageHeader>
      <Section title={tenant ? `Totals for ${tenant.name}` : "Totals for all customers"} note={`For ${periodText(days)}.`}>
        <Stats>
          <Stat label="Sent" value={count(s.total)} meaning={`Everything Mizan tried to send. ${count(s.queued)} still waiting to go out.`} />
          <Stat label="Delivered" value={percent(s.delivered_pct)} meaning={`${count(s.delivered)} reached the phone. ${count(s.unconfirmed)} accepted by WhatsApp but not confirmed.`} />
          <Stat label="Read" value={percent(s.read_pct)} meaning={`${count(s.read)} opened. People can turn read receipts off, so the real number can be higher.`} />
          <Stat label="Failed" value={count(s.failed)} tone={s.failed ? "bad" : undefined} meaning={s.total ? `${percent(s.failed_pct)} of everything sent.` : "Nothing was sent."} />
        </Stats>
        {s.reasons.length ? (
          <div className="mt-6">
            <h4 className="mb-2 text-sm font-semibold text-slate-900 dark:text-white">Why messages failed</h4>
            <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
              {s.reasons.map((r) => (
                <li key={r.label} className="flex justify-between gap-4 py-2"><span className="min-w-0 break-words">{r.label}</span><span className="tabular-nums">{count(r.count)}</span></li>
              ))}
            </ul>
          </div>
        ) : null}
        {!tenant && days > 1 ? (
          <div className="mt-6">
            <OpsChart title="Messages per day" rows={d.by_day.map((r) => ({ ...r, rest: r.total - r.failed }))} x="day" xLabel={dayLabel} format={count} stacked
              series={[{ key: "rest", label: "Sent" }, { key: "failed", label: "Failed" }]} />
          </div>
        ) : null}
        <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">What Meta charges for messages is not measured here. See it in your Meta Business account.</p>
      </Section>
      <Section title="Each message">
        <div className="mb-4 flex flex-wrap items-end gap-2">
          <input type="search" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Person, phone, subject or business" aria-label="Search messages" className={`${opsInput} w-full sm:w-72`} />
          <select aria-label="Status" value={query.status} onChange={(e) => set({ status: e.target.value })} className={opsInput}>
            <option value="">Any status</option><option value="failed">Failed</option><option value="delivered">Delivered, read included</option>
            <option value="read">Read</option><option value="sent">Sent, not confirmed</option><option value="queued">Waiting</option>
          </select>
          <select aria-label="Customer" value={query.restaurant_id} onChange={(e) => set({ restaurant_id: e.target.value })} className={`${opsInput} max-w-full`}>
            <option value="">All customers</option>
            {tenants.data?.results.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          <OpsDateRangeFilter dateFrom={query.date_from} dateTo={query.date_to} onChange={({ dateFrom, dateTo }) => set({ date_from: dateFrom, date_to: dateTo })} />
        </div>
        <OpsTable rows={d.results} rowKey={(m) => m.id} busy={isFetching} empty="No message matches these filters." columns={[
          { head: "To", cell: (m) => (
            <div>
              <Link className={opsLink} to={`/admin/users/${m.recipient.id}`}>{m.recipient.name}</Link>
              <p className={opsMuted}>{m.restaurant_name}</p>
            </div>
          ) },
          { head: "About", cell: (m) => <div>{m.subject}{m.sender ? <p className={opsMuted}>From {m.sender.name}</p> : null}</div> },
          { head: "Status", cell: (m) => (
            <div className="space-y-1">
              <Status tone={STATUS[m.status].tone}>{STATUS[m.status].word}</Status>
              {m.reason ? <p className="max-w-xs text-xs text-slate-600 dark:text-slate-300">{m.reason}{m.will_retry ? ". Mizan will try again." : ""}</p> : null}
            </div>
          ) },
          { head: "Sent", cell: (m) => when(m.created_at) },
          { head: "Read at", cell: (m) => (m.read_at ? when(m.read_at) : "Not confirmed") },
          { head: "Text", cell: (m) => <MessageText id={m.id} /> },
        ]} />
        <OpsPagination page={d.page} pageSize={d.page_size} total={d.count} onPageChange={(p) => { const next = new URLSearchParams(params); next.set("page", String(p)); setParams(next, { replace: true }); }} />
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">These are private messages. Opening a text is recorded in Admin activity.</p>
      </Section>
    </div>
  );
}

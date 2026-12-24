import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { opsGet, opsPost, type OpsHealth, type Service, type ServiceStatus } from "@/lib/opsApi";
import { count, duration, percent, plural, when } from "@/lib/opsFormat";
import { Choice, More, OpsTable, PageHeader, PageState, Section, Status, When, opsWide, type Tone } from "@/components/platform-admin/opsUi";
import { OpsChart } from "@/components/platform-admin/OpsCharts";
import { opsBtnPrimary, opsLink, opsMuted } from "@/components/platform-admin/opsStyles";

const STATUS: Record<ServiceStatus, { tone: Tone; word: string }> = {
  ok: { tone: "ok", word: "Working" }, warn: { tone: "warn", word: "Needs a look" }, down: { tone: "bad", word: "Not working" },
  off: { tone: "off", word: "Not connected" }, unknown: { tone: "unknown", word: "Unknown" },
};

type Server = { name: string; release: string; release_status: string; release_note: string; released_at: string | null; release_failed: boolean; suspended: boolean; cpu: number | null; memory_mb: number | null };

/** One block per hour or per day: colour plus a text summary for anyone who can't see it. */
function Uptime({ service }: { service: Service }) {
  const hours = service.history ?? [];
  if (!hours.length) return <p className={opsMuted}>No history yet</p>;
  const step = Math.max(1, Math.ceil(hours.length / 42));
  const blocks = [];
  for (let i = 0; i < hours.length; i += step) {
    const part = hours.slice(i, i + step);
    const bad = part.reduce((n, h) => n + h.bad, 0);
    const all = bad + part.reduce((n, h) => n + h.ok, 0);
    blocks.push({ at: part[0].at, bad, all });
  }
  const missed = hours.reduce((n, h) => n + h.bad, 0);
  return (
    <div role="img" aria-label={`${missed} failed checks out of ${service.checks}`} className="flex h-5 max-w-[14rem] gap-px">
      {blocks.map((b) => (
        <span key={b.at} title={`${when(b.at)}: ${b.bad ? `${b.bad} of ${b.all} checks failed` : "every check passed"}`}
          className={`min-w-[2px] flex-1 rounded-sm ${b.bad ? "bg-[#f47230] dark:bg-[#e76624]" : "bg-[#257de0] opacity-60 dark:bg-[#338ced]"}`} />
      ))}
    </div>
  );
}

export default function HealthPage() {
  const [days, setDays] = useState(7);
  const client = useQueryClient();
  const { data: d, error, refetch } = useQuery({
    queryKey: ["ops-health", days], queryFn: () => opsGet<OpsHealth>("health", { days }), refetchInterval: 60_000, placeholderData: (old) => old,
  });
  const run = useMutation({ mutationFn: () => opsPost("health/run"), onSuccess: () => client.invalidateQueries({ queryKey: ["ops-health"] }) });
  if (!d || error) return <div className={opsWide}><PageState error={error} onRetry={refetch} /></div>;
  const servers = (d.services.find((s) => s.id === "render")?.detail.services ?? []) as Server[];
  const bad = d.counts.down + d.counts.warn;
  const day = (iso: string) => new Date(iso).toLocaleString("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit" });
  return (
    <div className={opsWide}>
      <PageHeader title="Health" updatedAt={d.updated_at} actions={
        <>
          <Choice label="History" value={days} onChange={setDays} options={[{ value: 1, label: "24 hours" }, { value: 7, label: "7 days" }, { value: 30, label: "30 days" }, { value: 90, label: "90 days" }]} />
          <button type="button" className={opsBtnPrimary} disabled={run.isPending} onClick={() => run.mutate()}>{run.isPending ? "Checking" : "Check now"}</button>
        </>
      }>
        {bad ? `${plural(bad, "service")} ${bad === 1 ? "needs" : "need"} attention.` : d.counts.unknown ? "Some services were not checked recently." : "Every connected service is working."}{" "}
        Mizan calls each one for real every 5 minutes. A few slower checks run every hour.
      </PageHeader>
      {run.error ? <p role="alert" className="text-sm text-rose-700 dark:text-rose-400">{(run.error as Error).message}</p> : null}
      <Section title="Services">
        <OpsTable rows={d.services} rowKey={(s) => s.id} empty="No services." columns={[
          { head: "Service", cell: (s) => <div><p className="font-semibold text-slate-900 dark:text-white">{s.name}</p><p className={opsMuted}>{s.matters}</p></div> },
          { head: "Now", cell: (s) => (
            <div className="space-y-1">
              <Status tone={STATUS[s.status].tone}>{STATUS[s.status].word}</Status>
              <p className="max-w-sm break-words text-xs text-slate-600 dark:text-slate-300">{s.message}</p>
              {s.since && s.status !== "off" && s.status !== "unknown" ? <p className={opsMuted}>Since <When at={s.since} /></p> : null}
            </div>
          ) },
          { head: "Checks passed", right: true, cell: (s) => (s.checks ? percent(s.uptime_pct) : "Not measured") },
          { head: "History", cell: (s) => <Uptime service={s} /> },
          { head: "Average time", right: true, cell: (s) => duration(s.avg_ms) },
          { head: "Checked", cell: (s) => <When at={s.checked_at} /> },
        ]} />
        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">In the history, blue means every check passed and orange means at least one failed.</p>
      </Section>
      <Section title="API traffic" note={`Every call to Mizan, per hour, for the last ${days === 1 ? "24 hours" : "7 days"}.`}>
        <div className="grid gap-8 lg:grid-cols-2">
          <div className="min-w-0">
            <h4 className="mb-2 text-sm font-semibold text-slate-900 dark:text-white">Requests</h4>
            <OpsChart title="Requests per hour" rows={d.traffic.map((t) => ({ ...t, fine: t.requests - t.errors }))} x="at" xLabel={day} format={count} stacked series={[{ key: "fine", label: "Answered" }, { key: "errors", label: "Failed" }]} />
          </div>
          <div className="min-w-0">
            <h4 className="mb-2 text-sm font-semibold text-slate-900 dark:text-white">Average time</h4>
            <OpsChart title="Average time per hour" rows={d.traffic} x="at" xLabel={day} format={duration} kind="lines" series={[{ key: "avg_ms", label: "Average time" }]} />
          </div>
        </div>
      </Section>
      <Section title="Servers and releases" action={<a className={opsLink} href="https://dashboard.render.com" target="_blank" rel="noreferrer">Open Render</a>}
        note={d.version ? `This server runs version ${d.version}.` : undefined}>
        {servers.length ? (
          <OpsTable rows={servers} rowKey={(s) => s.name} empty="" columns={[
            { head: "Server", cell: (s) => <span className="font-semibold text-slate-900 dark:text-white">{s.name}</span> },
            { head: "Release", cell: (s) => (
              <div className="space-y-1">
                <Status tone={s.suspended || s.release_failed ? "bad" : s.release_status === "live" ? "ok" : "unknown"}>{s.suspended ? "Stopped" : s.release_failed ? "Last release failed" : s.release_status === "live" ? "Live" : s.release_status.replace(/_/g, " ") || "Unknown"}</Status>
                <More label="What changed"><p className="text-xs">{s.release_note || "No note"} ({s.release})</p></More>
              </div>
            ) },
            { head: "Released", cell: (s) => <When at={s.released_at} /> },
            { head: "Processors used", right: true, cell: (s) => (s.cpu === null ? "Not measured" : s.cpu.toFixed(2)) },
            { head: "Memory", right: true, cell: (s) => (s.memory_mb === null ? "Not measured" : `${count(s.memory_mb)} MB`) },
          ]} />
        ) : (
          <p className="max-w-prose text-sm text-slate-600 dark:text-slate-300">
            Not connected. To see processor, memory and releases here, create an API key in Render and add it to the backend and worker as RENDER_API_KEY. Until then, open Render.
          </p>
        )}
      </Section>
    </div>
  );
}

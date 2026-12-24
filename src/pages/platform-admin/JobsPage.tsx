import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { opsGet, type Job, type Jobs } from "@/lib/opsApi";
import { count, duration, every, plural } from "@/lib/opsFormat";
import { Choice, More, OpsTable, PERIODS, PageHeader, PageState, Section, Status, When, opsWide, periodText, type Tone } from "@/components/platform-admin/opsUi";
import { opsMuted } from "@/components/platform-admin/opsStyles";

const STATUS: Record<Job["status"], { tone: Tone; word: string }> = {
  ok: { tone: "ok", word: "Working" }, failed: { tone: "bad", word: "Last run failed" }, late: { tone: "bad", word: "Stopped" },
  waiting: { tone: "unknown", word: "Not recorded yet" },
};

export default function JobsPage() {
  const [days, setDays] = useState(7);
  const { data: d, error, refetch } = useQuery({ queryKey: ["ops-jobs", days], queryFn: () => opsGet<Jobs>("jobs", { days }), placeholderData: (old) => old, refetchInterval: 60_000 });
  if (!d || error) return <div className={opsWide}><PageState error={error} onRetry={refetch} /></div>;
  const bad = d.counts.failed + d.counts.late;
  return (
    <div className={opsWide}>
      <PageHeader title="Background jobs" updatedAt={d.updated_at} actions={<Choice label="Period" value={days} options={PERIODS} onChange={setDays} />}>
        Work Mizan does by itself: briefings, reminders, invoices. {bad ? `${plural(bad, "job")} failing or stopped.` : "None failing."} Runs are for {periodText(d.days)}.
      </PageHeader>
      <Section title={plural(d.results.length, "job")}>
        <OpsTable rows={d.results} rowKey={(j) => j.name} empty="No jobs." columns={[
          { head: "Job", cell: (j) => <div><p className="font-semibold text-slate-900 dark:text-white">{j.label}</p><p className={opsMuted}>{j.purpose}</p></div> },
          { head: "Status", cell: (j) => (
            <div className="space-y-1">
              <Status tone={STATUS[j.status].tone}>{STATUS[j.status].word}</Status>
              {j.last_error ? <More label="Last error"><p className="max-w-sm break-words text-xs">{j.last_error} (<When at={j.last_failed_at} />)</p></More> : null}
            </div>
          ) },
          { head: "Runs", cell: (j) => every(j.every_seconds) },
          { head: "Last finished", cell: (j) => <When at={j.last_finished_at} /> },
          { head: "Times run", right: true, cell: (j) => count(j.runs) },
          { head: "Failed", right: true, cell: (j) => <span className={j.failures ? "font-semibold text-rose-700 dark:text-rose-400" : ""}>{count(j.failures)}</span> },
          { head: "Average time", right: true, cell: (j) => duration(j.avg_ms) },
        ]} />
        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">A job counts as stopped when it misses three runs in a row.</p>
      </Section>
    </div>
  );
}

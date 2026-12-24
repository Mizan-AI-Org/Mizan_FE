import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { opsGet, type MiyaPerformance } from "@/lib/opsApi";
import { count, dayLabel, duration, percent, plural } from "@/lib/opsFormat";
import { Choice, OpsTable, PERIODS, PageHeader, PageState, Section, Stat, Stats, When, opsWide, periodText } from "@/components/platform-admin/opsUi";
import { OpsChart } from "@/components/platform-admin/OpsCharts";

const CHANNELS: Record<string, string> = { whatsapp: "WhatsApp", web: "Web app", voice: "Voice" };
const LANGUAGES: Record<string, string> = { en: "English", fr: "French", ar: "Arabic", ary: "Darija", darija: "Darija", es: "Spanish" };

function SplitTable({ rows, head, name }: { rows: MiyaPerformance["by_channel"]; head: string; name: (raw: string) => string }) {
  return (
    <OpsTable rows={rows} rowKey={(r) => r.name || "none"} empty="Nothing in this period." columns={[
      { head, cell: (r) => name(r.name) },
      { head: "Answers", right: true, cell: (r) => count(r.turns) },
      { head: "Worked", right: true, cell: (r) => percent(r.worked_pct) },
      { head: "Last", cell: (r) => <When at={r.last_at} /> },
    ]} />
  );
}

export default function MiyaPerformancePage() {
  const [days, setDays] = useState(7);
  const { data: d, error, refetch } = useQuery({
    queryKey: ["ops-miya-performance", days], queryFn: () => opsGet<MiyaPerformance>("miya/performance", { days }), placeholderData: (old) => old,
  });
  if (!d || error) return <div className={opsWide}><PageState error={error} onRetry={refetch} /></div>;
  const a = d.actions;
  return (
    <div className={opsWide}>
      <PageHeader title="Miya's performance" updatedAt={d.updated_at} actions={<Choice label="Period" value={days} options={PERIODS} onChange={setDays} />}>
        Only measured facts, for {periodText(d.days)}.
      </PageHeader>
      <Section title="Answers">
        <Stats>
          <Stat label="Answers" value={count(d.turns)} to="/admin/agent/turns" meaning={`To ${plural(d.people, "person", "people")} in ${plural(d.conversations, "conversation")}.`} />
          <Stat label="Worked" value={percent(d.worked_pct)} tone={d.failed ? "warn" : undefined} to="/admin/agent/errors" meaning={`${count(d.failed)} failed. Miya asking a question back is not a failure.`} />
          <Stat label="Usual answer time" value={duration(d.p50_ms)} meaning={`Half of the answers are faster. From ${plural(d.timed, "timed answer")}.`} />
          <Stat label="Slow answers" value={d.p95_ms === null ? "Not measured" : `Over ${duration(d.p95_ms)}`} meaning="The slowest 5% take longer than this." />
        </Stats>
        {d.days > 1 ? (
          <div className="mt-6 grid gap-8 lg:grid-cols-2">
            <div className="min-w-0">
              <h4 className="mb-2 text-sm font-semibold text-slate-900 dark:text-white">Answers per day</h4>
              <OpsChart title="Answers per day" rows={d.by_day.map((r) => ({ ...r, ok: r.turns - r.failed }))} x="day" xLabel={dayLabel} format={count} stacked series={[{ key: "ok", label: "Worked" }, { key: "failed", label: "Failed" }]} />
            </div>
            <div className="min-w-0">
              <h4 className="mb-2 text-sm font-semibold text-slate-900 dark:text-white">Answer time per day</h4>
              <OpsChart title="Answer time per day" rows={d.by_day} x="day" xLabel={dayLabel} format={duration} kind="lines" series={[{ key: "p50_ms", label: "Usual" }, { key: "p95_ms", label: "Slowest 5%" }]} />
            </div>
          </div>
        ) : null}
      </Section>
      <Section title="Changes Miya proposed" note="Before changing anything, Miya prepares it and asks the person to confirm.">
        <Stats>
          <Stat label="Prepared" value={count(a.proposed)} meaning="Every change Miya got ready." />
          <Stat label="Done" value={count(a.done)} meaning="The person agreed and it was saved." />
          <Stat label="Refused" value={count(a.refused)} meaning="The person said no." />
          <Stat label="Failed" value={count(a.failed)} tone={a.failed ? "bad" : undefined} meaning="The person agreed but it could not be saved." />
        </Stats>
        <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
          {count(a.waiting)} still waiting for an answer, {count(a.replaced)} replaced by a newer one or left to expire.
        </p>
      </Section>
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="By channel"><SplitTable rows={d.by_channel} head="Channel" name={(n) => CHANNELS[n] ?? (n || "Not recorded")} /></Section>
        <Section title="By language" note="The language Miya answered in."><SplitTable rows={d.by_language} head="Language" name={(n) => LANGUAGES[n] ?? (n || "Not recorded")} /></Section>
      </div>
      <Section title="By version" note="Compare a release with the one before it. Answers from before versions were saved show as Not recorded.">
        <SplitTable rows={d.by_version} head="Version" name={(n) => n || "Not recorded"} />
      </Section>
      <Section title="Not measured" note="Mizan does not collect these yet, so there is no number to show.">
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600 dark:text-slate-300">
          <li>Thumbs up or down: people have no way to rate an answer.</li>
          <li>Whether an answer was correct: nobody checks answers one by one.</li>
        </ul>
      </Section>
    </div>
  );
}

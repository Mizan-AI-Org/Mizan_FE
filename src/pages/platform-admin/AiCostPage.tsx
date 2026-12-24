import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { opsGet, type AiCost } from "@/lib/opsApi";
import { count, dayLabel, plural, usd, when } from "@/lib/opsFormat";
import { Choice, OpsTable, PERIODS, PageHeader, PageState, Section, Stat, Stats, opsWide, periodText } from "@/components/platform-admin/opsUi";
import { OpsChart } from "@/components/platform-admin/OpsCharts";
import { opsLink } from "@/components/platform-admin/opsStyles";

export default function AiCostPage() {
  const [days, setDays] = useState(30);
  const { data: d, error, refetch } = useQuery({
    queryKey: ["ops-ai-cost", days], queryFn: () => opsGet<AiCost>("miya/cost", { days }), placeholderData: (old) => old,
  });
  if (!d || error) return <div className={opsWide}><PageState error={error} onRetry={refetch} /></div>;
  return (
    <div className={opsWide}>
      <PageHeader title="AI cost" updatedAt={d.updated_at} actions={<Choice label="Period" value={days} options={PERIODS} onChange={setDays} />}>
        Mizan's own estimate in US dollars, from the words used and Anthropic's list prices, for {periodText(d.days)}. The exact bill is in your Anthropic account.
      </PageHeader>
      <Section title="Total">
        <Stats>
          <Stat label="AI cost" value={usd(d.usd)} meaning="Everything below added up." />
          <Stat label="Chats with Miya" value={usd(d.chat_usd)} meaning={`${count(d.paid_turns)} of ${plural(d.turns, "answer")} used the AI. The rest cost nothing.`} />
          <Stat label="Files, photos and translation" value={d.other_recorded_since ? usd(d.other_usd) : "Not recorded yet"} meaning={d.other_recorded_since ? `Recorded since ${when(d.other_recorded_since)}.` : "Recording starts at the first use after this release."} />
          <Stat label="Average answer" value={d.usd_per_paid_turn === null ? "Not measured" : `$${d.usd_per_paid_turn.toFixed(4)}`} meaning="Per answer that used the AI." />
        </Stats>
        {d.days > 1 ? <div className="mt-6"><OpsChart title="AI cost per day" rows={d.by_day} x="day" xLabel={dayLabel} format={usd} series={[{ key: "usd", label: "AI cost" }]} /></div> : null}
      </Section>
      <Section title="By customer" note="Chats with Miya only.">
        <OpsTable rows={d.by_tenant} rowKey={(t) => t.id} empty="No answers in this period." columns={[
          { head: "Customer", cell: (t) => <Link className={opsLink} to={`/admin/tenants/${t.id}`}>{t.name}</Link> },
          { head: "Answers", right: true, cell: (t) => count(t.turns) },
          { head: "Cost", right: true, cell: (t) => usd(t.usd) },
        ]} />
      </Section>
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="By AI model">
          <OpsTable rows={d.by_model} rowKey={(m) => m.name || "none"} empty="No AI used in this period." columns={[
            { head: "Model", cell: (m) => m.name || "Not recorded" }, { head: "Answers", right: true, cell: (m) => count(m.turns) }, { head: "Cost", right: true, cell: (m) => usd(m.usd) },
          ]} />
        </Section>
        <Section title="Outside the chat">
          <OpsTable rows={d.by_feature} rowKey={(f) => f.name} empty="Nothing recorded in this period." columns={[
            { head: "Used for", cell: (f) => f.name }, { head: "Times", right: true, cell: (f) => `${count(f.calls)}${f.failed ? `, ${f.failed} failed` : ""}` }, { head: "Cost", right: true, cell: (f) => usd(f.usd) },
          ]} />
        </Section>
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400">Voice notes are turned into text on Mizan's own server and cost nothing extra.</p>
    </div>
  );
}

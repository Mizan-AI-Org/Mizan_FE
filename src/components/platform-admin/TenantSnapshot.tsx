import React from "react";
import { personName } from "@/lib/opsPeople";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { opsGet, type OpsTenantDetail } from "@/lib/opsApi";
import { count, duration, mad, percent, plural, usd, when } from "@/lib/opsFormat";
import { OpsTable, PageState, Section, Stat, Stats, Status, USE, When } from "@/components/platform-admin/opsUi";
import { opsLink } from "@/components/platform-admin/opsStyles";

type People = Array<{ id: string; first_name: string; last_name: string }>;

/** One customer's numbers and alerts (Overview), or what your team did there (Activity). */
export default function TenantSnapshot({ id, people = [], part }: { id: string; people?: People; part: "overview" | "activity" }) {
  /** The activity record keeps the sign-in email; here the person is shown by name. */
  const about = (target: string, targetId: string) => {
    const person = people.find((u) => u.id === targetId);
    return person || target.includes("@") ? personName(person?.first_name, person?.last_name) : target;
  };
  const { data: t, error, refetch } = useQuery({ queryKey: ["ops-tenant", id], queryFn: () => opsGet<OpsTenantDetail>(`tenants/${id}`) });
  if (!t || error) return <PageState error={error} onRetry={refetch} />;
  const m = t.messages_30d;
  const active = t.locations.filter((l) => l.is_active);
  if (part === "activity") {
    return (
      <Section title="What your team did here" action={<Link to="/admin/audit" className={opsLink}>All activity</Link>}>
        <OpsTable rows={t.actions} rowKey={(a) => a.id} empty="No admin action recorded for this customer." columns={[
          { head: "Action", cell: (a) => a.label }, { head: "About", cell: (a) => about(a.target, a.target_id) },
          { head: "Who", cell: (a) => a.actor_email }, { head: "When", cell: (a) => when(a.created_at) },
        ]} />
      </Section>
    );
  }
  const paying = t.money.state !== "free";
  return (
    <>
      <Section title="How this customer is doing" action={<Status tone={USE[t.use].tone}>{USE[t.use].word}</Status>} note={`Updated ${when(t.updated_at)}.`}>
        {t.reasons.length ? (
          <ul className="mb-4 list-disc space-y-1 pl-5 text-base text-slate-700 dark:text-slate-200">{t.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
        ) : null}
        <Stats>
          <Stat label="Last used" value={<When at={t.last_used_at} />} meaning="Someone wrote to Miya, clocked in, or opened the web app." />
          <Stat label="People using it, 7 days" value={`${count(t.used["7"].people)} of ${count(t.people)}`} meaning={`${count(t.used["7"].miya)} wrote to Miya, ${count(t.used["7"].clock)} clocked in, ${count(t.used["7"].web)} opened the web app.`} />
          {paying ? <><Stat label="Monthly value" value={mad(t.money.monthly_ht)} meaning={`Before tax. ${t.money.state_label}${t.money.counts_as_revenue ? "" : ", so not counted as revenue"}.`} />
          <Stat label="Owes" value={t.money.balance_ttc ? mad(t.money.balance_ttc) : "Nothing"} tone={t.money.overdue_ttc ? "bad" : undefined} meaning={t.money.overdue_ttc ? `${mad(t.money.overdue_ttc)} is overdue. Tax included.` : "Nothing overdue."} /></> : null}
          <Stat label="WhatsApp messages, 30 days" value={count(m.total)} to={`/admin/messages?restaurant_id=${id}&days=30`} meaning={m.total ? `${percent(m.delivered_pct)} delivered, ${count(m.failed)} failed.${m.reasons[0] ? ` Main reason: ${m.reasons[0].label}.` : ""}` : "None sent."} />
          <Stat label="Miya's answers, 30 days" value={count(t.miya_30d.turns)} tone={t.miya_30d.failed ? "warn" : undefined} meaning={t.miya_30d.turns ? `${count(t.miya_30d.failed)} failed. Usual answer time: ${duration(t.miya_30d.p50_ms)}.` : "Nobody wrote to Miya."} />
          <Stat label="AI cost, 30 days" value={usd(t.ai_usd_30d)} meaning="Our estimate, chats with Miya only." />
          <Stat label="Locations" value={count(active.length || 1)} meaning={active.length ? active.map((l) => l.name).join(", ") : "One site, no separate locations set up."} />
        </Stats>
      </Section>
      {t.alerts.length ? (
        <Section title="Alerts about this customer">
          <OpsTable rows={t.alerts} rowKey={(a) => a.id} empty="" columns={[
            { head: "Problem", cell: (a) => <div><p className="font-medium">{a.title}</p><p className="text-sm text-slate-600 dark:text-slate-300">{a.body}</p></div> },
            { head: "Started", cell: (a) => <When at={a.first_seen} /> },
            { head: "Cleared", cell: (a) => (a.resolved_at ? <When at={a.resolved_at} /> : "Still open") },
          ]} />
        </Section>
      ) : null}
    </>
  );
}

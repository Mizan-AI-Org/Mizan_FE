import React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { opsGet, opsPost, type OpsAlert, type Today } from "@/lib/opsApi";
import { verdicts } from "@/lib/opsVerdicts";
import { count, dayLabel, duration, mad, monthLabel, percent, plural, usd } from "@/lib/opsFormat";
import { PageHeader, PageState, Section, Stat, Stats, Status, When, opsWide } from "@/components/platform-admin/opsUi";
import { OpsChart } from "@/components/platform-admin/OpsCharts";
import { opsBtnGhost, opsLink } from "@/components/platform-admin/opsStyles";

function AlertRow({ alert }: { alert: OpsAlert }) {
  const client = useQueryClient();
  const seen = useMutation({
    mutationFn: () => opsPost(`alerts/${alert.id}/seen`),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ["ops-today"] });
      client.invalidateQueries({ queryKey: ["ops-alerts"] });
    },
  });
  return (
    <li className="flex flex-wrap items-start justify-between gap-3 border-t border-slate-100 py-3 first:border-t-0 dark:border-slate-800">
      <div className="min-w-0 max-w-prose">
        <div className="flex flex-wrap items-center gap-2">
          <Status tone={alert.severity === "critical" ? "bad" : "warn"}>{alert.severity === "critical" ? "Act now" : "Look into it"}</Status>
          <span className="font-semibold text-slate-900 dark:text-white">{alert.title}</span>
        </div>
        {alert.body ? <p className="mt-1 break-words text-sm text-slate-600 dark:text-slate-300">{alert.body}</p> : null}
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Started <When at={alert.first_seen} />{alert.seen_by ? `. Seen by ${alert.seen_by}` : ""}
        </p>
      </div>
      <div className="flex items-center gap-3">
        {!alert.seen_by ? <button type="button" className={opsBtnGhost} disabled={seen.isPending} onClick={() => seen.mutate()}>Mark as seen</button> : null}
        {alert.link ? <Link to={alert.link} className={opsLink}>Open</Link> : null}
      </div>
    </li>
  );
}

export default function TodayPage() {
  const { data: d, error, refetch } = useQuery({
    queryKey: ["ops-today"], queryFn: () => opsGet<Today>("today"), refetchInterval: 60_000,
  });
  if (!d || error) return <div className={opsWide}><PageState error={error} onRetry={refetch} /></div>;

  const { money, customers, system } = d;
  const { people, used } = customers;
  const week = d.messages["7d"];
  const miya = d.miya["7d"];
  const nothing = !d.alerts.length && !d.billing_todo_count && !customers.attention.length;

  return (
    <div className={opsWide}>
      <PageHeader title="Today" updatedAt={d.updated_at}>
        Your customers, your money and your system. The page refreshes itself every minute.
      </PageHeader>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {verdicts(d).map((v) => (
          <Link key={v.area} to={v.to} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-emerald-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600 dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-900 dark:text-white">{v.area}</span>
              <Status tone={v.tone}>{v.word}</Status>
            </div>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{v.reason}</p>
          </Link>
        ))}
      </div>

      <Section title="Needs your attention" note={nothing ? undefined : "Problems first, then customers and billing tasks."}>
        {nothing ? <p className="text-sm text-slate-600 dark:text-slate-300">Nothing needs you right now.</p> : null}
        <ul>
          {d.alerts.map((a) => <AlertRow key={a.id} alert={a} />)}
          {d.billing_todo.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 py-3 first:border-t-0 dark:border-slate-800">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <Status tone="warn">Billing task</Status>
                <span className="font-medium text-slate-900 dark:text-white">{b.title}</span>
              </div>
              <Link to={b.restaurant_id ? `/admin/tenants/${b.restaurant_id}` : "/admin/billing"} className={opsLink}>Open</Link>
            </li>
          ))}
          {customers.attention.slice(0, 8).map((t) => (
            <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 py-3 first:border-t-0 dark:border-slate-800">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Status tone={t.health === "risk" ? "bad" : "warn"}>{t.health === "risk" ? "Customer at risk" : "Customer to watch"}</Status>
                  <span className="font-medium text-slate-900 dark:text-white">{t.name}</span>
                </div>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{t.reasons.join(". ")}</p>
              </div>
              <Link to={`/admin/tenants/${t.id}`} className={opsLink}>Open</Link>
            </li>
          ))}
        </ul>
        {customers.attention.length > 8 ? (
          <Link to="/admin/tenants" className={`${opsLink} mt-2 inline-flex items-center gap-1 text-sm`}>
            See all {customers.attention.length} customers <ArrowRight className="h-4 w-4" />
          </Link>
        ) : null}
      </Section>

      <Section title="Money" note="In Moroccan dirhams, from your module prices and the invoices you issued.">
        <Stats>
          <Stat label="Expected each month" value={mad(money.expected_monthly_ht)} to="/admin/revenue"
            meaning={`Before tax, from ${plural(money.billed_tenants, "billed customer")}. Trials are not included.`} />
          <Stat label="Collected this month" value={mad(money.collected_month_ttc)} to="/admin/billing" meaning="Invoices marked paid since the 1st, tax included." />
          <Stat label="Waiting to be paid" value={mad(money.unpaid_ttc)} to="/admin/billing" tone={money.overdue_count ? "bad" : undefined}
            meaning={money.overdue_count ? `${mad(money.overdue_ttc)} of it is overdue. Tax included.` : `${plural(money.unpaid_count, "invoice")}, none overdue. Tax included.`} />
          <Stat label="Possible each month" value={mad(money.possible_monthly_ht)} to="/admin/revenue"
            meaning={`Not revenue: what ${plural(money.waiting_tenants, "customer")} on trial or not billed would pay, before tax.`} />
        </Stats>
      </Section>

      <Section title="Customers and people" note="Used Mizan means the person wrote to Miya, clocked in, or opened the web app.">
        <Stats>
          <Stat label="Customers" value={count(customers.tenants)} to="/admin/tenants"
            meaning={`Businesses with an account. ${count(customers.used_7d)} used Mizan in the last 7 days${customers.switched_off ? `, ${count(customers.switched_off)} switched off` : ""}.`} />
          <Stat label="People with an account" value={count(people.total)} to="/admin/users"
            meaning={`${plural(people.owners, "owner")} + ${plural(people.managers, "manager")} + ${count(people.staff)} staff. ${count(people.disabled)} disabled accounts are not counted.`} />
          <Stat label="People who used Mizan, 7 days" value={count(used["7"].people)} to="/admin/users"
            meaning={`${count(used["7"].miya)} wrote to Miya, ${count(used["7"].clock)} clocked in, ${count(used["7"].web)} opened the web app. One person can be in several.`} />
          <Stat label="In 24 hours and in 30 days" value={`${count(used["1"].people)} and ${count(used["30"].people)}`} to="/admin/users"
            meaning="Different people who used Mizan, counted the same way." />
        </Stats>
        <div className="mt-6 grid gap-8 lg:grid-cols-2">
          <div className="min-w-0">
            <h4 className="mb-2 text-sm font-semibold text-slate-900 dark:text-white">People with an account, by month</h4>
            <OpsChart title="People with an account, by month" rows={d.growth} x="month" xLabel={monthLabel} series={[{ key: "people", label: "People" }]} format={count} kind="lines" />
          </div>
          <div className="min-w-0">
            <h4 className="mb-2 text-sm font-semibold text-slate-900 dark:text-white">Customers, by month</h4>
            <OpsChart title="Customers, by month" rows={d.growth} x="month" xLabel={monthLabel} series={[{ key: "tenants", label: "Customers" }]} format={count} kind="lines" />
          </div>
        </div>
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
          Accounts that still exist today, by the month they joined. Deleted ones are not in the past months either.
        </p>
      </Section>

      <Section title="WhatsApp messages, last 7 days" note="Messages Mizan starts: briefings, tasks, reminders. Miya's replies in a chat are counted under Miya.">
        <Stats>
          <Stat label="Sent" value={count(week.total)} to="/admin/messages" meaning="Every message Mizan tried to send, failed ones included." />
          <Stat label="Delivered" value={percent(week.delivered_pct)} to="/admin/messages?status=delivered" meaning={`${count(week.delivered)} reached the phone, confirmed by WhatsApp.`} />
          <Stat label="Read" value={percent(week.read_pct)} to="/admin/messages?status=read" meaning={`${count(week.read)} opened. People can turn read receipts off, so the real number can be higher.`} />
          <Stat label="Failed" value={count(week.failed)} tone={week.failed ? "bad" : undefined} to="/admin/messages?status=failed"
            meaning={week.reasons[0] ? `Main reason: ${week.reasons[0].label}.` : "Nothing failed."} />
        </Stats>
        <div className="mt-6">
          <OpsChart title="WhatsApp messages per day" rows={d.messages.by_day.map((r) => ({ ...r, rest: r.total - r.failed }))} x="day" xLabel={dayLabel}
            series={[{ key: "rest", label: "Sent" }, { key: "failed", label: "Failed" }]} format={count} stacked />
        </div>
      </Section>

      <Section title="Miya, last 7 days">
        <Stats>
          <Stat label="Answers" value={count(miya.turns)} to="/admin/agent/turns" meaning={`From ${plural(miya.people, "person", "people")} on WhatsApp and the web.`} />
          <Stat label="Worked" value={percent(miya.worked_pct)} to="/admin/agent/errors" tone={miya.failed ? "warn" : undefined}
            meaning={miya.turns ? `${count(miya.failed)} failed. Miya asking a question back is not a failure.` : "Nobody wrote to Miya."} />
          <Stat label="Usual answer time" value={duration(miya.p50_ms)} to="/admin/agent/quality" meaning={miya.p95_ms ? `Half are faster. The slowest 5% take over ${duration(miya.p95_ms)}.` : "No answer was timed."} />
          <Stat label="AI cost, 30 days" value={usd(d.miya.usd_30d)} to="/admin/agent/cost" meaning={`${usd(d.miya.usd_today)} today. Our estimate from Anthropic's prices, not their bill.`} />
        </Stats>
      </Section>

      <Section title="System, last 24 hours" action={<Link to="/admin/health" className={opsLink}>Open health</Link>}>
        <div className="mb-4 flex flex-wrap gap-2">
          {system.services.map((s) => (
            <Status key={s.id} tone={s.status === "down" ? "bad" : s.status}>{s.name}</Status>
          ))}
        </div>
        <Stats>
          <Stat label="Requests" value={system.recording_since ? count(system.requests_24h) : "Not recorded yet"} to="/admin/health"
            meaning={system.recording_since ? "Every call to the Mizan API: app, WhatsApp and Miya." : "Recording starts with this release."} />
          <Stat label="Failed requests" value={system.recording_since ? count(system.failed_24h) : "Not recorded yet"} tone={system.failed_24h ? "bad" : undefined} to="/admin/errors" meaning="Requests that ended in a server error." />
          <Stat label="Average time" value={duration(system.avg_ms_24h)} to="/admin/health" meaning="How long the API takes. Chats with Miya take longer and are included." />
          <Stat label="Background jobs" value={`${count(system.jobs.total - system.jobs.failed - system.jobs.late)} of ${count(system.jobs.total)}`} to="/admin/jobs"
            tone={system.jobs.failed + system.jobs.late ? "bad" : undefined} meaning={`Without a problem. ${count(system.jobs.failed)} failing, ${count(system.jobs.late)} stopped.`} />
        </Stats>
      </Section>
    </div>
  );
}

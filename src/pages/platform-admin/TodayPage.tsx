import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ArrowRight, ChevronDown, XCircle } from "lucide-react";
import { opsGet, opsPost, type Today } from "@/lib/opsApi";
import { personName } from "@/lib/opsPeople";
import { doubts, headline, sideVerdicts, todoRows, urgentElsewhere, type TodoRow } from "@/lib/opsToday";
import { count, dayLabel, duration, mad, monthLabel, percent, plural, usd, when } from "@/lib/opsFormat";
import { PageHeader, PageState, Section, Stat, Stats, Status, When, opsWide } from "@/components/platform-admin/opsUi";
import { OpsChart } from "@/components/platform-admin/OpsCharts";
import type { Side } from "@/components/platform-admin/opsNav";
import { TwoSides } from "@/components/platform-admin/OpsHelp";
import { opsBtnGhost, opsBtnPrimary, opsCard, opsLink } from "@/components/platform-admin/opsStyles";

const SHOWN = 5;
const WELCOMED = "ops-welcomed";

/** First visit only: what the two sides are. Afterwards the same words are behind Help. */
function Welcome() {
  const [open, setOpen] = useState(() => { try { return !localStorage.getItem(WELCOMED); } catch { return false; } });
  if (!open) return null;
  return (
    <section aria-label="Welcome" className={`${opsCard} border-[var(--ops-ink)] p-5 sm:p-7 dark:border-[var(--ops-ink)]`}>
      <h3 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">Welcome. This admin has two sides.</h3>
      <p className="mb-5 mt-1 max-w-prose text-slate-600 dark:text-slate-300">Change side with the switch in the menu. The number beside a link says how many things are waiting there.</p>
      <TwoSides />
      <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="button" className={opsBtnPrimary} onClick={() => { try { localStorage.setItem(WELCOMED, "1"); } catch { /* it shows again next time */ } setOpen(false); }}>Got it</button>
        <p className="text-sm text-slate-600 dark:text-slate-300">You can read this again under Help, at the top.</p>
      </div>
    </section>
  );
}

function Todo({ row }: { row: TodoRow }) {
  const client = useQueryClient();
  const unseen = row.alerts.filter((a) => !a.seen_by);
  const seen = useMutation({
    mutationFn: () => Promise.all(unseen.map((a) => opsPost(`alerts/${a.id}/seen`))),
    onSettled: () => {
      client.invalidateQueries({ queryKey: ["ops-today"] });
      client.invalidateQueries({ queryKey: ["ops-alerts"] });
    },
  });
  const seenBy = [...new Set(row.alerts.filter((a) => a.seen_by).map((a) => personName(a.seen_by)))].join(", ");
  return (
    <li className="flex flex-col gap-3 border-t border-slate-100 py-4 first:border-t-0 first:pt-0 last:pb-0 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 max-w-prose">
        <Status tone={row.tone}>{row.label}</Status>
        <p className="mt-1.5 break-words text-base font-semibold text-slate-900 dark:text-white">{row.title}</p>
        {row.lines.length ? <p className="mt-0.5 break-words text-sm text-slate-600 dark:text-slate-300">{row.lines.join(". ")}</p> : null}
        {row.alerts.length ? (
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Started <When at={row.alerts[0].first_seen} />{seenBy ? `. Seen by ${seenBy}` : ""}
          </p>
        ) : null}
        {unseen.length || row.billing ? (
          <p className="mt-1.5 flex flex-wrap gap-x-5 text-sm">
            {unseen.length ? <button type="button" className={opsLink} disabled={seen.isPending} onClick={() => seen.mutate()}>Mark as seen</button> : null}
            {row.billing ? <Link to="/admin/billing" className={opsLink} aria-label={`Task for ${row.title}`}>See the task</Link> : null}
          </p>
        ) : null}
        {seen.error ? <p role="alert" className="mt-1 text-sm text-rose-700 dark:text-rose-400">{(seen.error as Error).message}</p> : null}
      </div>
      <Link to={row.to} className={`${opsBtnGhost} shrink-0 sm:min-w-40`} aria-label={`${row.button}: ${row.title}`}>{row.button}</Link>
    </li>
  );
}

export default function TodayPage({ side = "business" }: { side?: Side }) {
  const [all, setAll] = useState(false);
  const [numbers, setNumbers] = useState(false);
  const { data: d, error, refetch } = useQuery({
    queryKey: ["ops-today"], queryFn: () => opsGet<Today>("today"), refetchInterval: 60_000,
  });
  if (!d || error) return <div className={opsWide}><PageState error={error} onRetry={refetch} /></div>;

  const { money, customers, system } = d;
  const { people, used } = customers;
  const week = d.messages["7d"];
  const miya = d.miya["7d"];
  const rows = todoRows(d, side);
  const elsewhere = urgentElsewhere(d, side);
  const moreTasks = side === "business" ? d.billing_todo_count - d.billing_todo.length : 0;
  // A service nobody checked has no alert: without this the page would say so and give nowhere to go.
  const doubt = side === "technology" && !rows.length ? doubts(d) : [];

  return (
    <div className={opsWide}>
      <PageHeader title={headline(d, side)}>Updated {when(d.updated_at)}, and again every minute.</PageHeader>

      {side === "business" ? <Welcome /> : null}

      {elsewhere ? (
        <Link to={elsewhere.to} className="flex items-center gap-3 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-base font-semibold text-rose-900 hover:bg-rose-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-100 dark:hover:bg-rose-950">
          <XCircle className="h-5 w-5 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1">{side === "business" ? "Technology" : "Business"} problem: {elsewhere.text}</span>
          <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
        </Link>
      ) : null}

      {rows.length || doubt.length ? (
        <Section title="What to do" note="The most urgent first.">
          <ul>
            {(all ? rows : rows.slice(0, SHOWN)).map((row) => <Todo key={row.key} row={row} />)}
            {doubt.map((v) => <Todo key={v.area} row={{ key: v.area, tone: v.tone === "bad" ? "bad" : "warn", label: v.word, title: v.reason, lines: [], to: v.to, button: "Take a look", billing: false, alerts: [] }} />)}
          </ul>
          {rows.length > SHOWN || moreTasks > 0 ? (
            <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-sm">
              {rows.length > SHOWN ? <button type="button" className={opsLink} aria-expanded={all} onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show ${rows.length - SHOWN} more`}</button> : null}
              {moreTasks > 0 ? <Link to="/admin/billing" className={opsLink}>{plural(moreTasks, "more task")}</Link> : null}
            </div>
          ) : null}
        </Section>
      ) : null}

      <Section title="This week">
        {side === "business" ? (
          <Stats>
            <Stat label="Businesses using Mizan" value={`${count(customers.used_7d)} of ${count(customers.tenants - customers.switched_off)}`} to="/admin/tenants" meaning="At least one person used it in the last 7 days." />
            <Stat label="People using Mizan" value={count(used["7"].people)} to="/admin/users" meaning={`Out of ${count(people.total)} with an account.`} />
            <Stat label="WhatsApp messages delivered" value={week.total ? percent(week.delivered_pct) : "None sent"} to="/admin/messages" tone={week.failed ? "warn" : undefined}
              meaning={week.total ? `${count(week.total)} sent, ${count(week.failed)} failed.` : "Mizan sent no message in 7 days."} />
            {money.charging_on
              ? <Stat label="Waiting to be paid" value={mad(money.unpaid_ttc)} to="/admin/billing" tone={money.overdue_count ? "bad" : undefined} meaning={money.overdue_count ? `${mad(money.overdue_ttc)} of it is overdue.` : "Nothing overdue."} />
              : <Stat label="Messages answered by Miya" value={count(miya.turns)} to="/admin/agent/conversations" meaning={miya.turns ? `From ${plural(miya.people, "person", "people")}. ${count(miya.failed)} failed.` : "Nobody wrote to Miya."} />}
          </Stats>
        ) : (
          <Stats>
            <Stat label="Miya's answers that worked" value={miya.turns ? percent(miya.worked_pct) : "None"} to="/admin/agent/errors" tone={miya.failed ? "warn" : undefined} meaning={miya.turns ? `${count(miya.failed)} of ${count(miya.turns)} failed.` : "Nobody wrote to Miya."} />
            <Stat label="Usual answer time" value={duration(miya.p50_ms)} to="/admin/agent/quality" meaning="Half of the answers are faster than this." />
            <Stat label="Failed requests, 24 hours" value={system.recording_since ? count(system.failed_24h) : "Not recorded yet"} tone={system.failed_24h ? "bad" : undefined} to="/admin/errors" meaning={`Out of ${count(system.requests_24h)}.`} />
            <Stat label="Background jobs working" value={`${count(system.jobs.total - system.jobs.failed - system.jobs.late)} of ${count(system.jobs.total)}`} to="/admin/jobs" tone={system.jobs.failed + system.jobs.late ? "bad" : undefined} meaning="Work Mizan does by itself, such as reminders." />
          </Stats>
        )}
      </Section>

      <button type="button" className={opsBtnGhost} aria-expanded={numbers} onClick={() => setNumbers(!numbers)}>
        {numbers ? "Hide the other numbers" : "See all numbers"}
        <ChevronDown className={`h-4 w-4 ${numbers ? "rotate-180" : ""}`} aria-hidden />
      </button>

      {!numbers ? null : <>
      <Section title="Each area at a glance">
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {sideVerdicts(d, side).map((v) => (
            <li key={v.area} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5">
              <Link to={v.to} className={`${opsLink} w-28`}>{v.area}</Link>
              <Status tone={v.tone}>{v.word}</Status>
              <span className="text-sm text-slate-600 dark:text-slate-300">{v.reason}</span>
            </li>
          ))}
        </ul>
      </Section>
      {side === "business" ? <>
      {money.charging_on ? <Section title="Money" note="In Moroccan dirhams, from your module prices and the invoices you issued.">
        <Stats>
          <Stat label="Expected each month" value={mad(money.expected_monthly_ht)} to="/admin/revenue"
            meaning={`Before tax, from ${plural(money.billed_tenants, "billed customer")}. Trials are not included.`} />
          <Stat label="Collected this month" value={mad(money.collected_month_ttc)} to="/admin/billing" meaning="Invoices marked paid since the 1st, tax included." />
          <Stat label="Waiting to be paid" value={mad(money.unpaid_ttc)} to="/admin/billing" tone={money.overdue_count ? "bad" : undefined}
            meaning={money.overdue_count ? `${mad(money.overdue_ttc)} of it is overdue. Tax included.` : `${plural(money.unpaid_count, "invoice")}, none overdue. Tax included.`} />
          <Stat label="Possible each month" value={mad(money.possible_monthly_ht)} to="/admin/revenue"
            meaning={`Not revenue: what ${plural(money.waiting_tenants, "customer")} on trial or not billed would pay, before tax.`} />
        </Stats>
      </Section> : null}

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
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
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
      </> : <>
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
      </>}
      </>}
    </div>
  );
}

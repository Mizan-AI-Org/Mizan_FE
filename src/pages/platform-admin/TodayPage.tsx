import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ChevronDown } from "lucide-react";
import { opsGet, opsPost, type Today } from "@/lib/opsApi";
import { personName } from "@/lib/opsPeople";
import { allTodoRows, headline, type TodoRow } from "@/lib/opsToday";
import { count, dayLabel, duration, mad, monthLabel, percent, plural, usd, when } from "@/lib/opsFormat";
import { verdicts } from "@/lib/opsVerdicts";
import { PageHeader, PageState, Section, Stat, Stats, Status, When, opsWide } from "@/components/platform-admin/opsUi";
import { OpsChart } from "@/components/platform-admin/OpsCharts";
import { opsBtnGhost, opsLink } from "@/components/platform-admin/opsStyles";

const SHOWN = 8;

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
            Since: <When at={row.alerts[0].first_seen} />{seenBy ? `. Seen by ${seenBy}` : ""}
          </p>
        ) : null}
        {unseen.length || row.billing ? (
          <p className="mt-1.5 flex flex-wrap gap-x-5 text-sm">
            {unseen.length ? (
              <button type="button" className={opsLink} disabled={seen.isPending} onClick={() => seen.mutate()}>
                Mark as seen
              </button>
            ) : null}
            {row.billing ? (
              <Link to="/admin/billing" className={opsLink} aria-label={`Task for ${row.title}`}>
                See the task
              </Link>
            ) : null}
          </p>
        ) : null}
        {seen.error ? <p role="alert" className="mt-1 text-sm text-rose-700 dark:text-rose-400">{(seen.error as Error).message}</p> : null}
      </div>
      <Link to={row.to} className={`${opsBtnGhost} shrink-0 sm:min-w-40`} aria-label={`${row.button}: ${row.title}`}>
        {row.button}
      </Link>
    </li>
  );
}

export default function TodayPage() {
  const [all, setAll] = useState(false);
  const [numbers, setNumbers] = useState(false);
  const { data: d, error, refetch } = useQuery({
    queryKey: ["ops-today"],
    queryFn: () => opsGet<Today>("today"),
    refetchInterval: 60_000,
  });
  if (!d || error) {
    return (
      <div className={opsWide}>
        <PageState error={error} onRetry={refetch} />
      </div>
    );
  }

  const { money, customers, system } = d;
  const { people, used } = customers;
  const week = d.messages["7d"];
  const miya = d.miya["7d"];
  const rows = allTodoRows(d);
  const pendingCount = d.pending_signup_count ?? d.pending_signups?.length ?? 0;
  const moreTasks = d.billing_todo_count - d.billing_todo.length;
  const allVerdicts = verdicts(d);

  return (
    <div className={opsWide}>
      <PageHeader title={headline(d)}>Updated {when(d.updated_at)}, and again every minute.</PageHeader>

      {pendingCount ? (
        <Link
          to="/admin/signups"
          className="flex items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-base font-semibold text-amber-950 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-50"
        >
          <span className="min-w-0 flex-1">
            {plural(pendingCount, "new signup")} waiting for approval
          </span>
          <span className={opsLink}>Review</span>
        </Link>
      ) : null}

      {rows.length ? (
        <Section title="What to do" note="The most urgent first.">
          <ul>
            {(all ? rows : rows.slice(0, SHOWN)).map((row) => (
              <Todo key={row.key} row={row} />
            ))}
          </ul>
          {rows.length > SHOWN || moreTasks > 0 ? (
            <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-sm">
              {rows.length > SHOWN ? (
                <button type="button" className={opsLink} aria-expanded={all} onClick={() => setAll(!all)}>
                  {all ? "Show fewer" : `Show ${rows.length - SHOWN} more`}
                </button>
              ) : null}
              {moreTasks > 0 ? (
                <Link to="/admin/billing" className={opsLink}>
                  {plural(moreTasks, "more billing task")}
                </Link>
              ) : null}
            </div>
          ) : null}
        </Section>
      ) : null}

      <Section title="This week">
        <Stats>
          <Stat
            label="Businesses using Mizan"
            value={`${count(customers.used_7d)} of ${count(customers.tenants - customers.switched_off)}`}
            to="/admin/tenants"
            meaning="At least one person used it in the last 7 days."
          />
          <Stat label="People using Mizan" value={count(used["7"].people)} to="/admin/users" meaning={`Out of ${count(people.total)} with an account.`} />
          <Stat
            label="WhatsApp messages delivered"
            value={week.total ? percent(week.delivered_pct) : "None sent"}
            to="/admin/messages"
            tone={week.failed ? "warn" : undefined}
            meaning={week.total ? `${count(week.total)} sent, ${count(week.failed)} failed.` : "Mizan sent no message in 7 days."}
          />
          <Stat
            label="Miya's answers that worked"
            value={miya.turns ? percent(miya.worked_pct) : "None"}
            to="/admin/agent/errors"
            tone={miya.failed ? "warn" : undefined}
            meaning={miya.turns ? `${count(miya.failed)} of ${count(miya.turns)} failed.` : "Nobody wrote to Miya."}
          />
        </Stats>
        <div className="mt-8 grid gap-8 lg:grid-cols-2">
          <div className="min-w-0">
            <h4 className="mb-2 text-sm font-semibold text-slate-900 dark:text-white">People with an account, by month</h4>
            <OpsChart
              title="People with an account, by month"
              rows={d.growth}
              x="month"
              xLabel={monthLabel}
              series={[{ key: "people", label: "People" }]}
              format={count}
              kind="lines"
            />
          </div>
          <div className="min-w-0">
            <h4 className="mb-2 text-sm font-semibold text-slate-900 dark:text-white">Customers, by month</h4>
            <OpsChart
              title="Customers, by month"
              rows={d.growth}
              x="month"
              xLabel={monthLabel}
              series={[{ key: "tenants", label: "Customers" }]}
              format={count}
              kind="lines"
            />
          </div>
        </div>
      </Section>

      <button type="button" className={opsBtnGhost} aria-expanded={numbers} onClick={() => setNumbers(!numbers)}>
        {numbers ? "Hide the other numbers" : "See all numbers"}
        <ChevronDown className={`h-4 w-4 ${numbers ? "rotate-180" : ""}`} aria-hidden />
      </button>

      {!numbers ? null : (
        <>
          <Section title="Each area at a glance">
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {allVerdicts.map((v) => (
                <li key={v.area} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5">
                  <Link to={v.to} className={`${opsLink} w-28`}>
                    {v.area}
                  </Link>
                  <Status tone={v.tone}>{v.word}</Status>
                  <span className="text-sm text-slate-600 dark:text-slate-300">{v.reason}</span>
                </li>
              ))}
            </ul>
          </Section>

          {money.charging_on ? (
            <Section title="Money" note="In Moroccan dirhams, from your module prices and the invoices you issued.">
              <Stats>
                <Stat
                  label="Expected each month"
                  value={mad(money.expected_monthly_ht)}
                  to="/admin/revenue"
                  meaning={`Before tax, from ${plural(money.billed_tenants, "billed customer")}. Trials are not included.`}
                />
                <Stat label="Collected this month" value={mad(money.collected_month_ttc)} to="/admin/billing" meaning="Invoices marked paid since the 1st, tax included." />
                <Stat
                  label="Waiting to be paid"
                  value={mad(money.unpaid_ttc)}
                  to="/admin/billing"
                  tone={money.overdue_count ? "bad" : undefined}
                  meaning={
                    money.overdue_count
                      ? `${mad(money.overdue_ttc)} of it is overdue. Tax included.`
                      : `${plural(money.unpaid_count, "invoice")}, none overdue. Tax included.`
                  }
                />
              </Stats>
            </Section>
          ) : null}

          <Section title="Miya, last 7 days">
            <Stats>
              <Stat label="Answers" value={count(miya.turns)} to="/admin/agent/turns" meaning={`From ${plural(miya.people, "person", "people")} on WhatsApp and the web.`} />
              <Stat label="Usual answer time" value={duration(miya.p50_ms)} to="/admin/agent/quality" meaning="Half of the answers are faster than this." />
              <Stat label="AI cost, 30 days" value={usd(d.miya.usd_30d)} to="/admin/agent/cost" meaning={`${usd(d.miya.usd_today)} today.`} />
            </Stats>
          </Section>

          <Section title="System, last 24 hours" action={<Link to="/admin/health" className={opsLink}>Open health</Link>}>
            <Stats>
              <Stat
                label="Failed requests, 24 hours"
                value={system.recording_since ? count(system.failed_24h) : "Not recorded yet"}
                tone={system.failed_24h ? "bad" : undefined}
                to="/admin/errors"
                meaning={`Out of ${count(system.requests_24h)}.`}
              />
              <Stat
                label="Background jobs working"
                value={`${count(system.jobs.total - system.jobs.failed - system.jobs.late)} of ${count(system.jobs.total)}`}
                to="/admin/jobs"
                tone={system.jobs.failed + system.jobs.late ? "bad" : undefined}
                meaning="Work Mizan does by itself, such as reminders."
              />
            </Stats>
          </Section>

          {d.pending_signups?.length ? (
            <Section title="Recent signups" action={<Link to="/admin/signups" className={opsLink}>All signups</Link>}>
              <ul className="space-y-2 text-sm">
                {d.pending_signups.map((s) => (
                  <li key={s.id} className="flex flex-wrap justify-between gap-2 border-b border-slate-100 py-2 dark:border-slate-800">
                    <span className="font-medium text-slate-900 dark:text-white">{s.name}</span>
                    <span className="text-slate-600 dark:text-slate-300">{s.owner ? personName(s.owner.name) : "No owner"}</span>
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}
        </>
      )}
    </div>
  );
}
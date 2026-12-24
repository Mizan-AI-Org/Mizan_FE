import React, { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { opsGet, opsPost, type AlertList } from "@/lib/opsApi";
import { personName } from "@/lib/opsPeople";
import { plural } from "@/lib/opsFormat";
import { Choice, OpsTable, PageHeader, PageState, Section, Status, When, opsWide } from "@/components/platform-admin/opsUi";
import OpsPagination from "@/components/platform-admin/OpsPagination";
import { opsBtnGhost, opsLink } from "@/components/platform-admin/opsStyles";

type TestResult = { sent: { whatsapp: number; email: boolean | number }; expected: { whatsapp: number; email: number } };

const RULES = [
  ["A service is not working", "Two checks in a row fail"],
  ["A background job fails or stops", "The last run failed, or three runs were missed"],
  ["Server errors", "5 or more in 30 minutes, and at least 2% of requests"],
  ["WhatsApp messages failing", "5 or more in 24 hours, and at least 10%"],
  ["Miya failing", "3 or more in 6 hours, and at least 10% of answers"],
  ["Miya is slow", "The slowest 5% take over a minute"],
  ["AI cost is high", "Over $5 today and 3 times the usual day"],
  ["A briefing was not sent", "2 hours after its time, or Miya could not write it"],
  ["A customer goes quiet", "Nobody there used Mizan for 7 days"],
];

export default function AlertsPage() {
  const [open, setOpen] = useState<"1" | "0">("1");
  const [page, setPage] = useState(1);
  const { data: d, error, refetch, isFetching } = useQuery({
    queryKey: ["ops-alerts", open, page], queryFn: () => opsGet<AlertList>("alerts", { open, page }), placeholderData: (old) => old,
  });
  const test = useMutation({ mutationFn: () => opsPost<TestResult>("alerts/test") });
  if (!d || error) return <div className={opsWide}><PageState error={error} onRetry={refetch} /></div>;
  const to = d.sent_to;
  const emails = to.email_ready ? to.emails : [];
  const nobody = !to.whatsapp_numbers.length && !emails.length;
  return (
    <div className={opsWide}>
      <PageHeader title="Alerts" updatedAt={d.updated_at} actions={
        <Choice label="Show" value={open} onChange={(v) => { setOpen(v); setPage(1); }} options={[{ value: "1", label: "Open" }, { value: "0", label: "All" }]} />
      }>
        Mizan checks for problems every 5 minutes and tells you once when one starts and once when it clears.
      </PageHeader>
      <Section title="Who gets them" action={<button type="button" className={opsBtnGhost} disabled={nobody || test.isPending} onClick={() => test.mutate()}>{test.isPending ? "Sending" : "Send a test"}</button>}>
        {nobody ? (
          <div className="space-y-2">
            <Status tone="bad">Nobody</Status>
            <p className="max-w-prose text-sm text-slate-600 dark:text-slate-300">
              Problems show here but no message is sent. Add phone numbers to BILLING_OPS_WHATSAPP and emails to BILLING_OPS_EMAILS on the backend and the worker in Render.
            </p>
          </div>
        ) : (
          <ul className="space-y-1 text-sm text-slate-700 dark:text-slate-200">
            <li>WhatsApp: {to.whatsapp_numbers.length ? to.whatsapp_numbers.join(", ") : "no number set"}</li>
            <li>Email: {to.emails.length ? to.emails.join(", ") : "no address set"}{to.emails.length && !to.email_ready ? ". Email is not set up on this server, so these get nothing." : ""}</li>
          </ul>
        )}
        {!nobody && !emails.length ? <p className="mt-2 text-sm text-amber-700 dark:text-amber-300">If WhatsApp itself breaks, that alert has no way to reach you. Add an email address.</p> : null}
        {test.data ? <p role="status" className="mt-3 text-sm">Test sent: {test.data.sent.whatsapp} of {test.data.expected.whatsapp} on WhatsApp, email {test.data.sent.email ? "sent" : test.data.expected.email ? "not sent" : "not set"}.</p> : null}
        {test.error ? <p role="alert" className="mt-3 text-sm text-rose-700 dark:text-rose-400">{(test.error as Error).message}</p> : null}
      </Section>
      <Section title={open === "1" ? plural(d.count, "open alert") : "Every alert, last 90 days"}>
        <OpsTable rows={d.results} rowKey={(a) => a.id} busy={isFetching} empty="No alerts." columns={[
          { head: "Problem", cell: (a) => <div><p className="font-semibold text-slate-900 dark:text-white">{a.title}</p><p className="max-w-prose text-xs text-slate-600 dark:text-slate-300">{a.body}</p></div> },
          { head: "Level", cell: (a) => <Status tone={a.resolved_at ? "ok" : a.severity === "critical" ? "bad" : "warn"}>{a.resolved_at ? "Cleared" : a.severity === "critical" ? "Act now" : "Look into it"}</Status> },
          { head: "Started", cell: (a) => <When at={a.first_seen} /> },
          { head: "Cleared", cell: (a) => (a.resolved_at ? <When at={a.resolved_at} /> : "Still open") },
          { head: "Seen by", cell: (a) => (a.seen_by ? personName(a.seen_by) : "Nobody yet") },
          { head: "Open", cell: (a) => (a.link ? <Link className={opsLink} to={a.link}>Open</Link> : "") },
        ]} />
        <OpsPagination page={d.page} pageSize={d.page_size} total={d.count} onPageChange={setPage} />
      </Section>
      <Section title="What raises an alert">
        <dl className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
          {RULES.map(([name, rule]) => (
            <div key={name} className="grid gap-x-6 py-2 sm:grid-cols-2"><dt className="font-medium text-slate-900 dark:text-white">{name}</dt><dd className="text-slate-600 dark:text-slate-300">{rule}</dd></div>
          ))}
        </dl>
        <p className="mt-4 max-w-prose text-sm text-slate-600 dark:text-slate-300">
          If everything goes down at once, Mizan cannot message you. For that you need a monitor outside Mizan watching the address /ready/.
        </p>
      </Section>
    </div>
  );
}

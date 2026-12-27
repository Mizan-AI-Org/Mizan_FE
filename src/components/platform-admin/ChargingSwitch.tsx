import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, CircleDashed } from "lucide-react";
import type { Charging } from "@/lib/opsApi";
import { plural, when } from "@/lib/opsFormat";
import { platformApi } from "@/lib/platformApi";
import { ConfirmDialog } from "@/components/platform-admin/OpsDialog";
import { PageState } from "@/components/platform-admin/opsUi";
import { opsBtnGhost, opsBtnPrimary, opsCard } from "@/components/platform-admin/opsStyles";

const day = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

/** The one switch that decides whether anybody is billed. */
export function ChargingSwitch() {
  const client = useQueryClient();
  const [asking, setAsking] = useState(false);
  const { data: c, error, refetch } = useQuery({ queryKey: ["ops-charging"], queryFn: () => platformApi.charging() });
  const change = useMutation({
    mutationFn: (on: boolean) => platformApi.setCharging(on),
    onSuccess: (next) => {
      client.setQueryData<Charging>(["ops-charging"], next);
      setAsking(false);
      // Prices, statuses and tasks all follow the switch.
      client.invalidateQueries({ predicate: (q) => /^(ops-|platform-(tenant|invoices|billing))/.test(String(q.queryKey[0])) && q.queryKey[0] !== "ops-charging" });
    },
  });
  if (!c || error) return <PageState error={error} onRetry={refetch} />;
  const Icon = c.on ? CheckCircle2 : CircleDashed;
  const all = plural(c.businesses, "business", "businesses");
  return (
    <section aria-label="Charging" className={`${opsCard} p-5 sm:p-7`}>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 gap-4">
          <Icon className={`mt-0.5 h-7 w-7 shrink-0 ${c.on ? "text-[var(--ops-ink)]" : "text-slate-500 dark:text-slate-400"}`} aria-hidden />
          <div className="min-w-0">
            <h3 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">{c.on ? "Charging is on" : "Charging is off. Nobody is billed."}</h3>
            <p className="mt-1 max-w-prose text-base text-slate-600 dark:text-slate-300">
              {c.on ? `Businesses are invoiced after their free trial and pay by ${c.provider.toLowerCase()}.` : "Every business can use everything for free. They see no price, no trial and no invoice."}
            </p>
            {c.changed_at ? <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Turned {c.on ? "on" : "off"} {when(c.changed_at)}{c.changed_by ? ` by ${c.changed_by}` : ""}.</p> : null}
          </div>
        </div>
        <button type="button" role="switch" aria-checked={c.on} aria-label="Charging" onClick={() => { change.reset(); setAsking(true); }}
          className={`${c.on ? opsBtnGhost : opsBtnPrimary} shrink-0 sm:min-w-44`}>{c.on ? "Turn charging off" : "Turn charging on"}</button>
      </div>
      {!c.on ? (
        <div className="mt-6 border-t border-slate-100 pt-5 dark:border-slate-800">
          <h4 className="font-semibold text-slate-900 dark:text-white">What happens when you turn it on</h4>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-slate-600 dark:text-slate-300">
            <li>{all} would start a new free trial of {plural(c.trial_days, "day")} that same day.</li>
            <li>Each owner is told once, with their price.</li>
            <li>The first invoices would go out after the trial. If you turned it on today, that is {day(c.first_invoice_on)}.</li>
            <li>Nothing is charged for the time before.</li>
          </ul>
        </div>
      ) : null}
      {asking ? (
        <ConfirmDialog title={c.on ? "Turn charging off?" : `Start charging ${all}?`} action={c.on ? "Turn charging off" : "Turn charging on"} danger={!c.on}
          busy={change.isPending} error={change.error} onConfirm={() => change.mutate(!c.on)} onClose={() => setAsking(false)}>
          {c.on ? (
            <p>Invoices, reminders and trials stop for {all} right away, and everything opens again for everyone. Invoices already paid stay on record.</p>
          ) : (
            <>
              <p>{all} will start a free trial of {plural(c.trial_days, "day")} today, and each owner gets a message about it.</p>
              <p>The first invoices go out on {day(c.first_invoice_on)}. Check your prices and bank details first: customers will see them.</p>
            </>
          )}
        </ConfirmDialog>
      ) : null}
    </section>
  );
}

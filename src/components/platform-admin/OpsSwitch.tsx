import React from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, CheckCircle2, HelpCircle, XCircle } from "lucide-react";
import { homeOf, SIDE_IDS, SIDES, type Side } from "@/components/platform-admin/opsNav";
import type { Today } from "@/lib/opsApi";
import { sideStatus } from "@/lib/opsToday";
import { cn } from "@/lib/utils";

const ICONS = { ok: CheckCircle2, warn: AlertTriangle, bad: XCircle, off: HelpCircle, unknown: HelpCircle };

/** Business or Technology. The page's address decides which half is lit, so a link to the other side moves it too. */
export function OpsSwitch({ side, today, failed }: { side: Side; today?: Today; failed: boolean }) {
  return (
    <nav aria-label="Side of the admin" className="relative grid grid-cols-2 rounded-2xl bg-slate-100 p-1 dark:bg-slate-800">
      <span aria-hidden className="ops-thumb absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-xl bg-[var(--ops-solid)] shadow-sm" />
      {SIDE_IDS.map((id) => {
        const on = id === side;
        const status = today ? sideStatus(today, id) : null;
        const Icon = ICONS[status?.tone ?? "unknown"];
        return (
          <Link
            key={id}
            to={homeOf(id)}
            aria-current={on ? "true" : undefined}
            className={cn(
              "relative rounded-xl px-2 py-2.5 text-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ops-ink)]",
              on ? "text-[var(--ops-on-solid)]" : "text-slate-700 hover:text-slate-950 dark:text-slate-200 dark:hover:text-white",
            )}
          >
            <span className="block text-[15px] font-semibold leading-tight">{SIDES[id].label}</span>
            <span className="mt-1 flex min-h-4 items-center justify-center gap-1 whitespace-nowrap text-xs font-medium">
              {status ? <><Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />{status.word}</> : failed ? "Status unknown" : "Checking"}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

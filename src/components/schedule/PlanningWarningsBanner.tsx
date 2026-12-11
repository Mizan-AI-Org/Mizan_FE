import { AlertTriangle } from "lucide-react";

import { useLanguage } from "@/hooks/use-language";
import type { PlanningWarning } from "@/types/schedule";

/** The week's broken planning rules, shown above the planner. A heads-up only: saving is never blocked. */
export function PlanningWarningsBanner({ warnings }: { warnings?: PlanningWarning[] }) {
  const { t } = useLanguage();
  if (!warnings?.length) return null;
  return (
    <div
      role="status"
      data-testid="planning-warnings"
      className="rounded-lg border border-amber-300/70 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100"
    >
      <p className="flex items-center gap-2 font-medium">
        <AlertTriangle className="h-4 w-4" aria-hidden />
        {t("planning_rules.banner_title")}
      </p>
      <ul className="mt-1.5 list-disc space-y-0.5 ps-6">
        {warnings.map((w) => (
          <li key={`${w.ruleId}-${w.day}-${w.message}`}>{w.message}</li>
        ))}
      </ul>
    </div>
  );
}

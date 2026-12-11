import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { SettingsSection } from "@/components/settings/SettingsSection";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useLanguage } from "@/hooks/use-language";
import { api } from "@/lib/api";

export const PLANNING_RULES_KEY = ["planning-rules"] as const;

/** Planning rules (min staff per shift, max days per week). They only warn: the planning is never blocked. */
export function PlanningRulesCard() {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const [text, setText] = useState("");
  const rules = useQuery({ queryKey: PLANNING_RULES_KEY, queryFn: () => api.listPlanningRules(), retry: false });

  const refresh = () => queryClient.invalidateQueries({ queryKey: PLANNING_RULES_KEY });
  const onError = (err: unknown) =>
    toast.error(err instanceof Error && err.message ? err.message : t("planning_rules.error"));

  const add = useMutation({
    mutationFn: () => api.savePlanningRule({ text: text.trim() }),
    onSuccess: () => {
      setText("");
      void refresh();
      toast.success(t("planning_rules.saved"));
    },
    onError,
  });
  const toggle = useMutation({
    mutationFn: (r: { id: string; active: boolean }) => api.savePlanningRule({ active: r.active }, r.id),
    onSuccess: () => void refresh(),
    onError,
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.deletePlanningRule(id),
    onSuccess: () => void refresh(),
    onError,
  });

  return (
    <SettingsSection
      id="planning-rules"
      icon={<CalendarCheck className="h-5 w-5" />}
      iconClassName="bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
      title={t("planning_rules.title")}
      description={t("planning_rules.subtitle")}
      collapsible
      defaultOpen={false}
      contentClassName="pt-0"
    >
      <div className="space-y-4" data-testid="planning-rules-card">
        <form
          className="space-y-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim()) add.mutate();
          }}
        >
          <Label htmlFor="planning-rule-text">{t("planning_rules.add_label")}</Label>
          <div className="flex gap-2">
            <Input
              id="planning-rule-text"
              value={text}
              placeholder={t("planning_rules.placeholder")}
              onChange={(e) => setText(e.target.value)}
            />
            <Button type="submit" disabled={!text.trim() || add.isPending}>
              {t("planning_rules.add")}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">{t("planning_rules.hint")}</p>
        </form>

        {rules.data?.length ? (
          <ul className="divide-y rounded-md border">
            {rules.data.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 p-3 text-sm">
                <span className={r.active ? "" : "text-muted-foreground line-through"}>{r.summary}</span>
                <span className="flex items-center gap-3">
                  <Switch
                    aria-label={t("planning_rules.active")}
                    checked={r.active}
                    onCheckedChange={(v) => toggle.mutate({ id: r.id, active: v })}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={t("planning_rules.delete")}
                    onClick={() => remove.mutate(r.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">{t("planning_rules.empty")}</p>
        )}
      </div>
    </SettingsSection>
  );
}

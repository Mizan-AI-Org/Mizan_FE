import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BellRing } from "lucide-react";
import { toast } from "sonner";

import { SettingsSection } from "@/components/settings/SettingsSection";
import { RESPONSIBILITY_TREE_QUERY_KEY } from "@/components/responsibilities/ResponsibilitySettings";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useBusinessLocations } from "@/hooks/use-business-locations";
import { useLanguage } from "@/hooks/use-language";
import { api, type EscalationFilter, type ResponsibilityAreaNode } from "@/lib/api";

const ESCALATION_FILTER_KEY = ["escalation-filter"] as const;

function flattenAreas(nodes: ResponsibilityAreaNode[], out: { slug: string; title: string }[] = []) {
  for (const n of nodes || []) {
    if (n.slug) out.push({ slug: n.slug, title: n.title || n.slug });
    if (n.children?.length) flattenAreas(n.children, out);
  }
  return out;
}

function toggle(list: string[], id: string): string[] {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}

/** Manager-of-managers settings: which overdue work escalates to me automatically. */
export function EscalationFilterCard() {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ESCALATION_FILTER_KEY, queryFn: () => api.getEscalationFilter(), retry: false });
  const tree = useQuery({ queryKey: RESPONSIBILITY_TREE_QUERY_KEY, queryFn: () => api.getResponsibilityTree() });
  const { data: locations = [] } = useBusinessLocations();
  const multiBranch = locations.length >= 2;
  const areas = useMemo(() => flattenAreas(tree.data?.areas ?? []), [tree.data]);

  const [form, setForm] = useState<EscalationFilter>({
    minUnresolvedHours: 24,
    urgentOnly: false,
    categories: [],
    branchIds: [],
    active: false,
  });
  useEffect(() => {
    if (query.data) setForm(query.data);
  }, [query.data]);

  const save = useMutation({
    mutationFn: () =>
      api.saveEscalationFilter({
        ...form,
        minUnresolvedHours: Math.max(0, Number(form.minUnresolvedHours) || 0),
        branchIds: multiBranch ? form.branchIds : [],
      }),
    onSuccess: (saved) => {
      queryClient.setQueryData(ESCALATION_FILTER_KEY, saved);
      void queryClient.invalidateQueries({ queryKey: ["operations-overview"] });
      toast.success(t("escalation_filter.saved"));
    },
    onError: (err: unknown) => toast.error(err instanceof Error && err.message ? err.message : t("escalation_filter.error")),
  });

  return (
    <SettingsSection
      id="escalation-filter"
      icon={<BellRing className="h-5 w-5" />}
      iconClassName="bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-300"
      title={t("escalation_filter.title")}
      description={t("escalation_filter.subtitle")}
      collapsible
      defaultOpen={false}
      contentClassName="pt-0"
    >
      <div className="space-y-5" data-testid="escalation-filter-card">
        <div className="flex items-center justify-between gap-3">
          <Label htmlFor="esc-active">{t("escalation_filter.active")}</Label>
          <Switch id="esc-active" checked={form.active} onCheckedChange={(v) => setForm((f) => ({ ...f, active: v }))} />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="esc-hours">{t("escalation_filter.min_hours")}</Label>
          <Input
            id="esc-hours"
            type="number"
            min={0}
            className="max-w-[10rem]"
            value={form.minUnresolvedHours}
            onChange={(e) => setForm((f) => ({ ...f, minUnresolvedHours: Number(e.target.value) }))}
          />
        </div>

        <div className="flex items-center justify-between gap-3">
          <Label htmlFor="esc-urgent">{t("escalation_filter.urgent_only")}</Label>
          <Switch id="esc-urgent" checked={form.urgentOnly} onCheckedChange={(v) => setForm((f) => ({ ...f, urgentOnly: v }))} />
        </div>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">{t("escalation_filter.categories")}</legend>
          <p className="text-xs text-muted-foreground">{t("escalation_filter.categories_hint")}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {areas.map((a) => (
              <label key={a.slug} className="flex cursor-pointer items-center gap-2 text-sm">
                <Checkbox
                  checked={form.categories.includes(a.slug)}
                  onCheckedChange={() => setForm((f) => ({ ...f, categories: toggle(f.categories, a.slug) }))}
                />
                <span>{a.title}</span>
              </label>
            ))}
          </div>
        </fieldset>

        {multiBranch ? (
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">{t("escalation_filter.sites")}</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {locations.map((loc) => (
                <label key={loc.id} className="flex cursor-pointer items-center gap-2 text-sm">
                  <Checkbox
                    checked={form.branchIds.includes(loc.id)}
                    onCheckedChange={() => setForm((f) => ({ ...f, branchIds: toggle(f.branchIds, loc.id) }))}
                  />
                  <span>{loc.name}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ) : null}

        <p className="text-xs text-muted-foreground">{t("escalation_filter.helper")}</p>
        <Button onClick={() => save.mutate()} disabled={save.isPending || query.isLoading}>
          {t("escalation_filter.save")}
        </Button>
      </div>
    </SettingsSection>
  );
}

export default EscalationFilterCard;

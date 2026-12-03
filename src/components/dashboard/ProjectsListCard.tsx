import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { api } from "@/lib/api";
import { displayPersonName } from "@/lib/displayText";
import { percentDone, WidgetPercentChip } from "@/pages/dashboard/widget-progress";
import { ProjectDetailSheet } from "@/components/dashboard/ProjectDetailSheet";
import type { DashboardCustomWidgetDef } from "@/pages/dashboard/DashboardWidgets";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MIZAN_ELEVATED_CARD } from "@/lib/mizan-ui";
import { cn } from "@/lib/utils";

const PROJECTS_STRIP_VISIBLE_MAX = 5;

type TFn = (key: string, options?: Record<string, string | number> | string) => string;

function ProjectRow({
  def,
  t,
  onOpen,
}: {
  def: DashboardCustomWidgetDef;
  t: TFn;
  onOpen: () => void;
}) {
  const tasks = useQuery({
    queryKey: ["dashboard", "custom-widget-tasks", def.id, 5],
    queryFn: () => api.getCustomWidgetTasks(def.id, 5),
    staleTime: 20_000,
  });
  const counts = tasks.data?.counts ?? { pending: 0, in_progress: 0, completed: 0 };
  const done = counts.completed ?? 0;
  const total = done + (counts.pending ?? 0) + (counts.in_progress ?? 0);
  const pct = percentDone(counts);
  const owner = tasks.data?.items?.find((row) => row.assignee)?.assignee;

  const rowClass =
    "flex w-full items-center gap-2.5 rounded-lg px-1.5 py-1 text-left transition-colors hover:bg-muted/50 dark:hover:bg-muted/30";

  return (
    <li>
      <button type="button" className={rowClass} onClick={onOpen}>
        {owner ? (
          <span
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-fuchsia-500 text-[9px] font-bold text-white"
            title={displayPersonName(owner.name)}
          >
            {owner.initials}
          </span>
        ) : (
          <span className="inline-flex shrink-0 items-center rounded-full border border-dashed border-slate-300 px-1 py-0.5 text-[9px] text-slate-500 dark:border-slate-600">
            {t("dashboard.project.unassigned")}
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[12px] font-medium leading-tight text-slate-900 dark:text-white">
            {def.title}
          </span>
          <span className="mt-0.5 block h-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <span className="block h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} />
          </span>
        </span>
        <span className="shrink-0 text-[10px] tabular-nums text-slate-500">
          {done}/{total}
        </span>
        <WidgetPercentChip pct={pct} />
      </button>
    </li>
  );
}

function ProjectOverflowPicker({
  projects,
  t,
  onSelect,
}: {
  projects: DashboardCustomWidgetDef[];
  t: TFn;
  onSelect: (id: string) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 gap-1.5 shrink-0 border-dashed text-xs font-medium"
        >
          {t("dashboard.project.more_in_menu", { count: projects.length })}
          <ChevronDown className="h-3.5 w-3.5 opacity-70" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-[min(320px,50vh)] w-72 overflow-y-auto">
        {projects.map((widget) => (
          <DropdownMenuItem
            key={widget.id}
            className="cursor-pointer font-medium"
            onSelect={() => onSelect(widget.id)}
          >
            <span className="truncate">{widget.title}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function ProjectsListCard({
  widgets,
  t,
  canEdit = false,
  canManageAccess = false,
}: {
  widgets: DashboardCustomWidgetDef[];
  t: TFn;
  canEdit?: boolean;
  canManageAccess?: boolean;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const open = widgets.find((widget) => widget.id === openId) ?? null;
  const visible = widgets.filter((widget) => !widget.closed_at);
  if (!visible.length) return null;

  const strip = visible.slice(0, PROJECTS_STRIP_VISIBLE_MAX);
  const overflow = visible.slice(PROJECTS_STRIP_VISIBLE_MAX);

  return (
    <section
      className={cn(
        MIZAN_ELEVATED_CARD,
        "px-3 py-2.5 transition-[transform,box-shadow,border-color] duration-300 ease-out",
        "hover:-translate-y-px hover:border-slate-300/70 hover:shadow-[0_16px_40px_-10px_rgba(15,23,42,0.16),0_8px_16px_-6px_rgba(15,23,42,0.1)]",
        "dark:hover:border-slate-700",
      )}
    >
      <div className="flex items-center justify-between gap-2 px-1 pb-1">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
          {t("dashboard.project.list_title", { defaultValue: "Projects" })}
        </h2>
        {overflow.length > 0 ? (
          <ProjectOverflowPicker
            projects={overflow}
            t={t}
            onSelect={(id) => setOpenId(id)}
          />
        ) : null}
      </div>
      <ul className="space-y-0.5">
        {strip.map((widget) => (
          <ProjectRow key={widget.id} def={widget} t={t} onOpen={() => setOpenId(widget.id)} />
        ))}
      </ul>
      {open ? (
        <ProjectDetailSheet
          def={{ ...open, subtitle: open.subtitle || "" }}
          open
          onOpenChange={(next) => { if (!next) setOpenId(null); }}
          t={t}
          canEdit={canEdit}
          canManageAccess={canManageAccess}
        />
      ) : null}
    </section>
  );
}

import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock, Paperclip, Pencil, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import type { CustomWidgetTasksResponse, DashboardTaskDemandItem } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DashboardTaskDetailSheet } from "@/components/dashboard/DashboardTaskDetailSheet";
import { ProjectAccessDialog, PROJECT_ACCESS_BUTTON_CLASS } from "@/components/dashboard/ProjectAccessDialog";
import { percentDone, WidgetPercentChip } from "@/pages/dashboard/widget-progress";
import { cn } from "@/lib/utils";
import { displayPersonName } from "@/lib/displayText";

type ProjectDef = {
  id: string;
  title: string;
  subtitle: string;
  deadline?: string | null;
  closed_at?: string | null;
  access?: { restricted?: boolean; member_ids?: string[] };
};

type TFn = (key: string, options?: Record<string, string | number> | string) => string;

type Tab = "tasks" | "documents";

function statusLabel(status: string, t: TFn): string {
  const key = `dashboard.tasks_demands.status_${String(status || "").toLowerCase()}`;
  const label = t(key);
  return label === key ? String(status || "").replace(/_/g, " ") : label;
}

export function ProjectDetailSheet({
  def,
  open,
  onOpenChange,
  t,
  canManageAccess = false,
  canEdit = false,
}: {
  def: ProjectDef;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  t: TFn;
  canManageAccess?: boolean;
  canEdit?: boolean;
}) {
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>("tasks");
  const [taskId, setTaskId] = useState<string | null>(null);
  const [accessOpen, setAccessOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(def.title);
  const [subtitle, setSubtitle] = useState(def.subtitle || "");
  const [statusFilter, setStatusFilter] = useState("all");
  const [ownerFilter, setOwnerFilter] = useState("all");
  const [picked, setPicked] = useState<string[]>([]);
  const [assigneeId, setAssigneeId] = useState("");
  const [bulkDeadline, setBulkDeadline] = useState(def.deadline || "");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setTab("tasks");
      setTaskId(null);
      setAccessOpen(false);
      setEditing(false);
      setPicked([]);
      setStatusFilter("all");
      setOwnerFilter("all");
      return;
    }
    setTitle(def.title);
    setSubtitle(def.subtitle || "");
  }, [open, def.title, def.subtitle]);

  const tasksQuery = useQuery<CustomWidgetTasksResponse>({
    queryKey: ["dashboard", "custom-widget-tasks", def.id, 25],
    queryFn: () => api.getCustomWidgetTasks(def.id, 25),
    enabled: open,
    staleTime: 15_000,
  });

  const docsQuery = useQuery({
    queryKey: ["dashboard", "project-documents", def.id],
    queryFn: () => api.listProjectDocuments(def.id),
    enabled: open,
  });

  const saveMeta = useMutation({
    mutationFn: () =>
      api.updateDashboardCustomWidget(def.id, {
        title: title.trim() || def.title,
        subtitle: subtitle.trim(),
      }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["dashboard-custom-widgets"] });
      setEditing(false);
      toast.success(t("dashboard.project.saved", { defaultValue: "Project updated" }));
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : t("dashboard.project.save_failed", { defaultValue: "Could not save" }));
    },
  });

  const upload = useMutation({
    mutationFn: (file: File) => api.uploadProjectDocument(def.id, file, file.name),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["dashboard", "project-documents", def.id] });
      toast.success(t("dashboard.project.uploaded", { defaultValue: "Document attached" }));
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : t("dashboard.project.upload_failed", { defaultValue: "Could not attach the file" }));
    },
  });

  const remove = useMutation({
    mutationFn: (documentId: string) => api.deleteProjectDocument(def.id, documentId),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["dashboard", "project-documents", def.id] });
      toast.success(t("dashboard.project.deleted", { defaultValue: "Document removed" }));
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : t("dashboard.project.delete_failed", { defaultValue: "Could not remove the file" }));
    },
  });

  const counts = tasksQuery.data?.counts ?? { pending: 0, in_progress: 0, completed: 0 };
  const donePct = percentDone(counts);
  const tasks: DashboardTaskDemandItem[] = useMemo(() => {
    const data = tasksQuery.data;
    if (!data) return [];
    return [...(data.pending ?? []), ...(data.in_progress ?? []), ...(data.completed ?? [])];
  }, [tasksQuery.data]);
  const documents = docsQuery.data?.documents ?? [];
  const taskTotal = (counts.pending ?? 0) + (counts.in_progress ?? 0) + (counts.completed ?? 0);
  const owners = useMemo(() => {
    const seen = new Map<string, string>();
    for (const row of tasks) {
      if (row.assignee?.id) seen.set(row.assignee.id, displayPersonName(row.assignee.name));
    }
    return [...seen.entries()];
  }, [tasks]);
  const visibleTasks = tasks.filter((row) => {
    if (statusFilter !== "all" && row.status !== statusFilter) return false;
    if (ownerFilter === "none") return !row.assignee;
    if (ownerFilter !== "all") return row.assignee?.id === ownerFilter;
    return true;
  });
  const staffQuery = useQuery({
    queryKey: ["project-staff-picker"],
    queryFn: async () => {
      try {
        return await api.getStaffList(localStorage.getItem("access_token") || "");
      } catch {
        return [];
      }
    },
    enabled: open && canEdit,
    staleTime: 60_000,
  });

  const applyBulk = async (kind: "assign" | "deadline" | "close") => {
    const ids = picked.length ? picked : visibleTasks.map((row) => row.id);
    await Promise.all(ids.map(async (id) => {
      if (kind === "assign" && assigneeId) await api.updateDashboardTaskAssignee(id, assigneeId);
      if (kind === "deadline" && bulkDeadline) await api.updateDashboardTaskDetails(id, { dueAt: bulkDeadline });
      if (kind === "close") await api.updateDashboardTaskStatus(id, "COMPLETED");
    }));
    if (kind === "close" && !picked.length) await api.closeDashboardCustomWidget(def.id);
    setPicked([]);
    await qc.invalidateQueries({ queryKey: ["dashboard", "custom-widget-tasks", def.id] });
    await qc.invalidateQueries({ queryKey: ["dashboard-custom-widgets"] });
    toast.success(t("dashboard.project.saved", { defaultValue: "Project updated" }));
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="flex max-h-[min(92vh,920px)] w-[calc(100vw-1.5rem)] max-w-5xl flex-col gap-0 overflow-hidden p-0 sm:rounded-2xl">
          {canManageAccess ? (
            <ProjectAccessDialog
              open={accessOpen}
              onOpenChange={setAccessOpen}
              widgetId={def.id}
              title={def.title}
              access={def.access}
              t={t}
            />
          ) : null}
          <DialogHeader className="shrink-0 space-y-3 border-b border-slate-100 px-6 pb-4 pt-6 pr-12 text-left dark:border-slate-800">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                {editing ? (
                  <div className="space-y-2">
                    <Input value={title} onChange={(e) => setTitle(e.target.value)} className="h-9 text-sm font-semibold" />
                    <Input
                      value={subtitle}
                      onChange={(e) => setSubtitle(e.target.value)}
                      placeholder={t("dashboard.project.subtitle_placeholder", { defaultValue: "Subtitle" })}
                      className="h-8 text-xs"
                    />
                    <div className="flex gap-2">
                      <Button type="button" size="sm" className="h-7" onClick={() => saveMeta.mutate()} disabled={saveMeta.isPending}>
                        {t("dashboard.project.save", { defaultValue: "Save" })}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="h-7"
                        onClick={() => {
                          setTitle(def.title);
                          setSubtitle(def.subtitle || "");
                          setEditing(false);
                        }}
                      >
                        {t("common.cancel", { defaultValue: "Cancel" })}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex min-w-0 items-start gap-2">
                    <DialogTitle className="min-w-0 text-lg font-semibold leading-snug tracking-tight">
                      {def.title}
                    </DialogTitle>
                    {canEdit ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 w-7 shrink-0 p-0 text-slate-400 hover:text-slate-700"
                        onClick={() => setEditing(true)}
                        aria-label={t("dashboard.project.edit", { defaultValue: "Edit" })}
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden />
                      </Button>
                    ) : null}
                  </div>
                )}
              </div>
              <WidgetPercentChip pct={donePct} />
            </div>
            {!editing && (def.subtitle || canManageAccess) ? (
              <div className="flex w-full min-w-0 items-center justify-between gap-3">
                {def.subtitle ? (
                  <p className="min-w-0 flex-1 text-sm text-muted-foreground leading-snug">{def.subtitle}</p>
                ) : (
                  <span className="min-w-0 flex-1" />
                )}
                {canManageAccess ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className={PROJECT_ACCESS_BUTTON_CLASS}
                    onClick={() => setAccessOpen(true)}
                  >
                    <Lock aria-hidden />
                    {t("dashboard.project_access.button")}
                  </Button>
                ) : null}
              </div>
            ) : null}
            <DialogDescription className="sr-only">{def.title}</DialogDescription>
          </DialogHeader>

          <div className="flex gap-1 border-b border-slate-200 px-6 dark:border-slate-800">
            {(["tasks", "documents"] as const).map((id) => (
              <button
                key={id}
                type="button"
                className={cn(
                  "px-3 py-2.5 text-sm font-semibold border-b-2 -mb-px",
                  tab === id
                    ? "border-emerald-500 text-emerald-700 dark:text-emerald-300"
                    : "border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200",
                )}
                onClick={() => setTab(id)}
              >
                {id === "tasks"
                  ? t("dashboard.project.tasks", { defaultValue: "Tasks" })
                  : t("dashboard.project.documents", { defaultValue: "Documents" })}
                {id === "tasks" && taskTotal ? ` · ${taskTotal}` : ""}
                {id === "documents" && documents.length ? ` · ${documents.length}` : ""}
              </button>
            ))}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
            {tab === "tasks" ? (
              tasksQuery.isLoading ? (
                <p className="py-8 text-sm text-muted-foreground">{t("dashboard.tasks_demands.loading")}</p>
              ) : tasks.length === 0 ? (
                <p className="py-8 text-sm text-muted-foreground">
                  {t("dashboard.project.empty_tasks", { defaultValue: "No tasks on this project yet." })}
                </p>
              ) : (
                <>
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <select
                    className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    aria-label={t("dashboard.project.filter_status", { defaultValue: "Status" })}
                  >
                    <option value="all">{t("dashboard.project.filter_status", { defaultValue: "Status" })}</option>
                    <option value="PENDING">{t("dashboard.tasks_demands.status_pending", { defaultValue: "Pending" })}</option>
                    <option value="IN_PROGRESS">{t("dashboard.tasks_demands.status_in_progress", { defaultValue: "In progress" })}</option>
                    <option value="COMPLETED">{t("dashboard.tasks_demands.status_completed", { defaultValue: "Done" })}</option>
                  </select>
                  <select
                    className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                    value={ownerFilter}
                    onChange={(e) => setOwnerFilter(e.target.value)}
                    aria-label={t("dashboard.project.filter_owner", { defaultValue: "Owner" })}
                  >
                    <option value="all">{t("dashboard.project.filter_owner", { defaultValue: "Owner" })}</option>
                    <option value="none">{t("dashboard.project.unassigned")}</option>
                    {owners.map(([id, name]) => (
                      <option key={id} value={id}>{name}</option>
                    ))}
                  </select>
                  {canEdit ? (
                    <>
                      <select
                        className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                        value={assigneeId}
                        onChange={(e) => setAssigneeId(e.target.value)}
                        aria-label={t("dashboard.project.assign", { defaultValue: "Assign" })}
                      >
                        <option value="">{t("dashboard.project.assign", { defaultValue: "Assign" })}</option>
                        {(staffQuery.data ?? []).map((person) => (
                          <option key={person.id} value={person.id}>
                            {displayPersonName(`${person.first_name} ${person.last_name}`)}
                          </option>
                        ))}
                      </select>
                      <Button type="button" size="sm" variant="outline" className="h-8" disabled={!assigneeId} onClick={() => void applyBulk("assign")}>
                        {t("dashboard.project.assign", { defaultValue: "Assign" })}
                      </Button>
                      <Input type="date" value={bulkDeadline} onChange={(e) => setBulkDeadline(e.target.value)} className="h-8 w-36 text-xs" aria-label={t("dashboard.project.deadline", { defaultValue: "Deadline" })} />
                      <Button type="button" size="sm" variant="outline" className="h-8" disabled={!bulkDeadline} onClick={() => void applyBulk("deadline")}>
                        {t("dashboard.project.deadline", { defaultValue: "Deadline" })}
                      </Button>
                      <Button type="button" size="sm" variant="outline" className="h-8" onClick={() => void applyBulk("close")}>
                        {t("dashboard.project.close", { defaultValue: "Close" })}
                      </Button>
                    </>
                  ) : null}
                </div>
                <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {visibleTasks.map((row) => (
                    <li key={row.id}>
                      <button
                        type="button"
                        className="flex w-full items-center gap-3 rounded-lg px-1 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50"
                        onClick={() => setTaskId(row.id)}
                      >
                        {canEdit ? (
                          <input
                            type="checkbox"
                            className="h-3.5 w-3.5"
                            checked={picked.includes(row.id)}
                            aria-label={row.title}
                            onClick={(event) => event.stopPropagation()}
                            onChange={() => setPicked((current) => current.includes(row.id) ? current.filter((id) => id !== row.id) : [...current, row.id])}
                          />
                        ) : null}
                        {row.assignee ? (
                          <span
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-fuchsia-500 text-[10px] font-bold text-white"
                            title={displayPersonName(row.assignee.name)}
                          >
                            {row.assignee.initials}
                          </span>
                        ) : (
                          <span className="inline-flex shrink-0 items-center rounded-full border border-dashed border-slate-300 px-2 py-0.5 text-[10px] font-medium text-slate-500 dark:border-slate-600 dark:text-slate-400">
                            {t("dashboard.project.unassigned")}
                          </span>
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="line-clamp-2 block text-sm font-semibold text-slate-900 dark:text-white" title={row.title}>
                            {row.title}
                          </span>
                          {row.assignee?.name ? (
                            <span className="mt-0.5 block truncate text-[11px] text-slate-500 dark:text-slate-400">
                              {displayPersonName(row.assignee.name)}
                            </span>
                          ) : null}
                        </span>
                        <span className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          {statusLabel(row.status, t)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
                </>
              )
            ) : (
              <div className="space-y-4">
                <input
                  ref={fileRef}
                  type="file"
                  className="hidden"
                  accept=".pdf,.jpg,.jpeg,.png,.webp,.gif,.docx,.xlsx,.csv,.txt,image/*,application/pdf"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) upload.mutate(file);
                  }}
                />
                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 gap-1.5"
                    disabled={upload.isPending}
                    onClick={() => fileRef.current?.click()}
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden />
                    {t("dashboard.project.attach", { defaultValue: "Attach a file" })}
                  </Button>
                  <p className="text-[11px] text-muted-foreground leading-snug">
                    {t("dashboard.project.whatsapp_hint", {
                      defaultValue: "Team members with access can also send a file on WhatsApp and name this project.",
                    })}
                  </p>
                </div>
                {docsQuery.isLoading ? (
                  <p className="py-6 text-sm text-muted-foreground">{t("dashboard.tasks_demands.loading")}</p>
                ) : documents.length === 0 ? (
                  <p className="py-6 text-sm text-muted-foreground">
                    {t("dashboard.project.empty_docs", { defaultValue: "No documents yet." })}
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100 rounded-xl border border-slate-100 dark:divide-slate-800/80 dark:border-slate-800">
                    {documents.map((doc) => (
                      <li key={doc.id} className="flex items-center gap-2 px-3 py-2.5">
                        <Paperclip className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden />
                        {doc.url ? (
                          <a
                            href={doc.url}
                            target="_blank"
                            rel="noreferrer"
                            className="min-w-0 flex-1 truncate text-sm font-medium text-emerald-700 hover:underline dark:text-emerald-300"
                          >
                            {doc.title}
                          </a>
                        ) : (
                          <span className="min-w-0 flex-1 truncate text-sm font-medium">{doc.title}</span>
                        )}
                        <button
                          type="button"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                          aria-label={t("dashboard.project.delete", { defaultValue: "Remove" })}
                          onClick={() => remove.mutate(doc.id)}
                          disabled={remove.isPending}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
      <DashboardTaskDetailSheet
        taskId={taskId}
        open={!!taskId}
        onOpenChange={(next) => {
          if (!next) setTaskId(null);
        }}
        widgetTitle={def.title}
        queryKeysToInvalidate={[["dashboard", "custom-widget-tasks", def.id]]}
      />
    </>
  );
}

import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, CalendarClock, CheckCircle2, ChevronLeft, UserRoundPlus, XCircle } from "lucide-react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useLanguage } from "@/hooks/use-language";
import { api, type OverdueScope, type OverdueTask, type OverdueTasksResponse } from "@/lib/api";
import { formatDateTime } from "@/lib/localeTag";
import { cn } from "@/lib/utils";

type TFn = (key: string, opts?: Record<string, unknown>) => string;

export const OVERDUE_QUERY_KEY = "overdue-tasks";

/** "2 h 10 late" / "45 min late" / "1 d 3 h late". */
export function formatLateBy(minutes: number, t: TFn): string {
  const total = Math.max(0, Math.round(minutes || 0));
  if (total < 60) return t("overdue.late_min", { count: total });
  const days = Math.floor(total / 1440);
  const hours = Math.floor((total % 1440) / 60);
  const mins = total % 60;
  if (days > 0) {
    return hours > 0 ? t("overdue.late_dh", { d: days, h: hours }) : t("overdue.late_d", { d: days });
  }
  return mins > 0 ? t("overdue.late_hm", { h: hours, m: mins }) : t("overdue.late_h", { h: hours });
}

type Dialogs =
  | { kind: "reassign"; task: OverdueTask }
  | { kind: "extend"; task: OverdueTask }
  | { kind: "close"; task: OverdueTask }
  | null;

function AnswerCell({ answer, t }: { answer: OverdueTask["staffAnswer"]; t: TFn }) {
  if (answer === "no") return <span className="text-sm font-medium text-red-700 dark:text-red-300">{t("overdue.answer_no")}</span>;
  if (answer === "no_reply") return <span className="text-sm text-muted-foreground">{t("overdue.answer_no_reply")}</span>;
  return <span className="text-sm text-muted-foreground">-</span>;
}

function RowActions({ task, onOpen, t }: { task: OverdueTask; onOpen: (d: Dialogs) => void; t: TFn }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Button size="sm" variant="outline" className="h-8 gap-1 px-2 text-xs" onClick={() => onOpen({ kind: "reassign", task })}>
        <UserRoundPlus className="h-3.5 w-3.5" aria-hidden />
        {t("overdue.action_reassign")}
      </Button>
      <Button size="sm" variant="outline" className="h-8 gap-1 px-2 text-xs" onClick={() => onOpen({ kind: "extend", task })}>
        <CalendarClock className="h-3.5 w-3.5" aria-hidden />
        {t("overdue.action_extend")}
      </Button>
      <Button
        size="sm"
        variant="ghost"
        className="h-8 gap-1 px-2 text-xs text-muted-foreground hover:text-destructive"
        onClick={() => onOpen({ kind: "close", task })}
      >
        <XCircle className="h-3.5 w-3.5" aria-hidden />
        {t("overdue.action_close")}
      </Button>
    </div>
  );
}

function PriorityBadge({ task, t }: { task: OverdueTask; t: TFn }) {
  if (task.priority !== "URGENT") return null;
  return (
    <Badge variant="destructive" className="ms-2 align-middle text-[10px]">
      {t("overdue.urgent")}
    </Badge>
  );
}

function ReassignDialog({ task, onClose, onSubmit, pending, t }: {
  task: OverdueTask;
  onClose: () => void;
  onSubmit: (staffId: string) => void;
  pending: boolean;
  t: TFn;
}) {
  const [staffId, setStaffId] = useState("");
  const staff = useQuery({
    queryKey: ["staff-list", "overdue-reassign"],
    queryFn: () => api.getStaffList(localStorage.getItem("access_token") || ""),
    staleTime: 60_000,
  });
  const options = useMemo(
    () =>
      (staff.data ?? [])
        .map((s) => ({ id: String(s.id), name: `${s.first_name || ""} ${s.last_name || ""}`.trim() || s.email }))
        .filter((s) => s.id !== task.assignee?.id)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [staff.data, task.assignee?.id],
  );
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("overdue.reassign_title")}</DialogTitle>
          <DialogDescription>{task.title}</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="overdue-reassign-staff">{t("overdue.reassign_pick")}</Label>
          <Select value={staffId} onValueChange={setStaffId} disabled={staff.isLoading}>
            <SelectTrigger id="overdue-reassign-staff">
              <SelectValue placeholder={staff.isLoading ? t("overdue.loading") : t("overdue.reassign_placeholder")} />
            </SelectTrigger>
            <SelectContent>
              {options.map((o) => (
                <SelectItem key={o.id} value={o.id}>
                  {o.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {staff.isError ? <p className="text-xs text-destructive">{t("overdue.staff_error")}</p> : null}
        </div>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={onClose}>
            {t("overdue.cancel")}
          </Button>
          <Button disabled={!staffId || pending} onClick={() => onSubmit(staffId)}>
            {t("overdue.reassign_confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ExtendDialog({ task, onClose, onSubmit, pending, t }: {
  task: OverdueTask;
  onClose: () => void;
  onSubmit: (dueAt: string, dueTime?: string) => void;
  pending: boolean;
  t: TFn;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const [dueAt, setDueAt] = useState("");
  const [dueTime, setDueTime] = useState("");
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("overdue.extend_title")}</DialogTitle>
          <DialogDescription>{task.title}</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="overdue-extend-date">{t("overdue.extend_date")}</Label>
            <Input id="overdue-extend-date" type="date" min={today} value={dueAt} onChange={(e) => setDueAt(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="overdue-extend-time">{t("overdue.extend_time")}</Label>
            <Input id="overdue-extend-time" type="time" value={dueTime} onChange={(e) => setDueTime(e.target.value)} />
          </div>
        </div>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={onClose}>
            {t("overdue.cancel")}
          </Button>
          <Button disabled={!dueAt || pending} onClick={() => onSubmit(dueAt, dueTime || undefined)}>
            {t("overdue.extend_confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function OverdueTasksPage() {
  const { t: translate, language } = useLanguage();
  const t = translate as unknown as TFn;
  const queryClient = useQueryClient();
  const [scope, setScope] = useState<OverdueScope>("mine");
  const [lateDesc, setLateDesc] = useState(true);
  const [dialog, setDialog] = useState<Dialogs>(null);

  const key = [OVERDUE_QUERY_KEY, scope] as const;
  const query = useQuery({
    queryKey: key,
    queryFn: () => api.getOverdueTasks(scope),
    staleTime: 15_000,
  });

  const rows = useMemo(() => {
    const list = [...(query.data?.results ?? [])];
    list.sort((a, b) => (lateDesc ? b.lateMinutes - a.lateMinutes : a.lateMinutes - b.lateMinutes));
    return list;
  }, [query.data, lateDesc]);
  const count = query.data?.count ?? rows.length;

  const mutationOptions = <V extends { id: string }>(okKey: string) => ({
    onMutate: async (vars: V) => {
      await queryClient.cancelQueries({ queryKey: [OVERDUE_QUERY_KEY] });
      const previous = queryClient.getQueryData<OverdueTasksResponse>(key);
      queryClient.setQueryData<OverdueTasksResponse>(key, (old) =>
        old ? { count: Math.max(0, old.count - 1), results: old.results.filter((r) => r.id !== vars.id) } : old,
      );
      setDialog(null);
      return { previous };
    },
    onError: (err: unknown, _vars: V, ctx?: { previous?: OverdueTasksResponse }) => {
      if (ctx?.previous) queryClient.setQueryData(key, ctx.previous);
      toast.error(err instanceof Error && err.message ? err.message : t("overdue.error_generic"));
    },
    onSuccess: () => toast.success(t(okKey)),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: [OVERDUE_QUERY_KEY] });
      void queryClient.invalidateQueries({ queryKey: ["operations-overview"] });
      void queryClient.invalidateQueries({ queryKey: ["command-centre"] });
    },
  });

  const reassign = useMutation({
    mutationFn: (v: { id: string; staffId: string }) => api.reassignOverdueTask(v.id, v.staffId),
    ...mutationOptions("overdue.toast_reassigned"),
  });
  const extend = useMutation({
    mutationFn: (v: { id: string; dueAt: string; dueTime?: string }) => api.extendOverdueTask(v.id, v.dueAt, v.dueTime),
    ...mutationOptions("overdue.toast_extended"),
  });
  const close = useMutation({
    mutationFn: (v: { id: string }) => api.closeOverdueTask(v.id),
    ...mutationOptions("overdue.toast_closed"),
  });

  const fmtDeadline = (iso: string) => {
    try {
      return formatDateTime(iso, language, { dateStyle: "medium", timeStyle: "short" });
    } catch {
      return iso;
    }
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5 px-4 py-5 sm:px-6 lg:px-8">
      <header className="space-y-3">
        <Link
          to="/dashboard/operations/live"
          className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden />
          {t("overdue.back")}
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold leading-tight tracking-tight text-foreground">
            {t("overdue.title", { count })}
          </h1>
          <div role="group" aria-label={t("overdue.scope_label")} className="inline-flex rounded-lg border border-border/70 bg-muted/30 p-0.5">
            {(["mine", "all"] as const).map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={scope === value}
                onClick={() => setScope(value)}
                className={cn(
                  "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                  scope === value ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {t(value === "mine" ? "overdue.scope_mine" : "overdue.scope_all")}
              </button>
            ))}
          </div>
        </div>
      </header>

      {query.isLoading ? (
        <div className="space-y-2" data-testid="overdue-skeleton">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-14 w-full rounded-xl" />
          ))}
        </div>
      ) : query.isError ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-center">
          <p className="text-sm text-destructive">{t("overdue.error_load")}</p>
          <Button className="mt-3" size="sm" variant="outline" onClick={() => void query.refetch()}>
            {t("overdue.retry")}
          </Button>
        </div>
      ) : rows.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border p-10 text-center">
          <CheckCircle2 className="h-8 w-8 text-emerald-600" aria-hidden />
          <p className="text-sm font-medium text-foreground">{t("overdue.empty")}</p>
        </div>
      ) : (
        <>
          <div className="hidden overflow-hidden rounded-xl border border-border/70 md:block">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2.5 text-start font-medium">{t("overdue.col_task")}</th>
                  <th className="px-3 py-2.5 text-start font-medium">{t("overdue.col_assignee")}</th>
                  <th className="px-3 py-2.5 text-start font-medium">{t("overdue.col_deadline")}</th>
                  <th className="px-3 py-2.5 text-start font-medium">
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 font-medium hover:text-foreground"
                      onClick={() => setLateDesc((v) => !v)}
                      aria-label={t("overdue.sort_late")}
                    >
                      {t("overdue.col_late")}
                      {lateDesc ? <ArrowDown className="h-3 w-3" aria-hidden /> : <ArrowUp className="h-3 w-3" aria-hidden />}
                    </button>
                  </th>
                  <th className="px-3 py-2.5 text-start font-medium">{t("overdue.col_answer")}</th>
                  <th className="px-3 py-2.5 text-start font-medium">{t("overdue.col_actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {rows.map((task) => (
                  <tr key={task.id} data-testid="overdue-row">
                    <td className="px-3 py-3 font-medium text-foreground">
                      {task.title}
                      <PriorityBadge task={task} t={t} />
                    </td>
                    <td className="px-3 py-3">{task.assignee?.name || t("overdue.unassigned")}</td>
                    <td className="px-3 py-3 whitespace-nowrap text-muted-foreground">{fmtDeadline(task.deadline)}</td>
                    <td className="px-3 py-3 whitespace-nowrap font-medium text-red-700 dark:text-red-300">
                      {formatLateBy(task.lateMinutes, t)}
                    </td>
                    <td className="px-3 py-3">
                      <AnswerCell answer={task.staffAnswer} t={t} />
                    </td>
                    <td className="px-3 py-3">
                      <RowActions task={task} onOpen={setDialog} t={t} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="space-y-3 md:hidden">
            {rows.map((task) => (
              <li key={task.id} className="space-y-2 rounded-xl border border-border/70 bg-card p-3.5" data-testid="overdue-card">
                <div className="font-medium text-foreground">
                  {task.title}
                  <PriorityBadge task={task} t={t} />
                </div>
                <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                  <dt className="text-muted-foreground">{t("overdue.col_assignee")}</dt>
                  <dd>{task.assignee?.name || t("overdue.unassigned")}</dd>
                  <dt className="text-muted-foreground">{t("overdue.col_deadline")}</dt>
                  <dd>{fmtDeadline(task.deadline)}</dd>
                  <dt className="text-muted-foreground">{t("overdue.col_late")}</dt>
                  <dd className="font-medium text-red-700 dark:text-red-300">{formatLateBy(task.lateMinutes, t)}</dd>
                  <dt className="text-muted-foreground">{t("overdue.col_answer")}</dt>
                  <dd>
                    <AnswerCell answer={task.staffAnswer} t={t} />
                  </dd>
                </dl>
                <RowActions task={task} onOpen={setDialog} t={t} />
              </li>
            ))}
          </ul>
        </>
      )}

      {dialog?.kind === "reassign" ? (
        <ReassignDialog
          task={dialog.task}
          t={t}
          pending={reassign.isPending}
          onClose={() => setDialog(null)}
          onSubmit={(staffId) => reassign.mutate({ id: dialog.task.id, staffId })}
        />
      ) : null}
      {dialog?.kind === "extend" ? (
        <ExtendDialog
          task={dialog.task}
          t={t}
          pending={extend.isPending}
          onClose={() => setDialog(null)}
          onSubmit={(dueAt, dueTime) => extend.mutate({ id: dialog.task.id, dueAt, dueTime })}
        />
      ) : null}
      <AlertDialog open={dialog?.kind === "close"} onOpenChange={(o) => !o && setDialog(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("overdue.close_title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {dialog?.kind === "close" ? t("overdue.close_desc", { title: dialog.task.title }) : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("overdue.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (dialog?.kind === "close") close.mutate({ id: dialog.task.id });
              }}
            >
              {t("overdue.close_confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

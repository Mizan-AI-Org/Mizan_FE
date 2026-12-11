import React, { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  ChevronLeft,
  ChevronRight,
  FileText,
  GripVertical,
  Image as ImageIcon,
  Loader2,
  Mic,
  MoreHorizontal,
  RefreshCw,
  Search,
  ShieldCheck,
  ShieldAlert,
  Inbox,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { publishUiContext } from "@/lib/uiContext";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/hooks/use-language";
import { useModules } from "@/hooks/use-modules";
import type { LanguageContextType } from "@/contexts/LanguageContext.types";
import { api, BACKEND_URL } from "@/lib/api";
import type { OperationsLiveItem, OperationsLiveLanePagination } from "@/lib/types";
import { openDashboardTaskSheet } from "@/lib/dashboard-task-sheet";
import {
  dashboardTaskPrimaryAction,
  dashboardTaskPriorityBadge,
  dashboardTaskPriorityLabel,
  dashboardTaskSecondaryStatuses,
  dashboardTaskStatusLabel,
  LIVE_OPS_PRIORITIES,
  resolveStoredMediaUrl,
  toLiveOpsPriority,
  type LiveOpsPriority,
} from "@/components/dashboard/dashboard-task-detail-utils";
import { toast } from "sonner";
import {
  AttachmentViewerModal,
  type AttachmentViewerState,
} from "@/components/ui/attachment-preview";
import { localizeAgeLabel } from "@/lib/localizeAgeLabel";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { HUB_TABS_TRIGGER, MIZAN_ELEVATED_CARD } from "@/lib/mizan-ui";
import ComplianceDocumentsSettings from "@/components/settings/ComplianceDocumentsSettings";
import { OperationsSubviewShell } from "@/components/operations/OperationsSubviewShell";
import StaffRequestsPage from "@/pages/StaffRequestsPage";
import ManagerReviewDashboard from "@/pages/ManagerReviewDashboard";

type LaneKey = "pending" | "in_progress" | "completed";

type OpsTranslate = (
  key: string,
  options?: Record<string, unknown> | string,
) => string;

/** Helpers type i18n options as unknown; the app translator only accepts string and number values. */
function asOpsT(t: LanguageContextType["t"]): OpsTranslate {
  return (key, options) => {
    if (typeof options === "string") return t(key, options);
    if (!options) return t(key);
    const safe: Record<string, string | number> = {};
    for (const [name, value] of Object.entries(options)) {
      if (typeof value === "string" || typeof value === "number") safe[name] = value;
    }
    return t(key, safe);
  };
}

const QUERY_KEY = ["dashboard", "operations-live"] as const;
export const OPERATIONS_LIVE_PAGE_SIZE = 15;

const DEFAULT_LANE_PAGINATION: OperationsLiveLanePagination = {
  page: 1,
  page_size: OPERATIONS_LIVE_PAGE_SIZE,
  total: 0,
  total_pages: 1,
};

const LANE_STATUS: Record<LaneKey, OperationsLiveItem["status"]> = {
  pending: "PENDING",
  in_progress: "IN_PROGRESS",
  completed: "COMPLETED",
};

const LANE_ORDER: LaneKey[] = ["pending", "in_progress", "completed"];

const ROLE_I18N: Record<string, string> = {
  "super admin": "operations_live.role.super_admin",
  admin: "operations_live.role.admin",
  owner: "operations_live.role.owner",
  manager: "operations_live.role.manager",
  supervisor: "operations_live.role.supervisor",
  chef: "operations_live.role.chef",
  waiter: "operations_live.role.waiter",
  cashier: "operations_live.role.cashier",
  kitchen: "operations_live.role.kitchen",
  cleaner: "operations_live.role.cleaner",
  delivery: "operations_live.role.delivery",
  staff: "operations_live.role.staff",
  receptionist: "operations_live.role.receptionist",
};

function localizeRole(
  role: string | null | undefined,
  t: (key: string, options?: Record<string, string | number>) => string,
): string | null {
  if (!role) return null;
  const key = ROLE_I18N[String(role).trim().toLowerCase()];
  if (key) return t(key);
  return String(role).toLowerCase();
}

function formatPerson(
  person: { name?: string; role?: string | null } | null | undefined,
  t: (key: string, options?: Record<string, string | number>) => string,
): string {
  if (!person?.name) return "-";
  // Django labels a task with no assignee "Unassigned" (English): show it in the UI language.
  if (person.name === "Unassigned") return t("generic.unassigned");
  const name =
    person.name === "Me" || person.name === "Staff"
      ? t(person.name === "Me" ? "operations_live.person.me" : "operations_live.person.staff")
      : person.name;
  const role = localizeRole(person.role, t);
  if (!role || person.name === "Me") return name;
  return `${name} (${role})`;
}

function laneForStatus(status: string | undefined): LaneKey {
  const s = String(status || "").toUpperCase();
  if (s === "IN_PROGRESS" || s === "UNABLE_TO_COMPLETE" || s === "ACCEPTED") {
    return s === "ACCEPTED" ? "pending" : "in_progress";
  }
  if (s === "COMPLETED" || s === "CANCELLED") return "completed";
  return "pending";
}

function opsCategoryI18nOrHumanize(
  raw: string,
  t: OpsTranslate,
): string {
  const label = raw.startsWith("process:") ? raw.slice(8).trim() : raw.trim();
  if (!label) return raw;
  const slug = label.toLowerCase().replace(/\s+/g, "_");
  const i18nKey = `operations_live.category.${slug}`;
  const translated = t(i18nKey);
  if (translated && translated !== i18nKey && !translated.startsWith("operations_live.")) {
    return translated;
  }
  return label.replace(/_/g, " ").replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function categoryLabel(
  item: OperationsLiveItem,
  t: (key: string, options?: Record<string, string | number>) => string,
): string {
  if (item.process_label?.trim()) return item.process_label.trim();
  return opsCategoryI18nOrHumanize(String(item.category || "OTHER"), t as OpsTranslate);
}

function displayStatusBadge(status: OperationsLiveItem["display_status"]) {
  switch (status) {
    case "critical":
      return "bg-red-100 text-red-800 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800";
    case "in_progress":
      return "bg-amber-100 text-amber-900 border-amber-200 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-800";
    case "completed":
      return "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800";
    default:
      return "bg-orange-100 text-orange-900 border-orange-200 dark:bg-orange-950/40 dark:text-orange-200 dark:border-orange-800";
  }
}

function displayStatusLabel(
  status: OperationsLiveItem["display_status"],
  t: (key: string) => string,
): string {
  if (status === "critical") return t("operations_live.status.critical");
  if (status === "in_progress") return t("operations_live.status.in_progress");
  if (status === "completed") return t("operations_live.status.completed");
  return t("operations_live.status.pending");
}

function operationCell(
  item: OperationsLiveItem,
): { title: string; detail: string | null } {
  const title = (item.title || item.operation || "").trim();
  const rawDetail = (item.description || "").trim();
  const detail =
    rawDetail &&
      rawDetail !== title &&
      !rawDetail.toLowerCase().startsWith(title.toLowerCase())
      ? rawDetail.split("\n")[0].trim()
      : null;
  return { title: title || "—", detail };
}

function OperationDemandCell({ item }: { item: OperationsLiveItem }) {
  const { title, detail } = operationCell(item);
  return (
    <div className="min-w-0">
      <p className="font-medium text-foreground line-clamp-1">{title}</p>
      {detail ? (
        <p className="text-[12px] text-muted-foreground line-clamp-1 mt-0.5">{detail}</p>
      ) : null}
    </div>
  );
}

function attachmentViewStateFromItem(item: OperationsLiveItem): AttachmentViewerState | null {
  const raw = (item.attachment_url || item.proof_media_url || "").trim();
  if (!raw) return null;
  const url = resolveStoredMediaUrl(raw, BACKEND_URL) || raw;
  const { title } = operationCell(item);
  return {
    url,
    name: title !== "—" ? title : undefined,
    label: item.attachment_label,
  };
}

function attachmentCell(
  item: OperationsLiveItem,
  t: (key: string, options?: Record<string, string | number>) => string,
  onOpenAttachment: () => void,
): React.ReactNode {
  const label = item.attachment_label;
  const url = item.attachment_url || item.proof_media_url;
  if (!label && !url) {
    return (
      <span className="text-muted-foreground">{t("operations_live.attachment.none")}</span>
    );
  }
  const text = label
    ? t(`operations_live.attachment.${label}`, { defaultValue: label })
    : t("operations_live.attachment.document", { defaultValue: "document" });
  if (!url) return <span className="text-foreground/80">{text}</span>;
  const Icon =
    label === "picture" ? ImageIcon : label === "voice" ? Mic : FileText;
  return (
    <button
      type="button"
      className="inline-flex items-center gap-1.5 text-foreground underline-offset-2 hover:underline"
      onClick={(e) => {
        e.stopPropagation();
        onOpenAttachment();
      }}
    >
      <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
      {text}
    </button>
  );
}

function OperationsLiveRow({
  item,
  lane,
  t,
  onOpen,
  onOpenAttachment,
  onStatusChange,
  onPriorityChange,
  isUpdating,
}: {
  item: OperationsLiveItem;
  lane: LaneKey;
  t: (key: string, options?: Record<string, string | number>) => string;
  onOpen: () => void;
  onOpenAttachment: () => void;
  onStatusChange: (status: OperationsLiveItem["status"]) => void;
  onPriorityChange: (priority: LiveOpsPriority) => void;
  isUpdating: boolean;
}) {
  const primary = dashboardTaskPrimaryAction(item.status, t);
  const secondary = dashboardTaskSecondaryStatuses(
    item.status,
    primary?.nextStatus,
  ).filter((s) => s !== "CANCELLED");
  const isUrgent = toLiveOpsPriority(item.priority) === "URGENT";
  const escalated = item.escalated_to;
  const isInvoice = item.kind === "invoice";
  const hasAttachment = Boolean(
    (item.attachment_url || item.proof_media_url || "").trim(),
  );
  const canCancel =
    !isInvoice &&
    item.can_cancel !== false &&
    !["COMPLETED", "CANCELLED"].includes(String(item.status || "").toUpperCase());
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `row:${item.id}`,
    data: { item, fromLane: lane },
    disabled: isInvoice,
  });

  const moveTargets = (["pending", "in_progress", "completed"] as LaneKey[]).filter(
    (k) => k !== lane,
  );

  return (
    <tr
      ref={setNodeRef}
      className={cn(
        "border-b border-border/70 last:border-0 cursor-pointer transition-colors",
        isUrgent
          ? "bg-red-50/90 hover:bg-red-100/80 dark:bg-red-950/35 dark:hover:bg-red-950/50"
          : "bg-card hover:bg-muted/50",
        isDragging && "opacity-40",
      )}
      onClick={onOpen}
    >
      <td
        className="w-8 px-1 py-3.5 text-muted-foreground"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="inline-flex h-7 w-7 items-center justify-center rounded-md hover:bg-muted cursor-grab active:cursor-grabbing"
          aria-label={t("operations_live.action.drag")}
          {...listeners}
          {...attributes}
        >
          <GripVertical className="h-3.5 w-3.5" />
        </button>
      </td>
      <td
        className="px-4 py-3.5 text-[13px] text-foreground max-w-[280px]"
        title={(() => {
          const { title, detail } = operationCell(item);
          return detail ? `${title} — ${detail}` : title;
        })()}
      >
        <OperationDemandCell item={item} />
      </td>
      <td className="px-4 py-3.5 text-[13px] text-foreground whitespace-nowrap">
        {formatPerson(item.from, t)}
      </td>
      <td className="px-4 py-3.5 text-[13px] text-foreground whitespace-nowrap">
        {item.to?.name
          ? formatPerson(
            {
              name: item.to.is_me ? "Me" : item.to.name,
              role: item.to.role,
            },
            t,
          )
          : "-"}
      </td>
      <td className="px-4 py-3.5 whitespace-nowrap">
        <span className="inline-flex rounded-full bg-muted px-2.5 py-0.5 text-[12px] text-muted-foreground">
          {categoryLabel(item, t)}
        </span>
      </td>
      <td className="px-4 py-3.5 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
        {isInvoice ? (
          <Badge
            variant="outline"
            className={cn(
              "h-7 rounded-full px-2.5 text-[11px] font-bold uppercase pointer-events-none",
              dashboardTaskPriorityBadge(item.priority),
            )}
          >
            {dashboardTaskPriorityLabel(item.priority, t)}
          </Badge>
        ) : (
          <Select
            value={toLiveOpsPriority(item.priority)}
            onValueChange={(value) => onPriorityChange(value as LiveOpsPriority)}
            disabled={isUpdating}
          >
            <SelectTrigger
              className={cn(
                "h-7 w-[7.5rem] rounded-full border px-2.5 text-[11px] font-bold uppercase",
                dashboardTaskPriorityBadge(item.priority),
              )}
              aria-label={t("operations_live.col.priority")}
            >
              <SelectValue>{dashboardTaskPriorityLabel(item.priority, t)}</SelectValue>
            </SelectTrigger>
            <SelectContent align="start">
              {LIVE_OPS_PRIORITIES.map((priority) => (
                <SelectItem key={priority} value={priority}>
                  {dashboardTaskPriorityLabel(priority, t)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </td>
      <td className="px-4 py-3.5 whitespace-nowrap">
        <Badge
          variant="outline"
          className={cn(
            "rounded-md px-2.5 py-0.5 text-[12px] font-medium border",
            displayStatusBadge(item.display_status),
          )}
        >
          {displayStatusLabel(item.display_status, t)}
        </Badge>
      </td>
      <td className="px-4 py-3.5 text-[13px] text-muted-foreground whitespace-nowrap">
        {localizeAgeLabel(item.age_label, t)}
      </td>
      <td className="px-4 py-3.5 text-[13px] whitespace-nowrap">
        {escalated?.name ? (
          <span
            className={cn(
              isUrgent || lane === "in_progress"
                ? "text-red-600 dark:text-red-400 font-medium"
                : "text-foreground/80",
            )}
          >
            {formatPerson(escalated, t)}
          </span>
        ) : (
          <span className="text-muted-foreground">-</span>
        )}
      </td>
      <td className="px-4 py-3.5 text-[13px]">{attachmentCell(item, t, onOpenAttachment)}</td>
      <td className="px-2 py-3.5 text-right" onClick={(e) => e.stopPropagation()}>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-muted-foreground hover:text-foreground"
              disabled={isUpdating}
            >
              {isUpdating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <MoreHorizontal className="h-4 w-4" />
              )}
              <span className="sr-only">{t("operations_live.actions")}</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            {isInvoice ? (
              hasAttachment ? (
                <DropdownMenuItem onClick={onOpenAttachment}>
                  {t("operations_live.action.view_attachment", {
                    defaultValue: "View attachment",
                  })}
                </DropdownMenuItem>
              ) : null
            ) : (
              <DropdownMenuItem onClick={onOpen}>
                {t("operations_live.action.view")}
              </DropdownMenuItem>
            )}
            {!isInvoice &&
              LIVE_OPS_PRIORITIES.map((priority) => (
                <DropdownMenuItem
                  key={priority}
                  onClick={() => onPriorityChange(priority)}
                  disabled={toLiveOpsPriority(item.priority) === priority}
                >
                  {t("operations_live.set_priority", {
                    priority: dashboardTaskPriorityLabel(priority, t),
                  })}
                </DropdownMenuItem>
              ))}
            {!isInvoice && moveTargets.map((target) => (
              <DropdownMenuItem
                key={target}
                onClick={() => onStatusChange(LANE_STATUS[target])}
              >
                {t(`operations_live.move_to.${target}`)}
              </DropdownMenuItem>
            ))}
            {!isInvoice && primary ? (
              <DropdownMenuItem onClick={() => onStatusChange(primary.nextStatus)}>
                {primary.label}
              </DropdownMenuItem>
            ) : null}
            {!isInvoice && secondary.map((s) => (
              <DropdownMenuItem key={s} onClick={() => onStatusChange(s)}>
                {dashboardTaskStatusLabel(s, t)}
              </DropdownMenuItem>
            ))}
            {canCancel ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-red-600 focus:text-red-600 dark:text-red-400 dark:focus:text-red-400"
                  onClick={() => onStatusChange("CANCELLED")}
                >
                  {t("operations_live.action.cancel")}
                </DropdownMenuItem>
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      </td>
    </tr>
  );
}

function LaneTab({
  lane,
  label,
  count,
  active,
  onSelect,
}: {
  lane: LaneKey;
  label: string;
  count: number;
  active: boolean;
  onSelect: () => void;
}) {
  // Inactive tabs are droppable so drag-drop can move items across lanes.
  // Active lane keeps the table droppable (same id must not be duplicated).
  const { setNodeRef, isOver } = useDroppable({
    id: `lane:${lane}`,
    disabled: active,
  });
  return (
    <button
      ref={setNodeRef}
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onSelect}
      className={cn(
        "inline-flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg px-1.5 py-2 text-xs font-medium leading-tight transition sm:flex-row sm:gap-2 sm:px-3 sm:py-2.5 sm:text-sm",
        active
          ? "bg-emerald-600 text-white shadow-sm"
          : "text-muted-foreground hover:bg-card hover:text-foreground",
        isOver && !active && "ring-2 ring-emerald-500/50 bg-emerald-50 dark:bg-emerald-950/40",
      )}
    >
      <span className="max-w-full text-center sm:truncate">{label}</span>
      <span
        className={cn(
          "rounded-full px-1.5 py-0.5 text-[10px] tabular-nums font-semibold",
          active ? "bg-white/20" : "bg-muted text-muted-foreground",
        )}
      >
        {count}
      </span>
    </button>
  );
}

function OperationsLiveTable({
  title,
  count,
  items,
  lane,
  pagination,
  onPageChange,
  t,
  onOpenRow,
  onOpenAttachment,
  onStatusChange,
  onPriorityChange,
  updatingId,
  hideTitle = false,
}: {
  title: string;
  count: number;
  items: OperationsLiveItem[];
  lane: LaneKey;
  pagination: OperationsLiveLanePagination;
  onPageChange: (page: number) => void;
  t: (key: string, options?: Record<string, string | number>) => string;
  onOpenRow: (id: string) => void;
  onOpenAttachment: (item: OperationsLiveItem) => void;
  onStatusChange: (id: string, status: OperationsLiveItem["status"]) => void;
  onPriorityChange: (id: string, priority: LiveOpsPriority) => void;
  updatingId: string | null;
  hideTitle?: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `lane:${lane}` });
  const page = pagination.page;
  const totalPages = Math.max(1, pagination.total_pages);
  const total = pagination.total;

  const rangeStart = total === 0 ? 0 : (page - 1) * pagination.page_size + 1;
  const rangeEnd = Math.min(page * pagination.page_size, total);

  return (
    <section className="space-y-2.5">
      {!hideTitle ? (
        <h2 className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
          {title} ({count})
        </h2>
      ) : null}
      <div
        ref={setNodeRef}
        className={cn(
          "overflow-hidden rounded-md border border-border bg-card shadow-sm transition-colors",
          isOver && "ring-2 ring-primary/40 border-primary/40",
        )}
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] border-collapse text-left">
            <thead>
              <tr className="bg-muted/80 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                <th className="w-8 px-1 py-2.5" />
                <th className="px-4 py-2.5 font-semibold min-w-[220px]">
                  {t("operations_live.col.operation")}
                </th>
                <th className="px-4 py-2.5 font-semibold">{t("operations_live.col.from")}</th>
                <th className="px-4 py-2.5 font-semibold">{t("operations_live.col.to")}</th>
                <th className="px-4 py-2.5 font-semibold">{t("operations_live.col.category")}</th>
                <th className="px-4 py-2.5 font-semibold">{t("operations_live.col.priority")}</th>
                <th className="px-4 py-2.5 font-semibold">{t("operations_live.col.status")}</th>
                <th className="px-4 py-2.5 font-semibold">{t("operations_live.col.time")}</th>
                <th className="px-4 py-2.5 font-semibold">{t("operations_live.col.escalated")}</th>
                <th className="px-4 py-2.5 font-semibold">{t("operations_live.col.attachment")}</th>
                <th className="w-12 px-2 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr>
                  <td
                    colSpan={11}
                    className="px-4 py-5 text-center text-sm text-muted-foreground bg-card"
                  >
                    {t("operations_live.empty")}
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <OperationsLiveRow
                    key={item.id}
                    item={item}
                    lane={lane}
                    t={t}
                    onOpen={() => onOpenRow(item.id)}
                    onOpenAttachment={() => onOpenAttachment(item)}
                    onStatusChange={(status) => onStatusChange(item.id, status)}
                    onPriorityChange={(priority) => onPriorityChange(item.id, priority)}
                    isUpdating={updatingId === item.id}
                  />
                ))
              )}
            </tbody>
          </table>
        </div>
        {total > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-muted/40 px-3 py-2.5">
            <p className="text-xs text-muted-foreground">
              {t("operations_live.pagination.range", {
                start: rangeStart,
                end: rangeEnd,
                total,
              })}
            </p>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 gap-1 px-2.5"
                disabled={page <= 1}
                onClick={() => onPageChange(Math.max(1, page - 1))}
                aria-label={t("operations_live.pagination.prev")}
              >
                <ChevronLeft className="h-4 w-4" />
                <span className="hidden sm:inline">{t("operations_live.pagination.prev")}</span>
              </Button>
              <span className="min-w-[5.5rem] text-center text-xs tabular-nums text-muted-foreground">
                {t("operations_live.pagination.page", { page, pages: totalPages })}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 gap-1 px-2.5"
                disabled={page >= totalPages}
                onClick={() => onPageChange(Math.min(totalPages, page + 1))}
                aria-label={t("operations_live.pagination.next")}
              >
                <span className="hidden sm:inline">{t("operations_live.pagination.next")}</span>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}

function categoryFilterLabel(
  key: string,
  t: (key: string, options?: Record<string, string | number>) => string,
): string {
  return opsCategoryI18nOrHumanize(key, t as OpsTranslate);
}

type OpsLiveView = "board" | "compliance" | "requests" | "incidents";

function opsViewFromSearch(view: string | null): OpsLiveView {
  if (view === "compliance") return "compliance";
  if (view === "requests" || view === "staff_requests") return "requests";
  if (view === "incidents") return "incidents";
  return "board";
}

export function OperationsLiveFeed({ embedded = false }: { embedded?: boolean }) {
  const { t: translate } = useLanguage();
  const t = asOpsT(translate);
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { isEnabled: moduleOn } = useModules();
  const incidentsOn = moduleOn("incidents");
  const requestedView = opsViewFromSearch(searchParams.get("view"));
  // Old `?focus=overdue` links now land on the dedicated overdue page.
  const redirectToOverdue = !embedded && searchParams.get("focus") === "overdue";
  React.useEffect(() => {
    if (redirectToOverdue) navigate("/dashboard/operations/overdue", { replace: true });
  }, [redirectToOverdue, navigate]);
  // The Incidents tab follows the tenant's incidents module; a stale link falls back to the board.
  const opsView: OpsLiveView = embedded ? "board" : requestedView === "incidents" && !incidentsOn ? "board" : requestedView;

  React.useEffect(() => {
    if (embedded) return;
    const view = searchParams.get("view");
    const tab = searchParams.get("tab");
    const legacyView =
      view === "progress" ||
      view === "accountability" ||
      view === "board" ||
      view === "staff_requests";
    const legacyTab = tab === "staff" || tab === "categories";
    if (!legacyView && !legacyTab) return;
    setSearchParams(
      (prev) => {
        const p = new URLSearchParams(prev);
        if (view === "staff_requests") p.set("view", "requests");
        else if (view === "progress" || view === "accountability" || view === "board") p.delete("view");
        if (legacyTab) p.delete("tab");
        return p;
      },
      { replace: true },
    );
  }, [embedded, searchParams, setSearchParams]);

  const setOpsView = (next: OpsLiveView) => {
    setSearchParams(
      (prev) => {
        const p = new URLSearchParams(prev);
        if (next === "board") {
          p.delete("view");
          p.delete("request");
          p.delete("status");
          p.delete("lane");
        } else {
          p.set("view", next);
        }
        return p;
      },
      { replace: true },
    );
  };
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [staffFilter, setStaffFilter] = useState("");
  const [priorityFilter, setPriorityFilter] = useState<"" | LiveOpsPriority>("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [activeLane, setActiveLane] = useState<LaneKey>("pending");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [lanePages, setLanePages] = useState({
    pending: 1,
    in_progress: 1,
    completed: 1,
  });
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [activeDrag, setActiveDrag] = useState<OperationsLiveItem | null>(null);

  // Tell Miya which tab and filters are on screen ("these requests" = this lane).
  useEffect(() => {
    const filters: Record<string, string> = {};
    if (debouncedSearch) filters.q = debouncedSearch;
    if (staffFilter) filters.staff = staffFilter;
    if (priorityFilter) filters.priority = priorityFilter;
    if (dateFrom) filters.dateFrom = dateFrom;
    if (dateTo) filters.dateTo = dateTo;
    // The Staff Requests view tells Miya its own tab and lane (StaffRequestsPage): publishing here too would
    // overwrite it (parent effects run after the child's) and make Miya read the board instead.
    if (opsView === "requests") return;
    if (opsView === "compliance") {
      publishUiContext({ view: "compliance" });
      return;
    }
    if (opsView === "incidents") {
      publishUiContext({ view: "incidents" });
      return;
    }
    publishUiContext({
      tab: activeLane,
      category: categoryFilter || undefined,
      view: "live",
      filters: Object.keys(filters).length ? filters : undefined,
    });
  }, [opsView, activeLane, categoryFilter, debouncedSearch, staffFilter, priorityFilter, dateFrom, dateTo]);
  const [attachmentPreview, setAttachmentPreview] = useState<AttachmentViewerState | null>(
    null,
  );
  const [attachmentPreviewOpen, setAttachmentPreviewOpen] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );

  const isAllDates = !dateFrom && !dateTo;

  const clearDateRange = () => {
    setDateFrom("");
    setDateTo("");
    setLanePages({ pending: 1, in_progress: 1, completed: 1 });
  };

  const onDateFromChange = (value: string) => {
    setDateFrom(value);
    setLanePages({ pending: 1, in_progress: 1, completed: 1 });
  };
  const onDateToChange = (value: string) => {
    setDateTo(value);
    setLanePages({ pending: 1, in_progress: 1, completed: 1 });
  };

  React.useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  React.useEffect(() => {
    setLanePages({ pending: 1, in_progress: 1, completed: 1 });
  }, [debouncedSearch, categoryFilter, staffFilter, priorityFilter, dateFrom, dateTo]);

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: [
      ...QUERY_KEY,
      debouncedSearch,
      categoryFilter,
      staffFilter,
      priorityFilter,
      dateFrom,
      dateTo,
      lanePages.pending,
      lanePages.in_progress,
      lanePages.completed,
    ],
    queryFn: () =>
      api.getOperationsLive({
        pageSize: OPERATIONS_LIVE_PAGE_SIZE,
        pendingPage: lanePages.pending,
        inProgressPage: lanePages.in_progress,
        completedPage: lanePages.completed,
        category: categoryFilter || undefined,
        staff: staffFilter || undefined,
        q: debouncedSearch || undefined,
        priority: priorityFilter || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
      }),
    refetchInterval: 60_000,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    placeholderData: (prev) => prev,
  });

  const statusMutation = useMutation({
    mutationFn: ({
      taskId,
      status,
    }: {
      taskId: string;
      status: OperationsLiveItem["status"];
    }) => api.updateDashboardTaskStatus(taskId, status),
    onMutate: ({ taskId }) => setUpdatingId(taskId),
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ["dashboard", "tasks-demands"] });
      if (vars.status === "CANCELLED") {
        toast.success(t("operations_live.cancelled"));
      } else {
        toast.success(t("operations_live.status_updated"));
      }
    },
    onError: () => toast.error(t("operations_live.status_error")),
    onSettled: () => setUpdatingId(null),
  });

  const priorityMutation = useMutation({
    mutationFn: ({
      taskId,
      priority,
    }: {
      taskId: string;
      priority: LiveOpsPriority;
    }) => api.updateDashboardTaskPriority(taskId, priority),
    onMutate: ({ taskId }) => setUpdatingId(taskId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: ["dashboard", "tasks-demands"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-task-demand"] });
      toast.success(t("operations_live.priority_updated"));
    },
    onError: () => toast.error(t("operations_live.priority_error")),
    onSettled: () => setUpdatingId(null),
  });

  const categoryOptions = useMemo(() => {
    return (data?.filter_options?.categories ?? []).filter(
      (key) => key !== "staff_requests" && !key.startsWith("staff_request"),
    );
  }, [data?.filter_options?.categories]);

  const staffOptions = useMemo(() => {
    const names = [...(data?.filter_options?.staff ?? [])];
    if (staffFilter && !names.includes(staffFilter)) names.unshift(staffFilter);
    return names;
  }, [data?.filter_options?.staff, staffFilter]);

  const lanePagination = useMemo(
    () => ({
      pending: data?.pagination?.pending ?? {
        ...DEFAULT_LANE_PAGINATION,
        total: data?.counts?.pending ?? 0,
      },
      in_progress: data?.pagination?.in_progress ?? {
        ...DEFAULT_LANE_PAGINATION,
        total: data?.counts?.in_progress ?? 0,
      },
      completed: data?.pagination?.completed ?? {
        ...DEFAULT_LANE_PAGINATION,
        total: data?.counts?.completed ?? 0,
      },
    }),
    [data],
  );

  const pendingCount = data?.counts?.pending ?? 0;
  const inProgressCount = data?.counts?.in_progress ?? 0;
  const completedCount = data?.counts?.completed ?? 0;
  const allLanesEmpty = pendingCount + inProgressCount + completedCount === 0;

  const laneMeta: Record<LaneKey, { label: string; count: number; items: OperationsLiveItem[] }> = {
    pending: {
      label: t("operations_live.section.new"),
      count: pendingCount,
      items: data?.pending ?? [],
    },
    in_progress: {
      label: t("operations_live.section.in_progress"),
      count: inProgressCount,
      items: data?.in_progress ?? [],
    },
    completed: {
      label: t("operations_live.section.completed"),
      count: completedCount,
      items: data?.completed ?? [],
    },
  };

  const openAttachmentPreview = (item: OperationsLiveItem) => {
    const state = attachmentViewStateFromItem(item);
    if (!state) return;
    setAttachmentPreview(state);
    setAttachmentPreviewOpen(true);
  };

  const openRow = (taskId: string) => {
    const pools = [data?.pending, data?.in_progress, data?.completed];
    const item = pools.flatMap((rows) => rows ?? []).find((row) => row.id === taskId);
    if (!item) return;
    openDashboardTaskSheet(navigate, location, taskId, { keepPath: true });
  };

  const onDragStart = (event: DragStartEvent) => {
    const item = (event.active.data.current as { item?: OperationsLiveItem } | undefined)
      ?.item;
    setActiveDrag(item || null);
  };

  const onDragEnd = (event: DragEndEvent) => {
    setActiveDrag(null);
    const overId = String(event.over?.id || "");
    if (!overId.startsWith("lane:")) return;
    const targetLane = overId.replace("lane:", "") as LaneKey;
    if (!LANE_STATUS[targetLane]) return;
    const fromLane = (event.active.data.current as { fromLane?: LaneKey } | undefined)
      ?.fromLane;
    const item = (event.active.data.current as { item?: OperationsLiveItem } | undefined)
      ?.item;
    if (!item || item.kind === "invoice" || fromLane === targetLane) return;
    if (laneForStatus(item.status) === targetLane) return;
    setActiveLane(targetLane);
    statusMutation.mutate({ taskId: item.id, status: LANE_STATUS[targetLane] });
  };

  return (
    <div
      className={
        embedded
          ? cn("command-live-ops min-w-0 space-y-4 p-4 md:p-5", MIZAN_ELEVATED_CARD)
          : "min-w-0"
      }
      {...(embedded ? { "aria-label": t("operations_live.title") } : {})}
    >
      <div
        className={
          embedded
            ? "w-full space-y-5"
            : "mx-auto w-full max-w-7xl space-y-5 px-4 py-5 sm:px-6 lg:px-8 lg:pb-6"
        }
      >
        {embedded ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-foreground">{t("operations_live.title")}</h2>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 gap-1 text-primary"
              onClick={() => navigate("/dashboard/operations/live")}
            >
              {t("operations_live.open_full")}
              <ChevronRight className="h-4 w-4" aria-hidden />
            </Button>
          </div>
        ) : (
          <header className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground leading-tight">
              {t("operations_live.title")}
            </h1>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1 border-red-200 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/40"
              onClick={() => navigate("/dashboard/operations/overdue")}
            >
              {t("overdue.open_link")}
              <ChevronRight className="h-4 w-4 rtl:rotate-180" aria-hidden />
            </Button>
          </header>
        )}

        {!embedded ? (
          <Tabs
            value={opsView === "board" ? "board" : opsView}
            onValueChange={(value) => {
              if (value === "compliance" || value === "requests" || (value === "incidents" && incidentsOn)) {
                setOpsView(value);
              }
            }}
            className="w-full"
          >
            <TabsList
              className={cn(
                "grid h-auto w-full grid-cols-1 gap-1 rounded-xl border border-border/60 bg-muted/30 p-1",
                incidentsOn ? "sm:grid-cols-3 sm:gap-1.5 sm:p-1.5" : "sm:grid-cols-2 sm:gap-1.5 sm:p-1.5",
              )}
            >
              <TabsTrigger
                value="requests"
                className={cn(
                  HUB_TABS_TRIGGER,
                  "w-full min-w-0 justify-center gap-1.5 px-3 py-3 text-xs sm:px-4 sm:py-2.5 sm:text-sm",
                )}
              >
                <Inbox className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" aria-hidden />
                <span className="truncate">{t("operations_live.tab.staff_requests")}</span>
              </TabsTrigger>
              <TabsTrigger
                value="compliance"
                className={cn(
                  HUB_TABS_TRIGGER,
                  "w-full min-w-0 justify-center gap-1.5 px-3 py-3 text-xs sm:px-4 sm:py-2.5 sm:text-sm",
                )}
              >
                <ShieldCheck className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" aria-hidden />
                <span className="truncate">{t("operations_live.tab.compliance")}</span>
              </TabsTrigger>
              {incidentsOn ? (
                <TabsTrigger
                  value="incidents"
                  className={cn(
                    HUB_TABS_TRIGGER,
                    "w-full min-w-0 justify-center gap-1.5 px-3 py-3 text-xs sm:px-4 sm:py-2.5 sm:text-sm",
                  )}
                >
                  <ShieldAlert className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" aria-hidden />
                  <span className="truncate">{t("operations_live.tab.incidents", "Incidents")}</span>
                </TabsTrigger>
              ) : null}
            </TabsList>
          </Tabs>
        ) : null}

        {!embedded && opsView === "incidents" ? (
          <OperationsSubviewShell className="overflow-hidden p-0 sm:p-0 lg:p-0">
            <div className="p-4 sm:p-5 lg:p-6">
              <ManagerReviewDashboard embeddedIncidents />
            </div>
          </OperationsSubviewShell>
        ) : null}

        {!embedded && opsView === "compliance" ? (
          <OperationsSubviewShell>
            <ComplianceDocumentsSettings surface="operations" />
          </OperationsSubviewShell>
        ) : null}

        {!embedded && opsView === "requests" ? (
          <OperationsSubviewShell className="overflow-hidden p-0 sm:p-0 lg:p-0">
            <div className="p-4 sm:p-5 lg:p-6">
              <StaffRequestsPage embedded operationsChrome />
            </div>
          </OperationsSubviewShell>
        ) : null}

        {!embedded && opsView === "board" ? (
          <div
            className="overflow-x-auto rounded-xl border border-border/70 bg-card/80 p-2 shadow-sm"
            role="toolbar"
            aria-label={t("operations_live.filters_toolbar")}
          >
            <div className="flex min-w-0 items-center gap-2 sm:flex-wrap">
              <div className="relative min-w-[10rem] flex-1 sm:max-w-xs">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t("operations_live.search_placeholder")}
                  className="h-9 border-border/80 bg-background pl-9 text-sm"
                />
              </div>

              <Select
                value={categoryFilter || "all"}
                onValueChange={(value) => setCategoryFilter(value === "all" ? "" : value)}
              >
                <SelectTrigger
                  className="h-9 w-[8.5rem] shrink-0 border-border/80 bg-background text-xs sm:text-sm"
                  aria-label={t("operations_live.filter_category")}
                >
                  <SelectValue placeholder={t("operations_live.filter_category_all")} />
                </SelectTrigger>
                <SelectContent align="start">
                  <SelectItem value="all">{t("operations_live.filter_category_all")}</SelectItem>
                  {categoryOptions.map((key) => (
                    <SelectItem key={key} value={key}>
                      {categoryFilterLabel(key, t)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={priorityFilter || "all"}
                onValueChange={(value) =>
                  setPriorityFilter(value === "all" ? "" : (value as LiveOpsPriority))
                }
              >
                <SelectTrigger
                  className="h-9 w-[8.5rem] shrink-0 border-border/80 bg-background text-xs sm:text-sm"
                  aria-label={t("operations_live.filter_priority")}
                >
                  <SelectValue placeholder={t("operations_live.filter_priority_all")} />
                </SelectTrigger>
                <SelectContent align="start">
                  <SelectItem value="all">{t("operations_live.filter_priority_all")}</SelectItem>
                  {LIVE_OPS_PRIORITIES.map((priority) => (
                    <SelectItem key={priority} value={priority}>
                      {dashboardTaskPriorityLabel(priority, t)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={staffFilter || "all"}
                onValueChange={(value) => setStaffFilter(value === "all" ? "" : value)}
              >
                <SelectTrigger
                  className="h-9 w-[8.5rem] shrink-0 border-border/80 bg-background text-xs sm:text-sm"
                  aria-label={t("operations_live.filter_staff")}
                >
                  <SelectValue placeholder={t("operations_live.filter_staff_all")} />
                </SelectTrigger>
                <SelectContent align="start">
                  <SelectItem value="all">{t("operations_live.filter_staff_all")}</SelectItem>
                  {staffOptions.map((name) => (
                    <SelectItem key={name} value={name}>
                      {name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <div className="hidden h-6 w-px shrink-0 bg-border sm:block" aria-hidden />

              <Input
                type="date"
                value={dateFrom}
                max={dateTo || undefined}
                onChange={(e) => onDateFromChange(e.target.value)}
                className="h-9 w-[8.75rem] shrink-0 border-border/80 bg-background text-xs"
                aria-label={t("operations_live.date_from", "From")}
              />
              <span className="shrink-0 text-muted-foreground" aria-hidden>
                –
              </span>
              <Input
                type="date"
                value={dateTo}
                min={dateFrom || undefined}
                onChange={(e) => onDateToChange(e.target.value)}
                className="h-9 w-[8.75rem] shrink-0 border-border/80 bg-background text-xs"
                aria-label={t("operations_live.date_to", "To")}
              />
              {!isAllDates ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-9 shrink-0 px-2 text-xs text-muted-foreground"
                  onClick={clearDateRange}
                >
                  {t("operations_live.date_all", "All dates")}
                </Button>
              ) : null}

              <Button
                variant="outline"
                size="icon"
                className="ms-auto h-9 w-9 shrink-0 border-border/80"
                onClick={() => refetch()}
                disabled={isFetching}
                title={t("common.refresh")}
              >
                <RefreshCw className={cn("h-4 w-4", isFetching && "animate-spin")} />
              </Button>
            </div>
          </div>
        ) : null}

        {!embedded && opsView !== "board" ? null : isLoading ? (
          <div className="flex items-center justify-center py-24 text-muted-foreground">
            <Loader2 className="mr-2 h-5 w-5 animate-spin" />
            {t("operations_live.loading")}
          </div>
        ) : isError ? (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-6 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
            {error instanceof Error ? error.message : t("operations_live.error")}
          </div>
        ) : (
          <DndContext
            sensors={sensors}
            onDragStart={onDragStart}
            onDragEnd={onDragEnd}
            onDragCancel={() => setActiveDrag(null)}
          >
            <div className={cn("space-y-3", !embedded && cn(MIZAN_ELEVATED_CARD, "p-4 md:p-5"))}>
              <div
                className="grid grid-cols-3 gap-1 rounded-lg border border-border/70 bg-muted/30 p-1"
                role="tablist"
                aria-label={t("operations_live.lanes_tabs", "Operations lanes")}
              >
                {LANE_ORDER.map((lane) => (
                  <LaneTab
                    key={lane}
                    lane={lane}
                    label={laneMeta[lane].label}
                    count={laneMeta[lane].count}
                    active={activeLane === lane}
                    onSelect={() => setActiveLane(lane)}
                  />
                ))}
              </div>

              {allLanesEmpty ? (
                <div className="rounded-md border border-border bg-card px-4 py-8 text-center text-sm text-muted-foreground">
                  {isAllDates
                    ? t("operations_live.empty", "No items yet.")
                    : t("operations_live.empty_range", "No items in this date range.")}
                </div>
              ) : (
                <OperationsLiveTable
                  title={laneMeta[activeLane].label}
                  count={laneMeta[activeLane].count}
                  items={laneMeta[activeLane].items}
                  lane={activeLane}
                  pagination={lanePagination[activeLane]}
                  onPageChange={(page) =>
                    setLanePages((prev) => ({ ...prev, [activeLane]: page }))
                  }
                  t={t}
                  onOpenRow={openRow}
                  onOpenAttachment={openAttachmentPreview}
                  onStatusChange={(id, status) =>
                    statusMutation.mutate({ taskId: id, status })
                  }
                  onPriorityChange={(id, priority) =>
                    priorityMutation.mutate({ taskId: id, priority })
                  }
                  updatingId={updatingId}
                  hideTitle
                />
              )}
            </div>
            <DragOverlay>
              {activeDrag ? (
                <div className="rounded-md border border-border bg-card px-4 py-2 text-sm shadow-lg">
                  {operationCell(activeDrag).title}
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>
        )}
      </div>
      <AttachmentViewerModal
        open={attachmentPreviewOpen}
        onOpenChange={setAttachmentPreviewOpen}
        attachment={attachmentPreview}
      />
    </div>
  );
}

export default function OperationsLivePage() {
  return <OperationsLiveFeed />;
}

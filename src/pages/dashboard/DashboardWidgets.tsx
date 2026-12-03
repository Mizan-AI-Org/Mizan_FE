import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { NavigateFunction } from "react-router-dom";
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { addDays, format } from "date-fns";
import { useAuth } from "@/hooks/use-auth";
import { api, API_BASE, fetchStaffDirectoryForPicker, parseStaffRequestListResponse, unwrapApiPayload } from "@/lib/api";
import type { AuthContextType } from "@/contexts/AuthContext.types";
import type {
  DashboardTaskDemandItem,
  DashboardTasksDemandsResponse,
  CustomWidgetTasksResponse,
  DashboardMeetingsRemindersResponse,
  MeetingReminderItem,
  ClockInEventItem,
  DashboardClockInsResponse,
} from "@/lib/types";
import { toast } from "sonner";
import {
  ManagerAttentionCallout,
  percentDone,
  sortByAttention,
  topAttentionItem,
  WidgetPercentChip,
} from "@/pages/dashboard/widget-progress";
import { DashboardTaskDetailSheet } from "@/components/dashboard/DashboardTaskDetailSheet";
import {
  AttachmentViewerModal,
  type AttachmentViewerState,
} from "@/components/ui/attachment-preview";
import { resolveStoredMediaUrl } from "@/components/dashboard/dashboard-task-detail-utils";
import { BACKEND_URL, resolveMediaUrl } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Sparkles,
  Calendar,
  ClipboardCheck,
  ClipboardList,
  Heart,
  AlertCircle,
  AlertTriangle,
  Clock,
  TrendingUp,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  DollarSign,
  ArrowRight,
  Users,
  FileText,
  GripVertical,
  X,
  Activity,
  ShieldAlert,
  Package,
  ListTodo,
  ShoppingCart,
  CalendarDays,
  Store,
  HardHat,
  FileBarChart2,
  Inbox,
  BarChart2,
  LayoutGrid,
  MoreHorizontal,
  MessageSquare,
  Mail,
  Sparkle,
  Cog,
  CircleDot,
  Share2,
  Video,
  MapPin,
  Camera,
  ExternalLink,
  Unplug,
  RefreshCw,
  Link2,
  Lock,
  CheckCircle2,
  XCircle,
  Check,
  Loader2,
  Trash2,
  Plus,
  Pencil,
  // Icons used by the new category-bucketed widgets:
  Flame,
  Wrench,
  Briefcase,
  Wallet,
  Layers,
  ShoppingBag,
  Plane,
  // Staff messages widget
  Send,
  CheckCheck,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  isUnresolvedIncidentStatus,
  UNRESOLVED_INCIDENT_STATUS_QUERY,
} from "@/lib/incidentStatus";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { EscalateStaffRequestModal } from "@/components/staff/EscalateStaffRequestModal";
import { StaffTagSelector } from "@/components/staff/StaffTagChips";
import { CalendarEventDialog } from "@/components/dashboard/CalendarEventDialog";
import type { StaffTag } from "@/lib/staff-tags";
import { formatDate, formatDateTime, formatTime, translateWidgetTaskSubtitle } from "@/lib/localeTag";
import { ProjectAccessDialog, PROJECT_ACCESS_BUTTON_CLASS } from "@/components/dashboard/ProjectAccessDialog";
import { ProjectDetailSheet } from "@/components/dashboard/ProjectDetailSheet";
import { localizeAgeLabel } from "@/lib/localizeAgeLabel";
import { checklistLabel, displayPersonName } from "@/lib/displayText";

import { useLanguage } from "@/hooks/use-language";

function staffMessageTemplateLabel(tpl: { id: string; label: string }, t: (key: string, options?: Record<string, string | number> | string) => string): string {
  const key = `dashboard.staff_messages.template.${tpl.id}`;
  const translated = t(key);
  return translated !== key ? translated : tpl.label;
}

function localizeAiSummaryLine(line: string, t: (key: string, options?: Record<string, string | number> | string) => string): string {
  const partOf = /^Part of project:\s*/i;
  if (partOf.test(line)) {
    return line.replace(partOf, `${t("dashboard.category_tasks.ai_part_of_project")} `);
  }
  return line;
}
export const DASHBOARD_WIDGET_IDS = [
  "insights",
  "tasks_demands",
  "staffing",
  "sales_or_tasks",
  "operations",
  "wellbeing",
  "live_attendance",
  "compliance_risk",
  "inventory_delivery",
  "task_execution",
  "take_orders",
  "reservations",
  "retail_store_ops",
  "jobsite_crew",
  "ops_reports",
  "staff_inbox",
  "team_travel",
  "team_medical_service",
  "meetings_reminders",
  "clock_ins",
  "staff_daily_progress",
  "incidents",
  // Category-bucketed widgets backed by /api/dashboard/category-tasks/.
  // Each one renders the top-N pressing tasks for one curated lane.
  "urgent_top",
  "human_resources",
  "finance",
  "maintenance",
  "operations_tasks",
  // Procurement asks ("buy 6 bottles of vodka") - separate from Finance
  // (paying invoices) and Inventory (stock observations) so the manager
  // who said "we need to purchase X" sees the request next to
  // other open POs instead of buried in the generic inbox.
  "purchase_orders",
  // Catch-all lane for anything that couldn't be slotted into a named lane -
  // general / miscellaneous requests still get a home on the dashboard.
  "miscellaneous",
  // Admin → Staff WhatsApp messaging surface. Composer + delivery /
  // read receipts feed; routes through the same NotificationService
  // as the `inform_staff` notification path so a structured-form send and a
  // free-text WhatsApp send share one log.
  "staff_messages",
] as const;
export type DashboardWidgetId = (typeof DASHBOARD_WIDGET_IDS)[number];

/** Hidden from dashboard grid and customize picker (legacy cards only). */
export const RETIRED_DASHBOARD_WIDGET_IDS = [] as const satisfies readonly DashboardWidgetId[];

export function stripRetiredDashboardWidgets(order: DashboardWidgetSlotId[]): DashboardWidgetSlotId[] {
  const retired = new Set<string>(RETIRED_DASHBOARD_WIDGET_IDS);
  return order.filter((id) => !retired.has(id));
}

/** Icons for the Add widget dialog (one per dashboard widget id). */
export const WIDGET_ADD_ICONS: Record<DashboardWidgetId, LucideIcon> = {
  insights: Sparkles,
  tasks_demands: ListTodo,
  staffing: Users,
  sales_or_tasks: DollarSign,
  operations: Calendar,
  wellbeing: Heart,
  live_attendance: Activity,
  compliance_risk: ShieldAlert,
  inventory_delivery: Package,
  task_execution: ListTodo,
  take_orders: ShoppingCart,
  reservations: CalendarDays,
  retail_store_ops: Store,
  jobsite_crew: HardHat,
  ops_reports: FileBarChart2,
  staff_inbox: Inbox,
  team_travel: Plane,
  team_medical_service: Heart,
  meetings_reminders: CalendarDays,
  clock_ins: Clock,
  staff_daily_progress: TrendingUp,
  incidents: ShieldAlert,
  urgent_top: Flame,
  human_resources: Briefcase,
  finance: Wallet,
  maintenance: Wrench,
  operations_tasks: ListTodo,
  purchase_orders: ShoppingBag,
  miscellaneous: Layers,
  staff_messages: Send,
};

/** i18n keys for one-line descriptions in the Add widget dialog. */
export const WIDGET_ADD_DESC_KEYS: Record<DashboardWidgetId, string> = {
  insights: "dashboard.widget_add.insights",
  tasks_demands: "dashboard.widget_add.tasks_demands",
  staffing: "dashboard.widget_add.staffing",
  sales_or_tasks: "dashboard.widget_add.sales_or_tasks",
  operations: "dashboard.widget_add.operations",
  wellbeing: "dashboard.widget_add.wellbeing",
  live_attendance: "dashboard.widget_add.live_attendance",
  compliance_risk: "dashboard.widget_add.compliance_risk",
  inventory_delivery: "dashboard.widget_add.inventory_delivery",
  task_execution: "dashboard.widget_add.task_execution",
  take_orders: "dashboard.widget_add.take_orders",
  reservations: "dashboard.widget_add.reservations",
  retail_store_ops: "dashboard.widget_add.retail_store_ops",
  jobsite_crew: "dashboard.widget_add.jobsite_crew",
  ops_reports: "dashboard.widget_add.ops_reports",
  staff_inbox: "dashboard.widget_add.staff_inbox",
  team_travel: "dashboard.widget_add.team_travel",
  team_medical_service: "dashboard.widget_add.team_medical_service",
  meetings_reminders: "dashboard.widget_add.meetings_reminders",
  clock_ins: "dashboard.widget_add.clock_ins",
  staff_daily_progress: "dashboard.widget_add.staff_daily_progress",
  incidents: "dashboard.widget_add.incidents",
  urgent_top: "dashboard.widget_add.urgent_top",
  human_resources: "dashboard.widget_add.human_resources",
  finance: "dashboard.widget_add.finance",
  maintenance: "dashboard.widget_add.maintenance",
  operations_tasks: "dashboard.widget_add.operations_tasks",
  purchase_orders: "dashboard.widget_add.purchase_orders",
  miscellaneous: "dashboard.widget_add.miscellaneous",
  staff_messages: "dashboard.widget_add.staff_messages",
};

/** Grouping for the Add widget dialog-each id appears in exactly one category. */
export type DashboardWidgetCategoryId = "general" | "retail" | "hospitality" | "construction";

export const DASHBOARD_WIDGET_CATEGORY_ORDER: DashboardWidgetCategoryId[] = [
  "general",
  "retail",
  "hospitality",
  "construction",
];

/** i18n keys for section headings in the Add widget dialog. */
export const DASHBOARD_WIDGET_CATEGORY_KEYS: Record<DashboardWidgetCategoryId, string> = {
  general: "dashboard.widget_categories.general",
  retail: "dashboard.widget_categories.retail",
  hospitality: "dashboard.widget_categories.hospitality",
  construction: "dashboard.widget_categories.construction",
};

const WIDGET_ID_TO_CATEGORY: Record<DashboardWidgetId, DashboardWidgetCategoryId> = {
  insights: "general",
  tasks_demands: "general",
  staffing: "general",
  sales_or_tasks: "general",
  operations: "general",
  wellbeing: "general",
  live_attendance: "general",
  ops_reports: "general",
  staff_inbox: "general",
  team_travel: "general",
  team_medical_service: "general",
  meetings_reminders: "general",
  clock_ins: "general",
  staff_daily_progress: "general",
  incidents: "general",
  urgent_top: "general",
  human_resources: "general",
  finance: "general",
  maintenance: "general",
  operations_tasks: "general",
  purchase_orders: "general",
  miscellaneous: "general",
  staff_messages: "general",
  retail_store_ops: "retail",
  take_orders: "retail",
  inventory_delivery: "retail",
  reservations: "hospitality",
  jobsite_crew: "construction",
  compliance_risk: "construction",
  task_execution: "construction",
};

export function getWidgetCategory(id: DashboardWidgetId): DashboardWidgetCategoryId {
  return WIDGET_ID_TO_CATEGORY[id];
}

/**
 * System default widget layout.
 *
 * The first row is the manager's "what needs me right now" board:
 * Clock-in (people stuff), Urgent TOP 5 (everything pressing), and the
 * three category lanes that route new work into (Human Resources,
 * Meetings & Reminders, Finance, Maintenance). Below that we keep the
 * legacy operational cards (Insights / Tasks & demands / Staffing /
 * Sales / Operations / Wellbeing) so existing customers don't lose
 * anything they were looking at yesterday.
 *
 * Optional / vertical-specific widgets (retail, hospitality, jobsite,
 * etc.) are still added via "Customize dashboard". The merge logic in
 * `mergeNewDefaultWidgets` ensures users who already have a saved
 * layout get the new category cards appended on next load (unless they
 * explicitly dismissed them via the × control).
 */
export const DEFAULT_DASHBOARD_WIDGET_ORDER: DashboardWidgetId[] = [
  "staff_daily_progress",
  "urgent_top",
  "human_resources",
  "finance",
  "maintenance",
  "operations_tasks",
  "purchase_orders",
  "miscellaneous",
  // Admin → Staff WhatsApp composer + delivery / read receipts feed.
  // Goes high in the default order because it's a verb-y "I want to
  // do something now" widget, sitting next to the inbox lanes that
  // surface the work to communicate about.
  "staff_messages",
  "meetings_reminders",
  "insights",
  "tasks_demands",
  "staffing",
  "sales_or_tasks",
  "operations",
  "wellbeing",
];

/**
 * Per-user record of "default widget ids the user has explicitly
 * dismissed from their dashboard". Stored in localStorage, keyed by
 * user id. When a new default widget ships (e.g. `tasks_demands`), we
 * append it to the user's saved layout iff its id is NOT in this set -
 * so the only reason a default will NOT appear is that the user
 * removed it themselves via the × in Customize mode.
 *
 * Important: the merge must NOT itself write to this set. Dashboard.tsx
 * runs the merge twice on every page load (once against localStorage,
 * once against the server response); if the merge recorded every
 * default as "handled" on the first pass, the second pass would
 * silently drop any newly-shipped default that the server-side layout
 * still lacks. We only write to this set when the user actively
 * dismisses a default via `markDefaultAsDismissed`.
 */
const DISMISSED_DEFAULTS_KEY_PREFIX = "mizan-dashboard-dismissed-defaults:";

export function dismissedDefaultsStorageKey(userId: string | undefined | null): string | null {
  if (!userId) return null;
  return `${DISMISSED_DEFAULTS_KEY_PREFIX}${userId}`;
}

function readDismissedDefaults(userId: string | undefined | null): Set<string> {
  const key = dismissedDefaultsStorageKey(userId);
  if (!key || typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((x): x is string => typeof x === "string"));
  } catch {
    return new Set();
  }
}

function writeDismissedDefaults(userId: string | undefined | null, ids: Iterable<string>): void {
  const key = dismissedDefaultsStorageKey(userId);
  if (!key || typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify([...new Set(ids)]));
  } catch {
    /* quota or private mode - best effort only */
  }
}

/**
 * Record that the user has explicitly removed a default widget, so we
 * stop auto-re-adding it on subsequent page loads. No-op for custom
 * custom slot ids - they have their own lifecycle and are never part
 * of the default lane.
 */
export function markDefaultAsDismissed(
  userId: string | undefined | null,
  id: string,
): void {
  if (!(DEFAULT_DASHBOARD_WIDGET_ORDER as readonly string[]).includes(id)) return;
  const current = readDismissedDefaults(userId);
  if (current.has(id)) return;
  current.add(id);
  writeDismissedDefaults(userId, current);
}

/**
 * Clear the dismissed set for the user. Called when they hit "Reset
 * layout" - "reset" means "give me the system defaults back", which
 * implicitly un-dismisses everything.
 */
export function clearDismissedDefaults(userId: string | undefined | null): void {
  writeDismissedDefaults(userId, []);
}

/**
 * Append any default widgets that:
 *   1. exist in DEFAULT_DASHBOARD_WIDGET_ORDER,
 *   2. are NOT already in `order`, and
 *   3. have NOT been explicitly dismissed by the user.
 *
 * Pure read-through - does not write to localStorage, so it is safe to
 * call multiple times per page load (Dashboard.tsx runs it against
 * both the localStorage-cached order and the server-returned order).
 */
export function mergeNewDefaultWidgets(
  order: DashboardWidgetSlotId[],
  userId: string | undefined | null,
): { order: DashboardWidgetSlotId[]; changed: boolean } {
  const dismissed = readDismissedDefaults(userId);
  const existing = new Set<string>(order);
  const additions: DashboardWidgetId[] = [];
  for (const id of DEFAULT_DASHBOARD_WIDGET_ORDER) {
    if (existing.has(id)) continue;
    if (dismissed.has(id)) continue;
    additions.push(id);
  }
  if (additions.length === 0) {
    return { order, changed: false };
  }
  return { order: [...order, ...additions], changed: true };
}

function isDashboardWidgetId(v: string): v is DashboardWidgetId {
  return (DASHBOARD_WIDGET_IDS as readonly string[]).includes(v);
}

/** custom tiles use `custom:<uuid>` in saved layout (matches backend CUSTOM_WIDGET_PREFIX). */
export const CUSTOM_WIDGET_PREFIX = "custom:";

/** Legacy agent/backend writes used `custom_<8 hex>` before FE alignment. */
const LEGACY_CUSTOM_SLOT = /^custom_[0-9a-f]{8}$/i;

export function isCustomWidgetSlotId(s: string): boolean {
  if (s.startsWith(CUSTOM_WIDGET_PREFIX)) {
    const rest = s.slice(CUSTOM_WIDGET_PREFIX.length);
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(rest);
  }
  return LEGACY_CUSTOM_SLOT.test(s);
}

/** A slot on the dashboard grid: built-in widget id or a custom tile id. */
export type DashboardWidgetSlotId = DashboardWidgetId | (string & {});

/**
 * Render-time alias resolver: when a custom tile's title
 * matches a known operational lane (e.g. "Purchases" → purchase_orders),
 * we render the data-bound built-in widget instead of the static "Ask
 * custom" placeholder. This is a belt-and-braces fallback alongside the
 * backend auto-migration in DashboardCustomWidgetListView - protects
 * tenants whose React Query cache hasn't yet re-fetched after the
 * server-side cleanup ran.
 *
 * Keep this list in sync with mizan-backend/dashboard/widget_alias_resolver.py.
 * When the two drift, the backend wins on next GET (it deletes the
 * placeholder and inserts the built-in into the saved order).
 */
const CUSTOM_WIDGET_TITLE_ALIASES: Record<string, DashboardWidgetId> = {
  // purchase_orders
  "purchases": "purchase_orders",
  "purchase": "purchase_orders",
  "purchase order": "purchase_orders",
  "purchase orders": "purchase_orders",
  "po": "purchase_orders",
  "pos": "purchase_orders",
  "procurement": "purchase_orders",
  "procurements": "purchase_orders",
  "vendor request": "purchase_orders",
  "vendor requests": "purchase_orders",
  "supplier order": "purchase_orders",
  "supplier orders": "purchase_orders",
  "achats": "purchase_orders",
  "achat": "purchase_orders",
  "bons de commande": "purchase_orders",
  "bon de commande": "purchase_orders",
  "approvisionnement": "purchase_orders",
  "compras": "purchase_orders",
  "compra": "purchase_orders",
  // human_resources
  "hr": "human_resources",
  "human resources": "human_resources",
  "human resource": "human_resources",
  "ressources humaines": "human_resources",
  "ressource humaine": "human_resources",
  "rh": "human_resources",
  "recursos humanos": "human_resources",
  // finance
  "finance": "finance",
  "finances": "finance",
  "billing": "finance",
  "bills": "finance",
  "invoices": "finance",
  "factures": "finance",
  "facturation": "finance",
  "facturas": "finance",
  "comptabilite": "finance",
  // maintenance
  "maintenance": "maintenance",
  "repairs": "maintenance",
  "repair": "maintenance",
  "entretien": "maintenance",
  "reparations": "maintenance",
  "mantenimiento": "maintenance",
  // urgent_top
  "urgent": "urgent_top",
  "urgents": "urgent_top",
  "urgences": "urgent_top",
  "urgence": "urgent_top",
  "top urgent": "urgent_top",
  "top 5 urgents": "urgent_top",
  // miscellaneous
  "miscellaneous": "miscellaneous",
  "misc": "miscellaneous",
  "other": "miscellaneous",
  "others": "miscellaneous",
  "divers": "miscellaneous",
  // meetings_reminders
  "meetings": "meetings_reminders",
  "meeting": "meetings_reminders",
  "calendar": "meetings_reminders",
  "reminders": "meetings_reminders",
  "reunions": "meetings_reminders",
  "calendrier": "meetings_reminders",
  "rappels": "meetings_reminders",
  // staff_inbox - general inbox (sync with widget_alias_resolver.py)
  "inbox": "staff_inbox",
  "staff inbox": "staff_inbox",
  "staff requests": "staff_inbox",
  "demandes du personnel": "staff_inbox",
  // team_travel - leave / travel / scheduling lane
  "leave request": "team_travel",
  "leave requests": "team_travel",
  "team leave": "team_travel",
  "team leave request": "team_travel",
  "time off": "team_travel",
  "time off request": "team_travel",
  "time off requests": "team_travel",
  "holiday request": "team_travel",
  "holiday requests": "team_travel",
  "team travel": "team_travel",
  "team travelling": "team_travel",
  "team traveling": "team_travel",
  "travel request": "team_travel",
  "travel requests": "team_travel",
  "travelling": "team_travel",
  "traveling": "team_travel",
  "travel": "team_travel",
  "team retreat": "team_travel",
  "team retreats": "team_travel",
  "retreat": "team_travel",
  "retreats": "team_travel",
  // team_medical_service - occupational health lane
  "team medical service": "team_medical_service",
  "team medical services": "team_medical_service",
  "medical service": "team_medical_service",
  "medical services": "team_medical_service",
  "team medical": "team_medical_service",
  "team health service": "team_medical_service",
  "health service": "team_medical_service",
  "occupational health": "team_medical_service",
  // staff_messages
  "staff messages": "staff_messages",
  "whatsapp": "staff_messages",
  // live_attendance (multi-word / "widget" phrasing - matches backend alias)
  "live attendance": "live_attendance",
  "attendance widget": "live_attendance",
  "widget attendance": "live_attendance",
  "who is here": "live_attendance",
  "presence board": "live_attendance",
  // clock_ins
  "clock in": "clock_ins",
  "clock ins": "clock_ins",
  "clock-in": "clock_ins",
  "clocking": "clock_ins",
  "attendance": "clock_ins",
  "pointage": "clock_ins",
  // staff_daily_progress
  "staff progress": "staff_daily_progress",
  "staff daily progress": "staff_daily_progress",
  "daily progress": "staff_daily_progress",
  // incidents
  "incidents": "incidents",
  "incident": "incidents",
  // inventory_delivery
  "inventory": "inventory_delivery",
  "stock": "inventory_delivery",
  "deliveries": "inventory_delivery",
  "delivery": "inventory_delivery",
  "inventaire": "inventory_delivery",
  "magasin": "inventory_delivery",
  // tasks_demands
  "tasks": "tasks_demands",
  "tasks and demands": "tasks_demands",
  "to-do": "tasks_demands",
  "todo": "tasks_demands",
  "todos": "tasks_demands",
  "taches": "tasks_demands",
};

function _normaliseAliasKey(s: string | null | undefined): string {
  if (!s) return "";
  const folded = s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
  return folded.startsWith("the ") ? folded.slice(4) : folded;
}

const _SHORT_ALIAS_OK = new Set(["hr", "rh", "po"]);

function _stripWidgetBoilerplate(s: string): string {
  let key = _normaliseAliasKey(s);
  key = key
    .replace(
      /^(create|add|make|put|show|display|cree|creer|ajoute|ajouter|zid|agrega)\s+(a|an|the|un|une|my|le|la|to|for|pour)?\s*/i,
      "",
    )
    .replace(/\s+widget\s*$/i, "")
    .trim();
  return key;
}

/** Phrase-aware alias lookup - mirrors backend ``resolve_widget_alias``. */
function resolveWidgetAliasFromText(
  ...candidates: (string | null | undefined)[]
): DashboardWidgetId | undefined {
  for (const raw of candidates) {
    if (!raw) continue;
    const keysToTry = [
      _normaliseAliasKey(raw),
      _stripWidgetBoilerplate(raw),
    ].filter((k, i, arr) => k && arr.indexOf(k) === i);
    for (const key of keysToTry) {
      const exact = CUSTOM_WIDGET_TITLE_ALIASES[key];
      if (exact) return exact;
      if (key.endsWith("s")) {
        const singular = CUSTOM_WIDGET_TITLE_ALIASES[key.slice(0, -1)];
        if (singular) return singular;
      }
      const relaxed = key.replace(/[^\w\s]+/gu, " ").replace(/\s+/g, " ");
      const paddedVariants = [` ${key} `, ` ${relaxed} `];
      let bestLen = 0;
      let bestWid: DashboardWidgetId | undefined;
      for (const pad of paddedVariants) {
        for (const [aliasKey, wid] of Object.entries(CUSTOM_WIDGET_TITLE_ALIASES)) {
          if (aliasKey.length < 3 && !_SHORT_ALIAS_OK.has(aliasKey)) continue;
          if (pad.includes(` ${aliasKey} `) && aliasKey.length > bestLen) {
            bestLen = aliasKey.length;
            bestWid = wid;
          }
        }
      }
      if (bestWid) return bestWid;
    }
  }
  return undefined;
}

/**
 * Resolve a custom widget's title (and optional subtitle) to a known
 * data-bound built-in widget id, or undefined if the title is a real
 * shortcut label with no operational equivalent.
 */
export function resolveCustomWidgetAlias(
  def: DashboardCustomWidgetDef,
): DashboardWidgetId | undefined {
  // Always swap placeholder tiles when the title maps to a data-bound
  // lane - even if ensure_link auto-assigned a generic /dashboard/* shortcut.
  return resolveWidgetAliasFromText(def.title, def.subtitle);
}

export type DashboardCustomWidgetDef = {
  id: string;
  slot_id: string;
  title: string;
  subtitle: string;
  link_url: string;
  icon: string;
  category_id?: string | null;
  routing_keywords?: string[];
  created_at?: string | null;
  deadline?: string | null;
  closed_at?: string | null;
  access?: { restricted?: boolean; member_ids?: string[] };
};

export type DashboardManagerCategory = {
  id: string;
  name: string;
  order_index: number;
};

const CUSTOM_WIDGET_ICONS: Record<string, LucideIcon> = {
  sparkles: Sparkles,
  "clipboard-check": ClipboardCheck,
  "list-todo": ListTodo,
  calendar: Calendar,
  users: Users,
  package: Package,
  "shopping-cart": ShoppingCart,
  "file-text": FileText,
  "bar-chart-2": BarChart2,
  "clipboard-list": ClipboardList,
  "hard-hat": HardHat,
  store: Store,
  inbox: Inbox,
  activity: Activity,
  "shield-alert": ShieldAlert,
  clock: Clock,
  heart: Heart,
  "calendar-days": CalendarDays,
  "layout-grid": LayoutGrid,
};

export function parseStoredWidgetOrder(raw: string | null): DashboardWidgetSlotId[] | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { order?: unknown };
    if (!Array.isArray(parsed.order)) return null;
    const out: DashboardWidgetSlotId[] = [];
    const seen = new Set<string>();
    for (const x of parsed.order) {
      if (typeof x !== "string" || seen.has(x)) continue;
      if (!isDashboardWidgetId(x) && !isCustomWidgetSlotId(x)) continue;
      seen.add(x);
      out.push(x);
    }
    // Do not merge DEFAULT_DASHBOARD_WIDGET_ORDER here: the saved list is the user's
    // explicit layout (including removed core cards). Re-adding defaults broke removals.
    const order = out.length ? out : [...DEFAULT_DASHBOARD_WIDGET_ORDER];
    return stripRetiredDashboardWidgets(order);
  } catch {
    return null;
  }
}

export function getActionRoute(actionUrl: string | undefined): string {
  if (!actionUrl) return "/dashboard/attendance";
  if (actionUrl === "/dashboard/staff-scheduling") return "/dashboard/scheduling";
  return actionUrl;
}

type InsightItem = {
  id?: string;
  level?: string;
  action_url?: string;
  summary?: string;
  recommended_action?: string;
};

type TaskDueItem = {
  label?: string;
  status?: string;
};

/** Staffing card with compact default height; expand for OT / late / names. */
function StaffingCoverageCard({
  cardBase,
  cardHeaderBase,
  t,
  attendance,
  isLoading,
  noShowsCount,
  noShowsLabelKey,
  noShowsDescKey,
}: {
  cardBase: string;
  cardHeaderBase: string;
  t: (key: string, options?: Record<string, string | number> | string) => string;
  attendance: Record<string, unknown> | undefined;
  isLoading: boolean;
  noShowsCount: number;
  noShowsLabelKey: string;
  noShowsDescKey: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const late = (attendance?.late_staff_today as unknown[])?.length || 0;
  const otNamesLen = (attendance?.ot_risk_staff as unknown[])?.length || 0;
  const otRisk = Number(attendance?.ot_risk) || 0;
  const hasMore =
    otRisk > 0 ||
    late > 0 ||
    (otNamesLen > 0 && otRisk > 0);

  return (
    <Card className={cardBase}>
      <CardHeader className={`${cardHeaderBase} pb-2 pt-5`}>
        <CardTitle className="text-sm md:text-base font-bold text-slate-900 dark:text-white tracking-tight">
          {t("dashboard.staffing.title")}
        </CardTitle>
        <Users className="w-4 h-4 text-slate-300 dark:text-slate-600" />
      </CardHeader>
      <CardContent className="flex min-h-0 flex-1 flex-col space-y-3 px-5 pb-4 pt-1">
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <div className="text-2xl font-black tracking-tight text-slate-900 dark:text-white md:text-3xl">
              {isLoading ? "…" : (attendance?.shift_gaps as number) || 0}
            </div>
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {t("dashboard.staffing.uncovered")}
            </div>
          </div>
          <div className="text-right">
            <div className="text-2xl font-black tracking-tight text-slate-900 dark:text-white md:text-3xl">
              {isLoading ? "…" : noShowsCount}
            </div>
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {t(noShowsLabelKey)}
            </div>
          </div>
        </div>

        <div className="space-y-2.5 pt-0.5">
          <div className="flex items-start gap-3">
            <AlertCircle
              className={`w-4 h-4 mt-0.5 shrink-0 ${noShowsCount > 0 ? "text-red-500" : "text-slate-300 dark:text-slate-600"
                }`}
            />
            <p className="text-sm text-slate-700 dark:text-slate-300">
              <span className="font-semibold text-slate-900 dark:text-white">
                {isLoading ? "…" : noShowsCount}
              </span>{" "}
              {t(noShowsDescKey)}
            </p>
          </div>
          <div className="flex items-start gap-3">
            <Clock className="w-4 h-4 text-slate-300 dark:text-slate-600 mt-0.5 shrink-0" />
            <p className="text-sm text-slate-700 dark:text-slate-300">
              <span className="font-semibold text-slate-900 dark:text-white">
                {isLoading ? "…" : (attendance?.shift_gaps as number) || 0}
              </span>{" "}
              {t("dashboard.staffing.need_coverage")}
            </p>
          </div>
          {(!hasMore || expanded) && (
            <div className="flex items-start gap-3">
              <TrendingUp
                className={`w-4 h-4 mt-0.5 shrink-0 ${otRisk > 0 ? "text-amber-500" : "text-slate-300 dark:text-slate-600"
                  }`}
              />
              <p className="text-sm text-slate-700 dark:text-slate-300">
                <span className="font-semibold text-slate-900 dark:text-white">
                  {isLoading ? "…" : otRisk}
                </span>{" "}
                {t("dashboard.staffing.ot_risk")}
              </p>
            </div>
          )}
          {expanded && late > 0 && (
            <div className="flex items-start gap-3 border-t border-slate-100 pt-2 dark:border-slate-800">
              <Clock
                className={`w-4 h-4 mt-0.5 shrink-0 ${late > 0 ? "text-amber-500" : "text-slate-300 dark:text-slate-600"
                  }`}
              />
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  {(attendance?.late_staff_today as unknown[]).length} {t("dashboard.staffing.late_staff")}
                </p>
                <ul className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 space-y-0.5">
                  {(attendance?.late_staff_today as { name: string; reason?: string }[]).slice(0, 3).map((m, i: number) => (
                    <li key={i}>
                      {m.name}
                      {m.reason === "missed_clock_in"
                        ? ` ${t("dashboard.staffing.attendance_suffix_no_clock_in")}`
                        : ` ${t("dashboard.staffing.attendance_suffix_late")}`}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
          {expanded && otNamesLen > 0 && otRisk > 0 && (
            <div className="border-t border-slate-100 pt-2 dark:border-slate-800">
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                {(attendance?.ot_risk_staff as { staff_name?: string }[]).slice(0, 3).map((s) => s.staff_name || s).join(", ")}
                {(otNamesLen > 3) && " …"}
              </p>
            </div>
          )}
        </div>

        {hasMore && (
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            className="mt-auto pt-2 text-left text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
          >
            {expanded ? t("common.show_less") : t("common.show_more")}
          </button>
        )}
      </CardContent>
    </Card>
  );
}

function TakeOrdersDashboardCard({
  cardBase,
  cardHeaderBase,
  t,
  navigate,
}: {
  cardBase: string;
  cardHeaderBase: string;
  t: (key: string, options?: Record<string, string | number> | string) => string;
  navigate: NavigateFunction;
}) {
  const { accessToken } = useAuth() as AuthContextType;
  const { data, isLoading } = useQuery({
    queryKey: ["staff-captured-orders", "active", accessToken],
    queryFn: () => api.listStaffCapturedOrders({ active: true }),
    enabled: !!accessToken,
    staleTime: 30_000,
  });
  const count = Array.isArray(data) ? data.length : 0;
  return (
    <Card
      className={`${cardBase} cursor-pointer hover:shadow-md transition-shadow flex flex-col`}
      onClick={() => navigate("/dashboard/take-orders")}
    >
      <CardHeader className={cardHeaderBase}>
        <div className="flex items-center gap-2">
          <ShoppingCart className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
          <CardTitle className="text-sm md:text-base font-bold text-slate-900 dark:text-white tracking-tight">
            {t("dashboard.take_orders.title")}
          </CardTitle>
        </div>
      </CardHeader>
      <CardContent className="flex min-h-0 flex-1 flex-col space-y-3 pt-2 pb-6 px-6">
        <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40 px-3 py-2">
          <div className="text-2xl font-black text-slate-900 dark:text-white">{isLoading ? "…" : count}</div>
          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">{t("dashboard.take_orders.captured_today")}</div>
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            navigate("/dashboard/take-orders");
          }}
          className="mt-auto flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
        >
          {t("dashboard.take_orders.open")}
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </CardContent>
    </Card>
  );
}

function OpsReportsEnterpriseCard({
  cardBase,
  cardHeaderBase,
  t,
  navigate,
}: {
  cardBase: string;
  cardHeaderBase: string;
  t: (key: string, options?: Record<string, string | number> | string) => string;
  navigate: NavigateFunction;
}) {
  const shortcuts = [
    { to: "/dashboard/reports/sales/daily", labelKey: "dashboard.ops_reports.link_sales", Icon: BarChart2 },
    { to: "/dashboard/reports/attendance", labelKey: "dashboard.ops_reports.link_attendance", Icon: Users },
    { to: "/dashboard/reports/inventory", labelKey: "dashboard.ops_reports.link_inventory", Icon: Package },
    { to: "/dashboard/reports/labor-attendance", labelKey: "dashboard.ops_reports.link_labor", Icon: Clock },
  ];
  return (
    <Card
      className={`${cardBase} cursor-pointer hover:shadow-md transition-shadow flex flex-col`}
      onClick={() => navigate("/dashboard/reports")}
    >
      <CardHeader className={cardHeaderBase}>
        <div className="flex items-start gap-3 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/12 text-sky-600 dark:text-sky-400">
            <FileBarChart2 className="w-5 h-5" aria-hidden />
          </div>
          <div className="min-w-0 flex-1">
            <CardTitle className="text-sm md:text-base font-bold text-slate-900 dark:text-white tracking-tight">
              {t("dashboard.ops_reports.title")}
            </CardTitle>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug mt-1">
              {t("dashboard.ops_reports.subtitle")}
            </p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="flex min-h-0 flex-1 flex-col space-y-3 pt-0 pb-6 px-6">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
          {t("dashboard.ops_reports.shortcuts_hint")}
        </p>
        <div className="grid grid-cols-2 gap-2">
          {shortcuts.map(({ to, labelKey, Icon }) => (
            <button
              key={to}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                navigate(to);
              }}
              className="flex items-center gap-2 rounded-lg border border-slate-200/90 bg-white/80 dark:bg-slate-800/50 dark:border-slate-700 px-2.5 py-2 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-sky-300/80 hover:bg-sky-50/50 dark:hover:bg-slate-800 transition-colors"
            >
              <Icon className="h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-sky-400" aria-hidden />
              <span className="truncate">{t(labelKey)}</span>
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            navigate("/dashboard/reports");
          }}
          className="mt-auto flex items-center gap-1 text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
        >
          {t("dashboard.ops_reports.open")}
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </CardContent>
    </Card>
  );
}

/** Lean shape of a single staff request as it lands in the dashboard
 * widget. The full ``StaffRequest`` object has many more fields (audio,
 * comments, voice transcription) - we only need what we render. */
type InboxItem = {
  id: string;
  subject?: string | null;
  description?: string | null;
  category?: string | null;
  priority?: string | null;
  status?: string | null;
  staff_name?: string | null;
  staff_display_name?: string | null;
  created_at?: string | null;
};

/** Compact pill colours per StaffRequest.category. Matches the inbox
 * page's chip palette so the dashboard preview and the full inbox use
 * the same visual vocabulary. */
function inboxCategoryClass(category: string | null | undefined): {
  bg: string;
  text: string;
  border: string;
} {
  const c = String(category || "").toUpperCase();
  switch (c) {
    case "HR":
    case "PAYROLL":
      return {
        bg: "bg-violet-50 dark:bg-violet-950/30",
        text: "text-violet-700 dark:text-violet-300",
        border: "border-violet-200 dark:border-violet-900/50",
      };
    case "FINANCE":
      return {
        bg: "bg-emerald-50 dark:bg-emerald-950/30",
        text: "text-emerald-700 dark:text-emerald-300",
        border: "border-emerald-200 dark:border-emerald-900/50",
      };
    case "MAINTENANCE":
      return {
        bg: "bg-amber-50 dark:bg-amber-950/30",
        text: "text-amber-700 dark:text-amber-300",
        border: "border-amber-200 dark:border-amber-900/50",
      };
    case "DOCUMENT":
      return {
        bg: "bg-sky-50 dark:bg-sky-950/30",
        text: "text-sky-700 dark:text-sky-300",
        border: "border-sky-200 dark:border-sky-900/50",
      };
    case "SCHEDULING":
      return {
        bg: "bg-indigo-50 dark:bg-indigo-950/30",
        text: "text-indigo-700 dark:text-indigo-300",
        border: "border-indigo-200 dark:border-indigo-900/50",
      };
    case "INVENTORY":
      return {
        bg: "bg-orange-50 dark:bg-orange-950/30",
        text: "text-orange-700 dark:text-orange-300",
        border: "border-orange-200 dark:border-orange-900/50",
      };
    case "RESERVATIONS":
      return {
        bg: "bg-pink-50 dark:bg-pink-950/30",
        text: "text-pink-700 dark:text-pink-300",
        border: "border-pink-200 dark:border-pink-900/50",
      };
    case "OPERATIONS":
      return {
        bg: "bg-teal-50 dark:bg-teal-950/30",
        text: "text-teal-700 dark:text-teal-300",
        border: "border-teal-200 dark:border-teal-900/50",
      };
    default:
      return {
        bg: "bg-slate-50 dark:bg-slate-800/40",
        text: "text-slate-600 dark:text-slate-300",
        border: "border-slate-200 dark:border-slate-700",
      };
  }
}

/** Short label for a category chip - lowercase looks calmer in a dense
 * list. We keep "HR" uppercase because everyone reads it that way. */
function inboxCategoryLabel(category: string | null | undefined): string {
  const c = String(category || "").toUpperCase();
  if (!c || c === "OTHER") return "Misc";
  if (c === "HR") return "HR";
  return c.charAt(0) + c.slice(1).toLowerCase();
}

/**
 * Map a StaffRequest.category to the dashboard widget bucket that
 * "owns" it. Used by the Staff Inbox row's drag source to populate
 * ``RowDragPayload.sourceTarget`` so the destination CategoryTasksCard
 * can short-circuit same-bucket drops correctly. Categories that don't
 * have a dedicated widget bucket (INVENTORY, OPERATIONS, RESERVATIONS,
 * SCHEDULING) fall through to ``miscellaneous`` - dropping them on
 * Misc is then a real reclassification (their backend category becomes
 * OTHER), and dropping them on any named lane reclassifies to that
 * lane's category. Keep this in sync with
 * mizan-backend/dashboard/api/tasks_demands._BUCKET_TO_STAFF_REQUEST_CATEGORY.
 */
function _inboxCategoryToBucket(
  category: string | null | undefined,
): import("@/lib/types").CategoryTaskBucket {
  const c = String(category || "").toUpperCase();
  switch (c) {
    case "HR":
    case "DOCUMENT":
    case "PAYROLL":
      return "human_resources";
    case "FINANCE":
      return "finance";
    case "MAINTENANCE":
      return "maintenance";
    case "PURCHASE_ORDER":
      return "purchase_orders";
    case "SCHEDULING":
      return "team_travel";
    case "MEDICAL":
      return "team_medical_service";
    case "OPERATIONS":
      return "operations";
    default:
      // OTHER, INVENTORY, OPERATIONS, RESERVATIONS, null, and anything
      // else fall here. We use ``miscellaneous`` as the synthetic source;
      // same-bucket drop guard short-circuits drops back onto Misc, every
      // other lane is a real reclassification.
      return "miscellaneous";
  }
}

function StaffInboxEnterpriseCard({
  cardBase,
  cardHeaderBase,
  t,
  navigate,
}: {
  cardBase: string;
  cardHeaderBase: string;
  t: (key: string, options?: Record<string, string | number> | string) => string;
  navigate: NavigateFunction;
}) {
  const { accessToken } = useAuth() as AuthContextType;
  // Track which row is currently being dragged out so we can fade it
  // in-place; mirrors the behaviour of CategoryTasksCard rows. Cache
  // invalidation on a successful drop is handled by the destination
  // CategoryTasksCard's ``bucketMutation`` - it already busts every
  // category-tasks query *and* the staff-requests-inbox-widget feed,
  // so the inbox preview refreshes without a duplicate mutation here.
  const [draggingRowId, setDraggingRowId] = useState<string | null>(null);
  // Subscribe to the global drag session so the Staff Inbox dims
  // itself when one of its own rows is being carried - same affordance
  // pattern the category cards use, so the manager's eye knows where
  // the row left from regardless of which widget it came out of.
  const dragSession = useDragSession();

  // Latest actionable inquiries that are not already owned by a named
  // operational lane (HR, Finance, Maintenance, etc.). Payroll/wage asks
  // surface on Human Resources only - not duplicated here.
  const listQuery = useQuery<{ items: InboxItem[]; pending: number; escalated: number }>({
    queryKey: ["staff-requests-inbox-widget", "unlaned", accessToken],
    enabled: !!accessToken,
    refetchInterval: 60_000,
    staleTime: 30_000,
    retry: 2,
    retryDelay: (attempt) => Math.min(1500 * 2 ** attempt, 6000),
    refetchOnMount: "always",
    queryFn: async () => {
      // Pull pending + escalated in two cheap calls. The list endpoint
      // doesn't accept multiple statuses, but pending is by far the
      // common case so we cap escalated at ~5 and merge.
      const fetchPage = async (statusKey: "PENDING" | "ESCALATED") => {
        const qs = new URLSearchParams();
        qs.set("status", statusKey);
        qs.set("exclude_laned", "true");
        qs.set("page_size", "10");
        const r = await fetch(`${API_BASE}/staff/requests/?${qs.toString()}`, {
          headers: {
            Authorization: `Bearer ${accessToken}`,
            Accept: "application/json",
          },
        });
        if (!r.ok) throw new Error(`staff-requests:${statusKey}`);
        const json = await r.json();
        return parseStaffRequestListResponse<InboxItem>(unwrapApiPayload(json));
      };
      const [pendingRows, escalatedRows] = await Promise.all([
        fetchPage("PENDING"),
        fetchPage("ESCALATED"),
      ]);
      const merged = [...escalatedRows, ...pendingRows];
      // Stable sort by created_at desc; items with no timestamp sink.
      merged.sort((a, b) => {
        const ta = a.created_at ? Date.parse(a.created_at) : 0;
        const tb = b.created_at ? Date.parse(b.created_at) : 0;
        return tb - ta;
      });
      const items = merged.slice(0, WIDGET_TASK_PREVIEW_LIMIT);
      return {
        items,
        pending: pendingRows.length,
        escalated: escalatedRows.length,
      };
    },
  });

  const items = listQuery.data?.items ?? [];
  const pendingCount = listQuery.data?.pending ?? 0;
  const escalatedCount = listQuery.data?.escalated ?? 0;
  const inboxTotal = pendingCount + escalatedCount;
  const showInboxMore = inboxTotal > WIDGET_TASK_PREVIEW_LIMIT;
  const isLoading = listQuery.isLoading;
  const isError = listQuery.isError;

  const goInbox = React.useCallback(() => {
    navigate("/dashboard/staff-requests");
  }, [navigate]);

  // True when the row currently being dragged out via the global drag
  // session originated in this very Staff Inbox card. Used to dim the
  // card while the row is in flight (matches CategoryTasksCard's
  // ``isSourceBucket`` affordance) so the manager has a clear "you're
  // moving this row out of the inbox" visual cue.
  const isDragSourceCard =
    dragSession.active && draggingRowId !== null && draggingRowId === dragSession.itemId;

  return (
    <Card
      className={cn(
        cardBase,
        "flex flex-col cursor-pointer transition-all",
        isDragSourceCard && "opacity-70",
      )}
      role="button"
      tabIndex={0}
      onClick={goInbox}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          goInbox();
        }
      }}
    >
      <CardHeader className={cardHeaderBase}>
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-500/12 text-violet-600 dark:text-violet-400">
            <Inbox className="h-4 w-4" aria-hidden />
          </div>
          <CardTitle className="text-sm md:text-base font-bold text-slate-900 dark:text-white tracking-tight truncate">
            {t("dashboard.staff_inbox.title")}
          </CardTitle>
        </div>
        {/* Header right: tiny pending / escalated chips. Mirrors the
            CategoryTasksCard "in progress / done" affordance. */}
        <div className="flex items-center gap-1 shrink-0">
          {pendingCount > 0 ? (
            <span className="inline-flex h-5 items-center gap-1 rounded-full border border-slate-200 bg-card px-2 text-[10px] font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300">
              <span>{t("dashboard.staff_inbox.pending_label")}</span>
              <span className="tabular-nums">{pendingCount}</span>
            </span>
          ) : null}
          {escalatedCount > 0 ? (
            <span className="inline-flex h-5 items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 text-[10px] font-semibold text-amber-700 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
              <span>{t("dashboard.staff_inbox.escalated_label")}</span>
              <span className="tabular-nums">{escalatedCount}</span>
            </span>
          ) : null}
        </div>
      </CardHeader>

      <CardContent className="flex min-h-0 flex-1 flex-col pt-1 pb-3 px-5">
        <div className="flex-1 min-h-0 overflow-y-auto -mx-1 px-1">
          {isLoading ? (
            <div className="py-6 text-center text-sm text-slate-400">
              {t("dashboard.category_tasks.loading")}
            </div>
          ) : isError ? (
            <div className="py-6 flex flex-col items-center gap-2 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {t("dashboard.category_tasks.error")}
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 px-3 text-xs"
                onClick={(e) => {
                  e.stopPropagation();
                  listQuery.refetch();
                }}
              >
                {t("dashboard.category_tasks.retry")}
              </Button>
            </div>
          ) : items.length === 0 ? (
            <div className="py-8 text-center">
              <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800/60 text-slate-400">
                <Inbox className="h-5 w-5" aria-hidden />
              </div>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {t("dashboard.staff_inbox.empty")}
              </p>
            </div>
          ) : (
            <ul className="space-y-1">
              {items.map((it) => {
                const cat = inboxCategoryClass(it.category);
                const subject =
                  (it.subject || it.description || "").trim() ||
                  t("dashboard.staff_inbox.fallback_title");
                const who =
                  (it.staff_display_name || it.staff_name || "").trim();
                const isUrgent = String(it.priority || "").toUpperCase() === "URGENT";
                // Drag wiring: every inbox row is a StaffRequest, which the
                // /api/dashboard/tasks-demands/<uuid>/bucket/ endpoint can
                // reclassify into HR / Finance / Maintenance / Purchase
                // Orders / Misc / Urgent. Terminal rows (already CLOSED /
                // REJECTED) skip drag - moving a closed ticket between
                // widgets would silently revive it. Categories without a
                // dedicated lane fall through to ``miscellaneous`` so the
                // self-drop guard correctly disables the Misc target only.
                const status = String(it.status || "").toUpperCase();
                const isTerminal = status === "CLOSED" || status === "REJECTED";
                const sourceTarget = _inboxCategoryToBucket(it.category);
                const draggable = !isTerminal;
                const isDragging = draggingRowId === it.id;
                const onRowDragStart = (e: React.DragEvent<HTMLLIElement>) => {
                  if (!draggable) return;
                  const payload = {
                    id: it.id,
                    kind: "staff_request" as const,
                    sourceTarget,
                    title: subject,
                  };
                  try {
                    e.dataTransfer.setData(ROW_DRAG_MIME, JSON.stringify(payload));
                    e.dataTransfer.effectAllowed = "move";
                    const ghost = buildDragImage(subject || "Moving…");
                    e.dataTransfer.setDragImage(ghost, 14, 14);
                    window.setTimeout(() => ghost.remove(), 0);
                  } catch {
                    /* Safari/older browsers: keep default drag image */
                  }
                  _publishDragSession({
                    active: true,
                    sourceTarget,
                    title: subject,
                    itemId: it.id,
                  });
                  setDraggingRowId(it.id);
                };
                const onRowDragEnd = () => {
                  _publishDragSession(_emptyDragSession);
                  setDraggingRowId(null);
                };
                return (
                  <li
                    key={it.id}
                    className={cn(
                      "flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-all cursor-pointer",
                      // Subtle "you can grab me" affordance - matches the
                      // CategoryTasksCard row treatment so DnD feels the
                      // same wherever items live.
                      draggable && "cursor-grab active:cursor-grabbing",
                      // Source-row ghost while dragging: stronger fade,
                      // dashed emerald outline + italic so the manager
                      // can clearly see which row is in flight.
                      isDragging &&
                      "opacity-35 border border-dashed border-emerald-400/70 bg-emerald-50/40 dark:bg-emerald-950/20 italic",
                    )}
                    draggable={draggable}
                    onClick={(e) => {
                      e.stopPropagation();
                      navigate(`/dashboard/staff-requests/${it.id}`);
                    }}
                    onDragStart={onRowDragStart}
                    onDragEnd={onRowDragEnd}
                    aria-grabbed={isDragging || undefined}
                    aria-label={
                      draggable
                        ? t("dashboard.category_tasks.row_draggable_aria").replace(
                          "{title}",
                          subject,
                        )
                        : undefined
                    }
                  >
                    <div className="min-w-0 flex-1">
                      <div
                        className="truncate text-[13px] font-medium text-slate-900 dark:text-white"
                        title={subject}
                      >
                        {subject}
                      </div>
                      {who ? (
                        <div className="truncate text-[10.5px] text-slate-500 dark:text-slate-400">
                          {who}
                        </div>
                      ) : null}
                    </div>
                    <span
                      className={cn(
                        "shrink-0 inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                        cat.bg,
                        cat.text,
                        cat.border,
                      )}
                      title={String(it.category || "OTHER")}
                    >
                      {inboxCategoryLabel(it.category)}
                    </span>
                    {isUrgent ? (
                      <span
                        className="shrink-0 inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300"
                        aria-label={t("dashboard.category_tasks.pill_urgent")}
                      >
                        <span className="inline-block h-1.5 w-1.5 rounded-full bg-red-500" />
                        {t("dashboard.category_tasks.pill_urgent")}
                      </span>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Footer "More" when inbox has more than the preview limit. */}
        {showInboxMore ? (
          <WidgetTasksMoreFooter
            visible
            t={t}
            onClick={(e) => {
              e.stopPropagation();
              goInbox();
            }}
          />
        ) : null}
      </CardContent>
    </Card>
  );
}

function ReservationsDashboardCard({
  cardBase,
  cardHeaderBase,
  t,
  navigate,
  hasRole,
}: {
  cardBase: string;
  cardHeaderBase: string;
  t: (key: string, options?: Record<string, string | number>) => string;
  navigate: NavigateFunction;
  hasRole: (roles: string[]) => boolean;
}) {
  const { accessToken } = useAuth() as AuthContextType;
  const startDate = format(new Date(), "yyyy-MM-dd");
  const endDate = format(addDays(new Date(), 14), "yyyy-MM-dd");
  const canQuery = !!accessToken && hasRole(["SUPER_ADMIN", "ADMIN", "MANAGER"]);
  const { data, isLoading, isError } = useQuery({
    queryKey: ["eatnow-reservations", "dashboard", accessToken, startDate, endDate],
    queryFn: () => api.getEatNowReservations(accessToken!, startDate, endDate),
    enabled: canQuery,
    staleTime: 60_000,
    retry: false,
  });
  const rows = data?.reservations ?? [];
  const preview = rows.slice(0, WIDGET_TASK_PREVIEW_LIMIT);
  const showReservationsMore = rows.length > WIDGET_TASK_PREVIEW_LIMIT;

  return (
    <Card
      className={`${cardBase} cursor-pointer hover:shadow-md transition-shadow flex flex-col`}
      onClick={() => navigate("/dashboard/reservations")}
    >
      <CardHeader className={cardHeaderBase}>
        <div className="flex items-center gap-2 min-w-0">
          <CalendarDays className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
          <CardTitle className="text-sm md:text-base font-bold text-slate-900 dark:text-white tracking-tight truncate">
            {t("dashboard.reservations.title")}
          </CardTitle>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <Badge variant="outline" className="text-slate-500 border-none px-0 text-[10px] font-bold h-4">
            {isLoading ? "…" : isError ? "-" : rows.length}
          </Badge>
          <ArrowRight className="w-4 h-4 text-slate-400" />
        </div>
      </CardHeader>
      <CardContent className="flex min-h-0 flex-1 flex-col space-y-3 pt-2 pb-6 px-6">
        {!canQuery ? (
          <p className="text-sm text-slate-600 dark:text-slate-400">{t("dashboard.reservations.role_only")}</p>
        ) : isLoading ? (
          <div className="text-sm text-slate-400">{t("dashboard.reservations.loading")}</div>
        ) : isError ? (
          <p className="text-sm text-slate-600 dark:text-slate-400">{t("dashboard.reservations.connect_settings")}</p>
        ) : preview.length === 0 ? (
          <p className="text-sm text-slate-600 dark:text-slate-400">{t("dashboard.reservations.empty_range")}</p>
        ) : (
          <>
            <ul className="space-y-2 min-w-0 max-h-[220px] overflow-y-auto pr-0.5">
              {preview.map((r) => (
                <li
                  key={r.id || `${r.start_time}-${r.guest_name}`}
                  className="rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40 px-2.5 py-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white truncate min-w-0">
                      {r.guest_name || "-"}
                    </span>
                    {r.status ? (
                      <Badge variant="secondary" className="shrink-0 text-[10px] font-normal max-w-[7rem] truncate">
                        {String(r.status)}
                      </Badge>
                    ) : null}
                  </div>
                  <div className="mt-0.5 flex flex-wrap gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="truncate">{r.start_time ? String(r.start_time) : "-"}</span>
                    {r.covers != null ? (
                      <span>
                        {t("dashboard.reservations.covers")} {r.covers}
                      </span>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
            {rows.length > preview.length ? (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {t("dashboard.reservations.more_count", { count: rows.length - preview.length })}
              </p>
            ) : null}
          </>
        )}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            navigate("/dashboard/reservations");
          }}
          className="mt-auto flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
        >
          {t("dashboard.reservations.view_all")}
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </CardContent>
    </Card>
  );
}

/* -----------------------------------------------------------------------
 * Tasks & Demands widget
 *
 * Inbox-style list of the most important tasks for today, bucketed into
 * Pending / In progress / Completed tabs. Each row shows the provenance
 * (WhatsApp group, email sender, system, …) above the title, the AI
 * summary as a tinted subline, the assignee avatar + name, a colored
 * status pill, and a row menu that lets the manager flip status in one
 * click. Data comes from GET /api/dashboard/tasks-demands/ (our new
 * lightweight endpoint) and writes go through PATCH …/<id>/status/.
 * ---------------------------------------------------------------------*/

type TasksDemandsTab = "pending" | "in_progress" | "completed";

function sourceIcon(src: DashboardTaskDemandItem["source"]): LucideIcon {
  switch (src) {
    case "WHATSAPP":
      return MessageSquare;
    case "EMAIL":
      return Mail;
    case "AGENT":
      return Cog;
    case "SYSTEM":
      return Cog;
    default:
      return CircleDot;
  }
}

function sourcePrefix(src: DashboardTaskDemandItem["source"]): string {
  switch (src) {
    case "WHATSAPP":
      return "WA";
    case "EMAIL":
      return "Email";
    case "AGENT":
      return "System";
    case "SYSTEM":
      return "System";
    default:
      return "Task";
  }
}

/**
 * Visual definition for one row's status pill - colors + i18n label key.
 * Centralised here so every widget uses the same vocabulary and no row
 * is missing a status indicator.
 */
type PillVisual = { dot: string; text: string; bg: string; label: string };

/** Granular pill descriptors keyed by ``DashboardTaskPillStatus``. */
const PILL_VISUALS: Partial<Record<NonNullable<DashboardTaskDemandItem["pill_status"]>, PillVisual>> = {
  // Final-state buckets first (cool / muted) so they read as "done".
  DONE: {
    dot: "bg-emerald-500",
    text: "text-emerald-700 dark:text-emerald-300",
    bg: "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/50",
    label: "done",
  },
  PAID: {
    dot: "bg-emerald-500",
    text: "text-emerald-700 dark:text-emerald-300",
    bg: "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/50",
    label: "paid",
  },
  CANCELLED: {
    dot: "bg-slate-400",
    text: "text-slate-600 dark:text-slate-400",
    bg: "bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700",
    label: "cancelled",
  },
  VOIDED: {
    dot: "bg-slate-400",
    text: "text-slate-600 dark:text-slate-400",
    bg: "bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700",
    label: "voided",
  },
  // Active / progress states.
  IN_PROGRESS: {
    dot: "bg-sky-500",
    text: "text-sky-700 dark:text-sky-300",
    bg: "bg-sky-50 dark:bg-sky-950/30 border-sky-200 dark:border-sky-900/50",
    label: "in_progress",
  },
  ASSIGNED: {
    dot: "bg-indigo-500",
    text: "text-indigo-700 dark:text-indigo-300",
    bg: "bg-indigo-50 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-900/50",
    label: "assigned",
  },
  // Holding patterns - manager has touched the row but it's not moving on its own.
  WAITING_ON: {
    dot: "bg-violet-500",
    text: "text-violet-700 dark:text-violet-300",
    bg: "bg-violet-50 dark:bg-violet-950/30 border-violet-200 dark:border-violet-900/50",
    label: "waiting_on",
  },
  ESCALATED: {
    dot: "bg-orange-500",
    text: "text-orange-700 dark:text-orange-300",
    bg: "bg-orange-50 dark:bg-orange-950/30 border-orange-200 dark:border-orange-900/50",
    label: "escalated",
  },
  // Time-pressure / "needs eyes" states (warm hues).
  OVERDUE: {
    dot: "bg-red-500",
    text: "text-red-700 dark:text-red-300",
    bg: "bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900/50",
    label: "overdue",
  },
  DUE_SOON: {
    dot: "bg-amber-500",
    text: "text-amber-700 dark:text-amber-300",
    bg: "bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/50",
    label: "due_soon",
  },
  // Default lanes.
  NEW: {
    dot: "bg-cyan-500",
    text: "text-cyan-700 dark:text-cyan-300",
    bg: "bg-cyan-50 dark:bg-cyan-950/30 border-cyan-200 dark:border-cyan-900/50",
    label: "new",
  },
  PENDING: {
    dot: "bg-amber-500",
    text: "text-amber-700 dark:text-amber-300",
    bg: "bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/50",
    label: "pending",
  },
  OPEN: {
    dot: "bg-amber-500",
    text: "text-amber-700 dark:text-amber-300",
    bg: "bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/50",
    label: "open",
  },
  DRAFT: {
    dot: "bg-slate-400",
    text: "text-slate-600 dark:text-slate-400",
    bg: "bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700",
    label: "draft",
  },
};

/**
 * Resolve the visual pill for a row. Prefers the granular ``pill_status``
 * the backend now emits, but falls back to the coarse ``status`` field
 * (and finally a priority-aware default) so older API responses still
 * render a status - every row should ALWAYS show a status pill, never a
 * blank space.
 */
function statusPillClass(
  status: DashboardTaskDemandItem["status"],
  priority: DashboardTaskDemandItem["priority"],
  pillStatus?: DashboardTaskDemandItem["pill_status"],
): PillVisual {
  if (pillStatus && PILL_VISUALS[pillStatus]) return PILL_VISUALS[pillStatus];
  if (status === "COMPLETED") return PILL_VISUALS.DONE;
  if (status === "IN_PROGRESS") return PILL_VISUALS.IN_PROGRESS;
  if (status === "ACCEPTED") return PILL_VISUALS.ASSIGNED;
  if (status === "UNABLE_TO_COMPLETE") return PILL_VISUALS.ESCALATED;
  if (status === "CANCELLED") return PILL_VISUALS.CANCELLED;
  if (priority === "URGENT") return PILL_VISUALS.OVERDUE;
  return PILL_VISUALS.PENDING;
}

/** Max task rows shown inside a dashboard widget before "More". */
const WIDGET_TASK_PREVIEW_LIMIT = 5;

function taskDemandStatusLabel(
  pill: PillVisual,
  t: (key: string, opts?: Record<string, string | number>) => string,
): string {
  const tasksKey = `dashboard.tasks_demands.status_${pill.label}`;
  const categoryKey = `dashboard.category_tasks.pill_${pill.label}`;
  const fromTasks = t(tasksKey);
  if (fromTasks !== tasksKey) return fromTasks;
  const fromCategory = t(categoryKey);
  if (fromCategory !== categoryKey) return fromCategory;
  return pill.label.replace(/_/g, " ");
}

function WidgetTasksMoreFooter({
  visible,
  onClick,
  t,
  className,
  expanded,
  hiddenCount,
}: {
  visible: boolean;
  onClick: (e: React.MouseEvent) => void;
  t: (key: string, options?: Record<string, string | number> | string) => string;
  className?: string;
  expanded?: boolean;
  /** Rows not shown yet; rendered as "+N" next to "More" while collapsed. */
  hiddenCount?: number;
}) {
  if (!visible) return null;
  const label = expanded ? t("dashboard.category_tasks.less") : t("dashboard.category_tasks.more");
  const Chevron = expanded ? ChevronUp : ChevronDown;
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "mt-1 flex w-full items-center justify-center gap-1 rounded-md py-1 text-[11px] font-medium transition-colors",
        "text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200",
        className,
      )}
      aria-label={label}
      aria-expanded={expanded === undefined ? undefined : expanded}
    >
      {label}
      {!expanded && hiddenCount && hiddenCount > 0 ? (
        <span className="tabular-nums text-muted-foreground">+{hiddenCount}</span>
      ) : null}
      <Chevron className="h-3.5 w-3.5" aria-hidden />
    </button>
  );
}

type WidgetTasksTabDef = { id: string; label: string; count: number };

/** Shared Pending / In progress / Completed switcher for task widgets. */
function WidgetTasksTabBar({
  tabs,
  activeId,
  onSelect,
}: {
  tabs: WidgetTasksTabDef[];
  activeId: string;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="flex items-center gap-1 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 p-0.5 mb-3">
      {tabs.map((tb) => {
        const active = activeId === tb.id;
        return (
          <button
            key={tb.id}
            type="button"
            onClick={() => onSelect(tb.id)}
            className={cn(
              "flex-1 flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-[11px] font-semibold transition-colors",
              active
                ? "bg-card text-slate-900 dark:text-white shadow-sm"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200",
            )}
          >
            <span className="truncate">{tb.label}</span>
            <span
              className={cn(
                "inline-flex h-4 min-w-[1rem] items-center justify-center rounded-full px-1 text-[9px] font-bold tabular-nums",
                active
                  ? "bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                  : "bg-slate-200/70 text-slate-600 dark:bg-slate-700/60 dark:text-slate-300",
              )}
            >
              {tb.count}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function widgetTaskAssigneeAvatar(
  assignee: DashboardTaskDemandItem["assignee"],
  unassignedLabel: string,
): React.ReactNode {
  if (assignee?.initials) {
    return (
      <div
        className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-fuchsia-500 text-[10px] font-bold text-white"
        aria-label={assignee.name}
        title={assignee.name}
      >
        {assignee.initials.slice(0, 2)}
      </div>
    );
  }
  return (
    <div
      className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-400"
      title={unassignedLabel}
    >
      ?
    </div>
  );
}

const WIDGET_TASK_EXPANDED_LIMIT = 25;

function TasksDemandsCard({
  cardBase,
  cardHeaderBase,
  t,
  navigate,
}: {
  cardBase: string;
  cardHeaderBase: string;
  t: (key: string, options?: Record<string, string | number> | string) => string;
  navigate: NavigateFunction;
}) {
  const qc = useQueryClient();
  const [tab, setTab] = useState<TasksDemandsTab>("pending");
  const [draggingRowId, setDraggingRowId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  const { data, isLoading, isError, error, refetch, isFetching } =
    useQuery<DashboardTasksDemandsResponse>({
      queryKey: expanded
        ? ["dashboard", "tasks-demands", 5, "expanded"]
        : ["dashboard", "tasks-demands", 5],
      queryFn: () => api.getDashboardTasksDemands(
        expanded ? WIDGET_TASK_EXPANDED_LIMIT : WIDGET_TASK_PREVIEW_LIMIT,
      ),
      placeholderData: (previous) => previous,
      // Dashboard widget - bounded cost. 60 s refetch matches the other
      // operational cards, with staleTime so tab switches don't re-fetch.
      refetchInterval: 60_000,
      staleTime: 30_000,
      // The global QueryClient default is `retry: 1` which, if the first
      // load hits a transient 401/500 (e.g. backend mid-migration), can
      // leave the widget stuck in the error state for up to 60 s until
      // the next refetchInterval tick. A small backoff-capped retry
      // budget lets the widget recover in seconds without hammering.
      retry: 3,
      retryDelay: (attempt) => Math.min(1500 * 2 ** attempt, 8000),
      // Always re-run when the card remounts (e.g. after navigation), so
      // the user doesn't have to wait for the poll interval.
      refetchOnMount: "always",
    });

  const mutation = useMutation({
    mutationFn: ({
      id,
      nextStatus,
    }: {
      id: string;
      nextStatus: DashboardTaskDemandItem["status"];
    }) => api.updateDashboardTaskStatus(id, nextStatus),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["dashboard", "tasks-demands", 5] });
      qc.invalidateQueries({ queryKey: ["dashboard", "operations-live"] });
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : "Failed to update task";
      toast.error(msg);
    },
  });

  const bucketMutation = useMutation({
    mutationFn: ({
      id,
      target,
      column,
    }: {
      id: string;
      target: import("@/lib/types").WidgetDropTarget | string;
      column: TasksDemandsTab;
      title?: string;
    }) => api.updateDashboardTaskBucket(id, target, column),
    onSuccess: (_data, variables) => {
      invalidateWidgetTaskQueries(qc);
      toast.success(
        (t("dashboard.category_tasks.bucket_move_success") || 'Moved "{title}" to its new widget.').replace(
          "{title}",
          variables.title || "Task",
        ),
      );
    },
    onError: (err: unknown) => {
      const msg =
        err instanceof Error
          ? err.message
          : t("dashboard.category_tasks.bucket_move_error");
      toast.error(msg);
    },
  });

  const dropZone = useWidgetDropZone(
    "tasks_demands",
    (payload) => {
      const check = canAcceptBucketDrop(payload, "tasks_demands", t);
      if (!check.ok) {
        toast.error(check.message);
        return;
      }
      bucketMutation.mutate({
        id: payload.id,
        target: "tasks_demands",
        column: tab,
        title: payload.title,
      });
    },
    { isPending: bucketMutation.isPending },
  );

  // Reassign target - set when the manager clicks "Reassign" in the
  // row dropdown. Holds the row's id + display title + (if present)
  // the request category so the escalate modal can highlight the
  // right department tag chips. ``null`` means the modal is closed.
  const [reassignTarget, setReassignTarget] = useState<{
    id: string;
    title: string;
    category?: string;
  } | null>(null);

  const reassignMutation = useMutation({
    mutationFn: ({
      id,
      assigneeId,
    }: {
      id: string;
      assigneeId: string;
    }) => api.updateDashboardTaskAssignee(id, assigneeId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["dashboard", "tasks-demands", 5] });
      // Category-bucketed widgets surface the same rows by category
      // and need to redraw the assignee chip after a reassign - bust
      // them all via predicate match on the queryKey shape.
      qc.invalidateQueries({
        predicate: (q) =>
          Array.isArray(q.queryKey) &&
          q.queryKey[0] === "dashboard" &&
          q.queryKey[1] === "category-tasks",
      });
      qc.invalidateQueries({ queryKey: ["dashboard", "summary"] });
      toast.success(
        t("dashboard.tasks_demands.reassign_success") ||
        "Task reassigned.",
      );
      setReassignTarget(null);
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : "Failed to reassign";
      toast.error(msg);
    },
  });

  const counts = data?.counts ?? { pending: 0, in_progress: 0, completed: 0 };
  const donePct = percentDone(counts);
  const rows: DashboardTaskDemandItem[] = useMemo(() => {
    if (!data) return [];
    if (tab === "pending") return sortByAttention(data.pending);
    if (tab === "in_progress") return sortByAttention(data.in_progress);
    return data.completed;
  }, [data, tab]);
  const attentionItem =
    tab === "completed"
      ? null
      : topAttentionItem([...(data?.pending ?? []), ...(data?.in_progress ?? [])]);

  const activeTabCount =
    tab === "pending"
      ? counts.pending
      : tab === "in_progress"
        ? counts.in_progress
        : counts.completed;
  const previewRows = expanded ? rows : rows.slice(0, WIDGET_TASK_PREVIEW_LIMIT);
  const showMoreLink =
    activeTabCount > WIDGET_TASK_PREVIEW_LIMIT || rows.length > WIDGET_TASK_PREVIEW_LIMIT;

  const tabs: { id: TasksDemandsTab; labelKey: string; count: number }[] = [
    { id: "pending", labelKey: "dashboard.tasks_demands.tab_pending", count: counts.pending },
    {
      id: "in_progress",
      labelKey: "dashboard.tasks_demands.tab_in_progress",
      count: counts.in_progress,
    },
    {
      id: "completed",
      labelKey: "dashboard.tasks_demands.tab_completed",
      count: counts.completed,
    },
  ];

  return (
    <Card
      className={cn(`${cardBase} flex flex-col transition-all relative`, dropZone.cardClassName)}
      {...dropZone.dropHandlers}
      aria-dropeffect={dropZone.isDropTarget ? "move" : undefined}
    >
      <WidgetDropCaptureOverlay
        active={dropZone.isValidDropTarget || dropZone.isDropTarget}
        dropHandlers={dropZone.dropHandlers}
      />
      {dropZone.isDropTarget ? (
        <div
          className="pointer-events-none absolute left-1/2 -top-3 -translate-x-1/2 z-10 flex items-center gap-1.5 rounded-full bg-primary px-3 py-1 text-[11px] font-semibold text-white shadow-lg animate-in fade-in slide-in-from-top-1 duration-150"
          aria-hidden
        >
          <span>↓</span>
          <span>
            {(t("dashboard.category_tasks.drop_here_hint") || "Drop to move to {bucket}").replace(
              "{bucket}",
              t("dashboard.tasks_demands.title"),
            )}
          </span>
        </div>
      ) : null}
      <CardHeader className={cn(cardHeaderBase, "!flex-col !items-stretch gap-2 !space-y-0")}>
        <div className="flex w-full min-w-0 items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-500/12 text-indigo-600 dark:text-indigo-400">
              <ListTodo className="h-4 w-4" aria-hidden />
            </div>
            <CardTitle className="text-sm md:text-base font-bold text-slate-900 dark:text-white tracking-tight truncate">
              {t("dashboard.tasks_demands.title")}
            </CardTitle>
          </div>
          <WidgetPercentChip pct={donePct} />
        </div>
        <div className="flex justify-end">
          <Badge
            variant="outline"
            className="border-rose-200 bg-rose-50 text-rose-600 dark:bg-rose-950/30 dark:text-rose-300 dark:border-rose-900/60 text-[10px] font-semibold px-2 h-5"
          >
            {t("dashboard.tasks_demands.priority_badge")}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="flex min-h-0 flex-1 flex-col pt-1 pb-4 px-5">
        <WidgetTasksTabBar
          activeId={tab}
          onSelect={(id) => setTab(id as TasksDemandsTab)}
          tabs={tabs.map((tb) => ({ id: tb.id, count: tb.count, label: t(tb.labelKey) }))}
        />
        <ManagerAttentionCallout
          item={attentionItem}
          label={t("dashboard.widget.needs_attention", { defaultValue: "Needs attention:" })}
        />

        {/* Rows */}
        <div className="flex-1 min-h-0 overflow-y-auto -mx-1 px-1">
          {isLoading ? (
            <div className="py-6 text-center text-sm text-slate-400">
              {t("dashboard.tasks_demands.loading")}
            </div>
          ) : isError ? (
            <div className="py-6 flex flex-col items-center gap-2 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {t("dashboard.tasks_demands.error")}
              </p>
              {/* Surfaces the actual failure (e.g. "Request failed (500)")
                  so ops can tell a mid-deploy blip apart from a real bug
                  without opening DevTools. */}
              {error instanceof Error && error.message ? (
                <p className="text-[11px] text-slate-400 dark:text-slate-500 font-mono truncate max-w-full px-2">
                  {error.message}
                </p>
              ) : null}
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 px-3 text-xs"
                onClick={() => refetch()}
                disabled={isFetching}
              >
                {t("dashboard.tasks_demands.retry")}
              </Button>
            </div>
          ) : rows.length === 0 ? (
            <div className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
              {t(`dashboard.tasks_demands.empty_${tab}`)}
            </div>
          ) : (
            <ul className={cn("divide-y divide-slate-100 dark:divide-slate-800/80", expanded && "max-h-[420px] overflow-y-auto pr-1")}>
              {previewRows.map((row) => {
                const pill = statusPillClass(row.status, row.priority, row.pill_status);
                const SrcIcon = sourceIcon(row.source);
                // Hide the source chip for generic SYSTEM-sourced rows
                // (e.g. anything coming from the Scheduling kanban). The
                // "Scheduling" label adds noise without giving the manager
                // actionable context; WA / Email / system rows still show
                // their provenance because that's where triage matters.
                const showSource =
                  Boolean(row.created_by?.name) ||
                  (row.source !== "SYSTEM" &&
                    Boolean(row.source_label?.trim() || sourcePrefix(row.source)));
                const srcLabel = [
                  row.created_by?.name,
                  row.source_label?.trim() || sourcePrefix(row.source),
                ]
                  .filter(Boolean)
                  .join(" · ");
                const assigneeLabel = row.assignee?.name?.trim()
                  ? row.assignee.name.split(" ")[0]
                  : t("dashboard.tasks_demands.unassigned");
                const showUrgentBadge =
                  row.priority === "URGENT" &&
                  row.pill_status !== "OVERDUE" &&
                  row.pill_status !== "DUE_SOON" &&
                  row.status !== "COMPLETED" &&
                  row.status !== "CANCELLED";
                const rowDraggable = isDashboardTaskDraggable(row);
                const dragHandlers = bindTaskRowDragHandlers({
                  item: row,
                  sourceTarget: "tasks_demands",
                  draggable: rowDraggable,
                  onDragStateChange: setDraggingRowId,
                });
                const isDragging = draggingRowId === row.id;
                return (
                  <li
                    key={row.id}
                    onClick={() => navigate(tasksDemandsDetailHref(row))}
                    className={cn(
                      "group rounded-md px-1 py-1.5 first:pt-0 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors cursor-pointer",
                      rowDraggable && "cursor-grab active:cursor-grabbing",
                      isDragging && "opacity-35 border border-dashed border-emerald-400/70",
                    )}
                    {...dragHandlers}
                  >
                    <div className="flex items-start gap-2 min-w-0">
                      <div className="shrink-0 pt-0.5">
                        {widgetTaskAssigneeAvatar(
                          row.assignee,
                          t("dashboard.tasks_demands.unassigned"),
                        )}
                      </div>

                      {/* Body */}
                      <div className="min-w-0 flex-1 space-y-0.5">
                        {showSource ? (
                          <div className="flex items-center gap-1 text-[9px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                            <SrcIcon className="h-3 w-3 shrink-0" aria-hidden />
                            <span className="truncate">{srcLabel}</span>
                          </div>
                        ) : null}
                        <p
                          className="w-full truncate text-[13px] font-semibold leading-tight text-slate-900 dark:text-white"
                          title={row.title}
                        >
                          {row.title}
                        </p>
                        {row.ai_summary || row.description ? (
                          <div className="truncate text-[10px] leading-snug text-emerald-600 dark:text-emerald-400">
                            {t("dashboard.tasks_demands.ai_prefix")}{" "}
                            {row.ai_summary || row.description}
                          </div>
                        ) : null}
                        <div
                          className="flex min-h-[1.25rem] items-center justify-between gap-2 pt-0.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <p className="min-w-0 flex-1 truncate text-[10px] text-slate-500 dark:text-slate-400">
                            {assigneeLabel}
                          </p>
                          <div className="flex shrink-0 items-center gap-0.5">
                            {showUrgentBadge ? (
                              <span className="inline-flex items-center rounded-sm border border-red-200 bg-red-50 px-1 py-px text-[8px] font-bold uppercase tracking-wider text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
                                {t("dashboard.category_tasks.priority_urgent_short")}
                              </span>
                            ) : null}
                            {/* Status pill (right-aligned, mirrors row-level
                          hierarchy - status is the primary signal now) */}
                            <span
                              className={cn(
                                "inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[9px] font-semibold whitespace-nowrap",
                                pill.bg,
                                pill.text,
                              )}
                            >
                              <span
                                className={cn("h-1.5 w-1.5 shrink-0 rounded-full", pill.dot)}
                                aria-hidden
                              />
                              <span className="max-w-[4.5rem] truncate">
                                {taskDemandStatusLabel(pill, t)}
                              </span>
                            </span>

                            {/* Action menu */}
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <button
                                  type="button"
                                  className="shrink-0 inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors opacity-0 group-hover:opacity-100 focus:opacity-100"
                                  aria-label={t("dashboard.tasks_demands.row_actions")}
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <MoreHorizontal className="h-4 w-4" aria-hidden />
                                </button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-44">
                                {row.status !== "PENDING" && (
                                  <DropdownMenuItem
                                    onClick={() =>
                                      mutation.mutate({
                                        id: row.id,
                                        nextStatus: "PENDING",
                                      })
                                    }
                                  >
                                    {t("dashboard.tasks_demands.mark_pending")}
                                  </DropdownMenuItem>
                                )}
                                {row.status !== "IN_PROGRESS" && (
                                  <DropdownMenuItem
                                    onClick={() =>
                                      mutation.mutate({
                                        id: row.id,
                                        nextStatus: "IN_PROGRESS",
                                      })
                                    }
                                  >
                                    {t("dashboard.tasks_demands.mark_in_progress")}
                                  </DropdownMenuItem>
                                )}
                                {row.status !== "ACCEPTED" && (
                                  <DropdownMenuItem
                                    onClick={() =>
                                      mutation.mutate({
                                        id: row.id,
                                        nextStatus: "ACCEPTED",
                                      })
                                    }
                                  >
                                    {t("dashboard.tasks_demands.mark_accepted", {
                                      defaultValue: "Mark accepted",
                                    })}
                                  </DropdownMenuItem>
                                )}
                                {row.status !== "COMPLETED" && (
                                  <DropdownMenuItem
                                    onClick={() =>
                                      mutation.mutate({
                                        id: row.id,
                                        nextStatus: "COMPLETED",
                                      })
                                    }
                                  >
                                    {t("dashboard.tasks_demands.mark_completed")}
                                  </DropdownMenuItem>
                                )}
                                {row.status !== "UNABLE_TO_COMPLETE" && (
                                  <DropdownMenuItem
                                    onClick={() =>
                                      mutation.mutate({
                                        id: row.id,
                                        nextStatus: "UNABLE_TO_COMPLETE",
                                      })
                                    }
                                  >
                                    {t("dashboard.tasks_demands.mark_unable", {
                                      defaultValue: "Mark unable to complete",
                                    })}
                                  </DropdownMenuItem>
                                )}
                                <DropdownMenuSeparator />
                                {/* Reassign - opens the same picker the
                              staff inbox uses so the manager can
                              hand the row off to anyone in the
                              tenant. We pass the row's id + title
                              + category so the modal can pre-rank
                              the department tags relevant to it
                              (e.g. PURCHASE_ORDER → PURCHASES). */}
                                <DropdownMenuItem
                                  onClick={() =>
                                    setReassignTarget({
                                      id: row.id,
                                      title: row.title,
                                      category: (row as { category?: string })
                                        .category,
                                    })
                                  }
                                >
                                  {t("dashboard.tasks_demands.reassign")}
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => navigate(tasksDemandsDetailHref(row))}
                                >
                                  {t("dashboard.tasks_demands.open_board")}
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {showMoreLink ? (
          <WidgetTasksMoreFooter
            visible
            t={t}
            expanded={expanded}
            hiddenCount={Math.max(0, activeTabCount - previewRows.length)}
            className="mt-2 self-start w-auto px-2"
            onClick={(e) => {
              e.stopPropagation();
              setExpanded((v) => !v);
            }}
          />
        ) : null}
      </CardContent>

      {/* Reassign picker - same modal the staff inbox uses, opened
          when the manager picks "Reassign" from a row's action
          menu. Mounted at the card level so it survives the row
          re-rendering after the mutation invalidates the query. */}
      <EscalateStaffRequestModal
        mode="reassign"
        open={reassignTarget !== null}
        onOpenChange={(o) => {
          if (!o) setReassignTarget(null);
        }}
        isPending={reassignMutation.isPending}
        category={reassignTarget?.category}
        onConfirm={(assigneeId) => {
          if (!reassignTarget) return;
          reassignMutation.mutate({ id: reassignTarget.id, assigneeId });
        }}
      />
    </Card>
  );
}


// --------------------------------------------------------------------------
// Meetings & Reminders - pulls upcoming events from this user's Google
// Calendar. Design mirrors the Tasks & Demands card: row-per-item with a
// right-aligned status pill, a "+" affordance via the per-row action menu,
// and a footer link that opens the full calendar in a new tab. When the
// calendar isn't connected we show a single CTA to finish onboarding.
// --------------------------------------------------------------------------

function pillClassForMeetingStatus(status: MeetingReminderItem["status"]) {
  switch (status) {
    case "URGENT":
      return {
        dot: "bg-rose-500",
        bg: "bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/50",
        text: "text-rose-700 dark:text-rose-300",
        labelKey: "dashboard.meetings_reminders.status_urgent",
      } as const;
    case "DONE":
      return {
        dot: "bg-emerald-500",
        bg: "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/50",
        text: "text-emerald-700 dark:text-emerald-300",
        labelKey: "dashboard.meetings_reminders.status_done",
      } as const;
    default:
      return {
        dot: "bg-amber-500",
        bg: "bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/50",
        text: "text-amber-700 dark:text-amber-300",
        labelKey: "dashboard.meetings_reminders.status_upcoming",
      } as const;
  }
}

function formatLastSyncLabel(iso: string | null | undefined, _locale: string): string {
  if (!iso) return "";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const mins = Math.round((Date.now() - then) / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `${hours}h ago`;
  try {
    return formatDateTime(new Date(iso), undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  } catch {
    return "";
  }
}

/**
 * Compact "sync orbit" strip - shows who Google Calendar is linked to and
 * gives one-tap connect / switch / disconnect without leaving the dashboard.
 */
function GoogleCalendarSyncHub({
  connected,
  email,
  configured,
  connecting,
  disconnecting,
  onConnect,
  onDisconnect,
  onRefresh,
  refreshing,
  lastSyncAt,
  locale,
  calendarLink,
  t,
}: {
  connected: boolean;
  email: string | null;
  configured?: boolean;
  connecting: boolean;
  disconnecting: boolean;
  onConnect: () => void;
  onDisconnect: () => void;
  onRefresh?: () => void;
  refreshing?: boolean;
  lastSyncAt?: string | null;
  locale: string;
  calendarLink: string;
  t: (key: string, options?: Record<string, string | number> | string) => string;
}) {
  const [disconnectOpen, setDisconnectOpen] = useState(false);
  const initials = (email || "?").trim().charAt(0).toUpperCase() || "?";

  return (
    <>
      <div
        className={cn(
          "mb-3 rounded-xl border p-2.5 transition-all",
          connected
            ? "border-emerald-200/80 bg-gradient-to-r from-emerald-50/90 via-white to-teal-50/40 dark:border-emerald-900/40 dark:from-emerald-950/25 dark:via-slate-900 dark:to-teal-950/15"
            : "border-dashed border-slate-200 bg-slate-50/60 dark:border-slate-700 dark:bg-slate-800/30",
        )}
      >
        <div className="flex items-center gap-2.5">
          <div className="relative h-9 w-9 shrink-0">
            {connected ? (
              <span
                className="absolute inset-0 rounded-full border border-emerald-400/50 animate-ping opacity-40"
                aria-hidden
              />
            ) : null}
            <div
              className={cn(
                "relative flex h-9 w-9 items-center justify-center rounded-full text-xs font-bold shadow-sm",
                connected
                  ? "bg-card text-emerald-700 ring-2 ring-emerald-500/25 dark:text-emerald-300"
                  : "bg-slate-100 text-slate-400 dark:bg-slate-800",
              )}
            >
              {connected ? initials : <CalendarDays className="h-4 w-4" aria-hidden />}
            </div>
          </div>

          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold text-slate-800 dark:text-slate-100 truncate">
              {connected
                ? email || t("dashboard.meetings_reminders.sync_connected")
                : t("dashboard.meetings_reminders.not_connected_title")}
            </p>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
              {connected
                ? (() => {
                  const ago = formatLastSyncLabel(lastSyncAt, locale);
                  return ago
                    ? t("dashboard.meetings_reminders.sync_last").replace("{ago}", ago)
                    : t("dashboard.meetings_reminders.sync_active");
                })()
                : t("dashboard.meetings_reminders.not_connected_desc")}
            </p>
          </div>

          {connected ? (
            <>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7 shrink-0"
                disabled={refreshing}
                onClick={(e) => {
                  e.stopPropagation();
                  onRefresh?.();
                }}
                aria-label={t("dashboard.meetings_reminders.refresh")}
                title={t("dashboard.meetings_reminders.refresh")}
              >
                <RefreshCw className={cn("h-3.5 w-3.5", refreshing && "animate-spin")} aria-hidden />
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 shrink-0 px-2 text-[10px] font-semibold"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {t("dashboard.meetings_reminders.manage")}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  <DropdownMenuItem asChild>
                    <a href={calendarLink} target="_blank" rel="noopener noreferrer">
                      <ExternalLink className="h-3.5 w-3.5 mr-2" />
                      {t("dashboard.meetings_reminders.open_in_calendar")}
                    </a>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={refreshing}
                    onClick={() => onRefresh?.()}
                  >
                    <RefreshCw className={cn("h-3.5 w-3.5 mr-2", refreshing && "animate-spin")} />
                    {t("dashboard.meetings_reminders.refresh")}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={connecting || !configured}
                    onClick={onConnect}
                  >
                    <Link2 className="h-3.5 w-3.5 mr-2" />
                    {t("dashboard.meetings_reminders.switch_account")}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="text-red-600 focus:text-red-600 dark:text-red-400"
                    disabled={disconnecting}
                    onClick={() => setDisconnectOpen(true)}
                  >
                    <Unplug className="h-3.5 w-3.5 mr-2" />
                    {t("dashboard.meetings_reminders.disconnect")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          ) : (
            <Button
              type="button"
              size="sm"
              className="h-7 shrink-0 px-2.5 text-[10px] font-semibold gap-1"
              disabled={connecting || configured === false}
              onClick={(e) => {
                e.stopPropagation();
                onConnect();
              }}
            >
              {connecting ? (
                <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
              ) : (
                <Link2 className="h-3 w-3" aria-hidden />
              )}
              {connecting
                ? t("dashboard.meetings_reminders.connecting")
                : t("dashboard.meetings_reminders.connect_cta")}
            </Button>
          )}
        </div>
      </div>

      <AlertDialog open={disconnectOpen} onOpenChange={setDisconnectOpen}>
        <AlertDialogContent onClick={(e) => e.stopPropagation()}>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("dashboard.meetings_reminders.disconnect_title")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("dashboard.meetings_reminders.disconnect_desc")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={disconnecting}>
              {t("dashboard.meetings_reminders.disconnect_cancel")}
            </AlertDialogCancel>
            <Button
              variant="destructive"
              disabled={disconnecting}
              onClick={async () => {
                await onDisconnect();
                setDisconnectOpen(false);
              }}
            >
              {disconnecting ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" aria-hidden />
              ) : (
                <Unplug className="h-4 w-4 mr-2" aria-hidden />
              )}
              {t("dashboard.meetings_reminders.disconnect_confirm")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function formatMeetingTime(
  item: MeetingReminderItem,
  _locale: string,
): string {
  // All-day events: show just the weekday + date.
  if (item.all_day) {
    try {
      return formatDate(new Date(item.start), undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
      });
    } catch {
      return item.start.slice(0, 10);
    }
  }
  // Timed events: "Today 3:30pm" / "Tue 9:00am" style. Compare by local
  // date so tomorrow-morning events don't mis-label as "Today".
  try {
    const start = new Date(item.start);
    const now = new Date();
    const sameDay =
      start.getFullYear() === now.getFullYear() &&
      start.getMonth() === now.getMonth() &&
      start.getDate() === now.getDate();
    const tomorrow = new Date(now);
    tomorrow.setDate(now.getDate() + 1);
    const isTomorrow =
      start.getFullYear() === tomorrow.getFullYear() &&
      start.getMonth() === tomorrow.getMonth() &&
      start.getDate() === tomorrow.getDate();
    const time = formatTime(start, undefined, {
      hour: "numeric",
      minute: "2-digit",
    });
    if (sameDay) return time;
    if (isTomorrow) {
      return `${formatDate(start, undefined, { weekday: "short" })} ${time}`;
    }
    return `${formatDate(start, undefined, { weekday: "short", month: "short", day: "numeric" })} ${time}`;
  } catch {
    return "";
  }
}

function MeetingsRemindersCard({
  cardBase,
  cardHeaderBase,
  t,
}: {
  cardBase: string;
  cardHeaderBase: string;
  t: (key: string, options?: Record<string, string | number> | string) => string;
  navigate: NavigateFunction;
}) {
  const qc = useQueryClient();
  const [connecting, setConnecting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [eventBusyId, setEventBusyId] = useState<string | null>(null);
  // null: closed; "new": create; an item: edit.
  const [editing, setEditing] = useState<MeetingReminderItem | "new" | null>(null);
  const [showAll, setShowAll] = useState(false);
  const limit = showAll ? 50 : 5;
  const { data, isLoading, isError, refetch, isFetching } =
    useQuery<DashboardMeetingsRemindersResponse>({
      queryKey: ["dashboard", "meetings-reminders", limit],
      queryFn: () => api.getDashboardMeetingsReminders(limit),
      refetchInterval: 60_000,
      staleTime: 30_000,
      retry: 2,
      retryDelay: (attempt) => Math.min(1500 * 2 ** attempt, 6000),
      refetchOnMount: "always",
      refetchOnWindowFocus: true,
    });

  const handleRefreshCalendar = React.useCallback(async () => {
    const fresh = await api.getDashboardMeetingsReminders(limit, true);
    qc.setQueryData(["dashboard", "meetings-reminders", limit], fresh);
  }, [qc, limit]);

  const { data: personalReminders } = useQuery({
    queryKey: ["dashboard", "personal-reminders"],
    queryFn: () => api.getDashboardPersonalReminders("pending"),
    refetchInterval: 60_000,
    staleTime: 30_000,
  });

  const reminderRows = personalReminders?.reminders ?? [];

  const locale =
    typeof navigator !== "undefined" && navigator.language ? navigator.language : "en-US";

  const calendarLink = data?.calendar_link || "https://calendar.google.com/";
  const items = data?.items ?? [];

  // Kick off Google OAuth in-place. We POST with ``return_to`` set to
  // the current path+search so the callback redirects the browser
  // right back to the dashboard (rather than /onboarding) with
  // ``?gcal=connected`` or ``?gcal=error`` appended. The effect below
  // picks that up and invalidates the cached calendar query.
  const handleConnect = React.useCallback(async () => {
    setConnecting(true);
    try {
      const returnTo =
        typeof window !== "undefined"
          ? window.location.pathname + window.location.search
          : "/dashboard";
      const res = await api.startGoogleCalendarConnect(returnTo);
      if (!res.configured) {
        // Prefer the localized copy so non-English users get a proper
        // translation. The backend `detail` is only used as a last
        // resort and is sanitised server-side to never leak internal
        // env var names to the end user.
        toast.error(
          t("dashboard.meetings_reminders.not_configured") ||
          res.detail ||
          "",
        );
        return;
      }
      if (res.redirect_url) {
        window.location.assign(res.redirect_url);
        return;
      }
      // No redirect_url but configured == true → server indicated the
      // tokens are already present. Just refetch so the widget flips
      // out of the not-connected state.
      await qc.invalidateQueries({
        queryKey: ["dashboard", "meetings-reminders"],
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : t("dashboard.meetings_reminders.error");
      toast.error(msg);
    } finally {
      setConnecting(false);
    }
  }, [qc, t]);

  const handleDisconnect = React.useCallback(async () => {
    setDisconnecting(true);
    try {
      await api.disconnectGoogleCalendar();
      toast.success(t("dashboard.meetings_reminders.disconnected_toast"));
      await qc.invalidateQueries({
        queryKey: ["dashboard", "meetings-reminders"],
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : t("dashboard.meetings_reminders.disconnect_failed");
      toast.error(msg);
    } finally {
      setDisconnecting(false);
    }
  }, [qc, t]);

  const invalidateMeetings = React.useCallback(async () => {
    await qc.invalidateQueries({ queryKey: ["dashboard", "meetings-reminders"] });
  }, [qc]);

  const handleShiftEvent = React.useCallback(
    async (eventId: string, shiftMinutes: number) => {
      setEventBusyId(eventId);
      try {
        await api.updateCalendarEvent(eventId, { shiftMinutes });
        toast.success(t("dashboard.meetings_reminders.rescheduled_toast"));
        await invalidateMeetings();
      } catch (err) {
        toast.error(
          err instanceof Error ? err.message : t("dashboard.meetings_reminders.update_failed"),
        );
      } finally {
        setEventBusyId(null);
      }
    },
    [invalidateMeetings, t],
  );

  const handleDeleteEvent = React.useCallback(async () => {
    if (!deletingId) return;
    const eventId = deletingId;
    setDeletingId(null);
    setEventBusyId(eventId);
    try {
      await api.deleteCalendarEvent(eventId);
      toast.success(t("dashboard.meetings_reminders.deleted_toast"));
      await invalidateMeetings();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : t("dashboard.meetings_reminders.delete_failed"),
      );
    } finally {
      setEventBusyId(null);
    }
  }, [deletingId, invalidateMeetings, t]);

  // Handle the return from Google's OAuth consent. The backend redirects
  // back to the current page with ``?gcal=connected`` (or ``error``). We:
  //  1. Surface a toast so the user sees the outcome.
  //  2. Invalidate the widget query so fresh events load immediately.
  //  3. Strip the params out of the URL so a refresh / share doesn't
  //     re-trigger the toast.
  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const gcal = params.get("gcal");
    if (!gcal) return;

    if (gcal === "connected") {
      toast.success(t("dashboard.meetings_reminders.connected_toast"));
      qc.invalidateQueries({
        queryKey: ["dashboard", "meetings-reminders"],
      });
    } else {
      const detail = params.get("gcal_detail") || "";
      toast.error(
        detail
          ? `${t("dashboard.meetings_reminders.connect_failed")} (${detail})`
          : t("dashboard.meetings_reminders.connect_failed"),
      );
    }

    params.delete("gcal");
    params.delete("gcal_detail");
    const qs = params.toString();
    const next = window.location.pathname + (qs ? `?${qs}` : "") + window.location.hash;
    window.history.replaceState({}, "", next);
  }, [qc, t]);

  return (
    <>
      <Card className={`${cardBase} flex flex-col`}>
        <CardHeader className={cardHeaderBase}>
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
              <CalendarDays className="h-4 w-4" aria-hidden />
            </div>
            <CardTitle className="text-sm md:text-base font-bold text-slate-900 dark:text-white tracking-tight truncate">
              {t("dashboard.meetings_reminders.title")}
            </CardTitle>
          </div>
          <div className="flex items-center gap-1">
            {!data?.connected ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400"
                aria-label={t("dashboard.meetings_reminders.connect_cta")}
                title={t("dashboard.meetings_reminders.connect_cta")}
                disabled={connecting || data?.configured === false}
                onClick={(e) => {
                  e.stopPropagation();
                  void handleConnect();
                }}
              >
                {connecting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                ) : (
                  <Link2 className="h-3.5 w-3.5 mr-1" aria-hidden />
                )}
                {t("dashboard.meetings_reminders.connect_cta")}
              </Button>
            ) : null}
            {/* Share/open-external quick action - matches the mock's top-right
            forward icon. Opens the full agenda in a new tab. */}
            <a
              href={calendarLink}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              aria-label={t("dashboard.meetings_reminders.open_calendar")}
              title={t("dashboard.meetings_reminders.open_calendar")}
              className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
            >
              <Share2 className="h-4 w-4" aria-hidden />
            </a>
          </div>
        </CardHeader>

        <CardContent className="flex min-h-0 flex-1 flex-col pt-1 pb-4 px-5">
          {data?.connected ? (
            <GoogleCalendarSyncHub
              connected={Boolean(data?.connected)}
              email={data?.email ?? null}
              configured={data?.configured ?? true}
              connecting={connecting}
              disconnecting={disconnecting}
              onConnect={handleConnect}
              onDisconnect={handleDisconnect}
              onRefresh={handleRefreshCalendar}
              refreshing={isFetching}
              lastSyncAt={data?.last_sync_at}
              locale={locale}
              calendarLink={calendarLink}
              t={t}
            />
          ) : null}

          <div className="flex-1 min-h-0 overflow-y-auto -mx-1 px-1">
            {isLoading ? (
              <div className="py-6 text-center text-sm text-slate-400">
                {t("dashboard.meetings_reminders.loading")}
              </div>
            ) : isError ? (
              <div className="py-6 flex flex-col items-center gap-2 text-center">
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {t("dashboard.meetings_reminders.error")}
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 px-3 text-xs"
                  onClick={() => void handleRefreshCalendar()}
                  disabled={isFetching}
                >
                  {t("dashboard.meetings_reminders.retry")}
                </Button>
              </div>
            ) : items.length === 0 ? (
              <div className="py-5 flex flex-col items-center gap-2 text-center">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-50 dark:bg-emerald-950/30">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" aria-hidden />
                </div>
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  {t("dashboard.meetings_reminders.empty_connected")}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-[260px] leading-relaxed">
                  {data?.connected
                    ? t("dashboard.meetings_reminders.empty_connected_hint")
                    : t("dashboard.meetings_reminders.not_connected_desc")}
                </p>
                {!data?.connected && data?.configured !== false ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="mt-1 h-7 text-[11px]"
                    disabled={connecting}
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleConnect();
                    }}
                  >
                    {connecting ? (
                      <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" aria-hidden />
                    ) : (
                      <Link2 className="h-3.5 w-3.5 mr-1" aria-hidden />
                    )}
                    {t("dashboard.meetings_reminders.connect_cta")}
                  </Button>
                ) : null}
              </div>
            ) : (
              <ul className="space-y-1.5">
                {items.map((ev) => {
                  const pill = pillClassForMeetingStatus(ev.status);
                  const timeLabel = formatMeetingTime(ev, locale);
                  return (
                    <li
                      key={ev.id}
                      className="group rounded-lg border border-transparent hover:border-slate-200 dark:hover:border-slate-700/80 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 px-2 py-1.5 transition-colors"
                    >
                      <div className="flex items-start gap-2.5">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span
                              className="truncate text-[13px] font-semibold text-slate-900 dark:text-white"
                              title={ev.title}
                            >
                              {ev.title}
                            </span>
                            {ev.hangout_link ? (
                              <Video
                                className="h-3 w-3 shrink-0 text-sky-500"
                                aria-label={t("dashboard.meetings_reminders.video_call")}
                              />
                            ) : ev.location ? (
                              <MapPin
                                className="h-3 w-3 shrink-0 text-slate-400"
                                aria-label={ev.location}
                              />
                            ) : null}
                          </div>
                          <div className="mt-0.5 flex min-w-0 items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                            <span
                              className={cn(
                                "shrink-0 inline-flex items-center gap-1 rounded-full border px-1.5 py-px text-[10px] font-semibold whitespace-nowrap",
                                pill.bg,
                                pill.text,
                              )}
                            >
                              <span className={cn("h-1.5 w-1.5 rounded-full", pill.dot)} aria-hidden />
                              {t(pill.labelKey)}
                            </span>
                            {/* The time first: it is what people look for. The organizer only when it isn't me. */}
                            {timeLabel ? (
                              <span className="shrink-0 font-medium text-slate-700 dark:text-slate-300">{timeLabel}</span>
                            ) : null}
                            {!ev.owner_is_me ? (
                              <>
                                <span className="w-1 h-1 bg-slate-300 rounded-full shrink-0" />
                                <span className="truncate italic">{ev.owner_label}</span>
                              </>
                            ) : null}
                            {ev.attendee_count > 0 ? (
                              <>
                                <span className="w-1 h-1 bg-slate-300 rounded-full shrink-0" />
                                <span className="truncate">
                                  +{ev.attendee_count}
                                </span>
                              </>
                            ) : null}
                          </div>
                        </div>

                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button
                              type="button"
                              className="shrink-0 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded p-0.5 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
                              aria-label={t("dashboard.meetings_reminders.row_menu")}
                              onClick={(e) => e.stopPropagation()}
                            >
                              <MoreHorizontal className="h-4 w-4" aria-hidden />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-52">
                            {ev.html_link ? (
                              <DropdownMenuItem asChild>
                                <a
                                  href={ev.html_link}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  <ExternalLink className="h-3.5 w-3.5 mr-2" />
                                  {t("dashboard.meetings_reminders.open_in_gcal")}
                                </a>
                              </DropdownMenuItem>
                            ) : null}
                            {ev.hangout_link ? (
                              <DropdownMenuItem asChild>
                                <a
                                  href={ev.hangout_link}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  <Video className="h-3.5 w-3.5 mr-2" />
                                  {t("dashboard.meetings_reminders.join_meeting")}
                                </a>
                              </DropdownMenuItem>
                            ) : null}
                            {(ev.can_edit ?? ev.owner_is_me) ? (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  disabled={eventBusyId === ev.id}
                                  onClick={() => setEditing(ev)}
                                >
                                  <Pencil className="h-3.5 w-3.5 mr-2" />
                                  {t("dashboard.meetings_reminders.edit_event")}
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  disabled={eventBusyId === ev.id}
                                  onClick={() => handleShiftEvent(ev.id, 30)}
                                >
                                  <Clock className="h-3.5 w-3.5 mr-2" />
                                  {t("dashboard.meetings_reminders.shift_30")}
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  disabled={eventBusyId === ev.id}
                                  onClick={() => handleShiftEvent(ev.id, -30)}
                                >
                                  <Clock className="h-3.5 w-3.5 mr-2" />
                                  {t("dashboard.meetings_reminders.shift_back_30")}
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  className="text-red-600 focus:text-red-600 dark:text-red-400"
                                  disabled={eventBusyId === ev.id}
                                  onClick={() => setDeletingId(ev.id)}
                                >
                                  <Trash2 className="h-3.5 w-3.5 mr-2" />
                                  {t("dashboard.meetings_reminders.delete_event")}
                                </DropdownMenuItem>
                              </>
                            ) : null}
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              onClick={() => {
                                if (!ev.html_link) return;
                                navigator.clipboard?.writeText(ev.html_link).catch(() => {
                                  /* clipboard blocked */
                                });
                                toast.success(t("dashboard.meetings_reminders.link_copied"));
                              }}
                              disabled={!ev.html_link}
                            >
                              <Share2 className="h-3.5 w-3.5 mr-2" />
                              {t("dashboard.meetings_reminders.copy_link")}
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {(data?.total ?? 0) > 5 ? (
            <button
              type="button"
              className="mt-2 self-start px-2 text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
              onClick={(e) => {
                e.stopPropagation();
                setShowAll((v) => !v);
              }}
            >
              {showAll
                ? t("dashboard.meetings_reminders.show_less")
                : t("dashboard.meetings_reminders.show_all", { count: data?.total ?? 0 })}
            </button>
          ) : null}

          {reminderRows.length > 0 ? (
            <div className="mt-4 border-t border-slate-100 dark:border-slate-800 pt-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                {t("dashboard.ops_search.section_reminders")}
              </p>
              <ul className="space-y-1.5">
                {reminderRows.slice(0, 4).map((r) => (
                  <li key={String(r.id)} className="text-[13px] text-slate-700 dark:text-slate-200">
                    <span className="font-medium">{String(r.title || "")}</span>
                    {r.due_at ? (
                      <span className="text-slate-500 dark:text-slate-400">
                        {" · "}
                        {formatDateTime(new Date(String(r.due_at)))}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {/* Footer: "Open in Calendar" CTA to match the mock. Always visible
            when connected so the manager has a one-click bail-out to the
            full calendar UI. */}
          {data?.connected ? (
            <a
              href={calendarLink}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="mt-3 inline-flex items-center gap-1 self-center text-xs font-semibold italic text-emerald-600 dark:text-emerald-400 hover:underline"
            >
              {t("dashboard.meetings_reminders.open_in_calendar")}
            </a>
          ) : null}
        </CardContent>
      </Card>
      {editing ? (
        <CalendarEventDialog
          event={editing === "new" ? null : editing}
          t={t}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void (async () => {
              await invalidateMeetings();
              try {
                const fresh = await api.getDashboardMeetingsReminders(limit, true);
                qc.setQueryData(["dashboard", "meetings-reminders", limit], fresh);
              } catch {
                /* refetch via invalidate is enough */
              }
            })();
          }}
        />
      ) : null}
      <AlertDialog open={Boolean(deletingId)} onOpenChange={(open) => !open && setDeletingId(null)}>
        <AlertDialogContent onClick={(e) => e.stopPropagation()}>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("dashboard.meetings_reminders.delete_title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("dashboard.meetings_reminders.delete_desc")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("dashboard.meetings_reminders.delete_cancel")}</AlertDialogCancel>
            <Button variant="destructive" onClick={handleDeleteEvent}>
              <Trash2 className="h-4 w-4 mr-2" aria-hidden />
              {t("dashboard.meetings_reminders.delete_confirm")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/**
 * Clock-ins widget - "who just arrived today".
 *
 * Mirrors the product mock: a compact list of the latest 5 arrivals
 * with a tiny status icon on the right (check = on time, red × = late).
 * Whole card is clickable and routes to the manager Attendance page
 * (``/dashboard/employees/attendance``) which renders the full
 * "Live Attendance List" with per-staff shift / clock-in / status rows.
 */
/** Flagged geo clock-in: why, then Approve / Reject (reject needs a reason the staff member sees). */
function ClockInReview({ ev, t }: { ev: ClockInEventItem; t: (key: string, options?: Record<string, string | number> | string) => string }) {
  const qc = useQueryClient();
  const [rejecting, setRejecting] = React.useState(false);
  const [note, setNote] = React.useState("");
  const review = useMutation({
    mutationFn: (approve: boolean) => api.reviewClockIn(ev.id, approve, note.trim()),
    onSuccess: (_res, approve) => {
      toast.success(t(approve ? "dashboard.clock_ins.approved" : "dashboard.clock_ins.rejected"));
      qc.invalidateQueries({ queryKey: ["dashboard", "clock-ins"] });
    },
    onError: (e) => toast.error((e as Error).message),
  });
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  return (
    <div className="mt-1.5 space-y-1.5 ps-11" onClick={stop} onKeyDown={stop}>
      <p className="text-[11px] leading-snug text-amber-700 dark:text-amber-300" title={ev.flag_labels || undefined}>
        <span className="font-semibold">{t("dashboard.clock_ins.to_review")}</span>
        {ev.flag_short ? ` · ${ev.flag_short}` : ""}
      </p>
      {rejecting ? (
        <div className="flex flex-wrap items-center gap-1">
          <Input
            autoFocus
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t("dashboard.clock_ins.reject_reason")}
            aria-label={t("dashboard.clock_ins.reject_reason")}
            className="h-7 text-xs"
          />
          <Button size="sm" variant="destructive" className="h-7 px-2 text-xs" disabled={!note.trim() || review.isPending}
            onClick={() => review.mutate(false)}>
            {t("dashboard.clock_ins.reject")}
          </Button>
          <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setRejecting(false)}>
            {t("dashboard.clock_ins.cancel")}
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-1">
          <Button size="sm" className="h-7 px-2 text-xs" disabled={review.isPending} onClick={() => review.mutate(true)}>
            <Check className="me-1 h-3 w-3" aria-hidden />
            {t("dashboard.clock_ins.approve")}
          </Button>
          <Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => setRejecting(true)}>
            {t("dashboard.clock_ins.reject")}
          </Button>
        </div>
      )}
    </div>
  );
}

function ClockInsCard({
  cardBase,
  cardHeaderBase,
  t,
  navigate,
}: {
  cardBase: string;
  cardHeaderBase: string;
  t: (key: string, options?: Record<string, string | number> | string) => string;
  navigate: NavigateFunction;
}) {
  const { data, isLoading, isError, refetch, isFetching } =
    useQuery<DashboardClockInsResponse>({
      queryKey: ["dashboard", "clock-ins", 5],
      queryFn: () => api.getDashboardClockIns(5),
      // 30 s refetch matches the widget's framing ("just arrived") -
      // a fresh arrival shouldn't lag by more than one poll cycle.
      refetchInterval: 30_000,
      staleTime: 15_000,
      retry: 2,
      retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 5000),
      refetchOnMount: "always",
    });

  const locale =
    typeof navigator !== "undefined" && navigator.language ? navigator.language : "en-US";

  const items = data?.items ?? [];
  const lateToday = data?.counts?.late ?? 0;
  const totalToday = data?.counts?.total ?? items.length;

  const goToAttendance = React.useCallback(() => {
    navigate("/dashboard/employees/attendance");
  }, [navigate]);

  return (
    <Card
      className={cn(cardBase, "flex flex-col cursor-pointer")}
      onClick={goToAttendance}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          goToAttendance();
        }
      }}
    >
      <CardHeader className={cardHeaderBase}>
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-500/12 text-sky-600 dark:text-sky-400">
            <Clock className="h-4 w-4" aria-hidden />
          </div>
          <CardTitle className="text-sm md:text-base font-bold text-slate-900 dark:text-white tracking-tight truncate">
            {t("dashboard.clock_ins.title")}
          </CardTitle>
        </div>
        {/* Quick totals pill. Late count is bold & amber so it grabs
            the eye; matches Tasks & Demands "3 pending" affordance. */}
        {totalToday > 0 ? (
          <span
            className={cn(
              "shrink-0 text-[10px] font-semibold rounded-full border px-2 py-0.5",
              lateToday > 0
                ? "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300"
                : "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300",
            )}
          >
            {lateToday > 0
              ? t("dashboard.clock_ins.late_count").replace("{n}", String(lateToday))
              : t("dashboard.clock_ins.all_on_time")}
          </span>
        ) : null}
      </CardHeader>

      <CardContent className="flex min-h-0 flex-1 flex-col pt-1 pb-4 px-5">
        <div className="flex-1 min-h-0 overflow-y-auto -mx-1 px-1">
          {isLoading ? (
            <div className="py-6 text-center text-sm text-slate-400">
              {t("dashboard.clock_ins.loading")}
            </div>
          ) : isError ? (
            <div className="py-6 flex flex-col items-center gap-2 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {t("dashboard.clock_ins.error")}
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 px-3 text-xs"
                onClick={(e) => {
                  e.stopPropagation();
                  refetch();
                }}
                disabled={isFetching}
              >
                {t("dashboard.clock_ins.retry")}
              </Button>
            </div>
          ) : items.length === 0 ? (
            <div className="py-8 text-center">
              <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800/60 text-slate-400">
                <Clock className="h-5 w-5" aria-hidden />
              </div>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {t("dashboard.clock_ins.empty")}
              </p>
            </div>
          ) : (
            <ul className="space-y-1">
              {items.map((ev) => {
                const time = formatClockInTime(ev.timestamp, locale);
                const isLate = ev.status === "LATE";
                return (
                  <li
                    key={ev.id}
                    className="rounded-lg px-2 py-1.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      {ev.photo_url ? (
                        <a
                          href={resolveMediaUrl(ev.photo_url)}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="shrink-0"
                          title={t("dashboard.clock_ins.on_site_photo")}
                        >
                          <img
                            src={resolveMediaUrl(ev.photo_url)}
                            alt={t("dashboard.clock_ins.selfie_alt").replace("{name}", ev.staff.name)}
                            className={cn(
                              "h-8 w-8 rounded-full object-cover ring-2",
                              ev.review_status === "flagged" ? "ring-amber-400" : "ring-transparent",
                            )}
                            loading="lazy"
                          />
                        </a>
                      ) : null}
                      <div className="min-w-0 flex-1">
                        <div
                          className="truncate text-[13px] font-medium text-slate-900 dark:text-white"
                          title={ev.staff.name}
                        >
                          {ev.staff.name || t("dashboard.clock_ins.unknown_staff")}{" "}
                          <span className="font-normal text-slate-500 dark:text-slate-400">
                            {t("dashboard.clock_ins.just_arrived")}
                          </span>
                        </div>
                        {/* Subtitle: role or "X min late". Shown only when
                            we have something meaningful to say - keeps the
                            row feeling dense & scannable like the mock. */}
                        {isLate && typeof ev.lateness_minutes === "number" ? (
                          <div className="text-[11px] text-amber-600 dark:text-amber-400">
                            {t("dashboard.clock_ins.minutes_late").replace(
                              "{n}",
                              String(ev.lateness_minutes),
                            )}
                          </div>
                        ) : ev.location_mismatch ? (
                          <div className="text-[11px] text-amber-600 dark:text-amber-400 flex items-center gap-1">
                            <MapPin className="h-2.5 w-2.5" aria-hidden />
                            {t("dashboard.clock_ins.wrong_branch")}
                          </div>
                        ) : null}
                        {ev.site ? (
                          <div className="flex items-center gap-1 truncate text-[11px] text-slate-500 dark:text-slate-400">
                            <MapPin className="h-2.5 w-2.5 shrink-0" aria-hidden />
                            {ev.site}
                          </div>
                        ) : null}
                      </div>

                      <span
                        className={cn(
                          "shrink-0 text-[13px] tabular-nums font-medium tracking-tight",
                          isLate
                            ? "text-amber-600 dark:text-amber-400"
                            : "text-slate-600 dark:text-slate-300",
                        )}
                      >
                        {time}
                      </span>

                      {ev.review_status === "flagged" ? (
                        <AlertTriangle
                          className="shrink-0 h-4 w-4 text-amber-500"
                          aria-label={t("dashboard.clock_ins.to_review")}
                        />
                      ) : isLate ? (
                        <XCircle
                          className="shrink-0 h-4 w-4 text-amber-500"
                          aria-label={t("dashboard.clock_ins.status_late")}
                        />
                      ) : (
                        <CheckCircle2
                          className="shrink-0 h-4 w-4 text-emerald-500"
                          aria-label={t("dashboard.clock_ins.status_on_time")}
                        />
                      )}
                    </div>
                    {ev.review_status === "flagged" ? <ClockInReview ev={ev} t={t} /> : null}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            goToAttendance();
          }}
          className="mt-2 flex items-center gap-1 text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline self-start"
        >
          {t("dashboard.clock_ins.view_all")}
          <ArrowRight className="h-3.5 w-3.5" aria-hidden />
        </button>
      </CardContent>
    </Card>
  );
}

/** Compact "17:02" style time label for a clock-in row. Uses the
 * UI language's 12h/24h convention (24h for fr and ar). */
function formatClockInTime(iso: string, _locale: string): string {
  try {
    return formatTime(new Date(iso), undefined, {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

function StaffDailyProgressCard({
  cardBase,
  cardHeaderBase,
  t,
  navigate,
}: {
  cardBase: string;
  cardHeaderBase: string;
  t: (key: string, options?: Record<string, string | number> | string) => string;
  navigate: NavigateFunction;
}) {
  const { user: authUser } = useAuth() as AuthContextType;
  const isManager = ["SUPER_ADMIN", "ADMIN", "MANAGER", "OWNER"].includes(
    (authUser?.role || "").toUpperCase(),
  );
  const [historyOpen, setHistoryOpen] = React.useState(false);
  const [selectedDate, setSelectedDate] = React.useState<string | null>(null);

  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["dashboard", "staff-daily-progress", "live"],
    queryFn: () => api.getStaffDailyProgress(),
    refetchInterval: 60_000,
    staleTime: 30_000,
    retry: 2,
    refetchOnMount: "always",
  });

  const historyIndexQuery = useQuery({
    queryKey: ["dashboard", "staff-daily-progress", "history-index"],
    queryFn: () => api.getStaffDailyProgressHistory(30),
    enabled: historyOpen && isManager,
    staleTime: 60_000,
  });

  const archivedQuery = useQuery({
    queryKey: ["dashboard", "staff-daily-progress", "archived", selectedDate],
    queryFn: () => api.getStaffDailyProgress(selectedDate!),
    enabled: Boolean(selectedDate),
    staleTime: 300_000,
  });

  const liveStaff = data?.staff ?? [];
  const teamPct = React.useMemo(() => {
    const rows = liveStaff.filter((row) => row.has_process_progress !== false && !row.is_absent);
    const total = rows.reduce((sum, row) => sum + (Number(row.total) || 0), 0);
    const done = rows.reduce((sum, row) => sum + (Number(row.done) || 0), 0);
    if (total <= 0) return null;
    return Math.round((done / total) * 100);
  }, [liveStaff]);

  const goToProgress = React.useCallback(() => {
    navigate("/dashboard/operations/live");
  }, [navigate]);

  const renderStaffList = (
    rows: typeof liveStaff,
    loading: boolean,
    emptyKey = "dashboard.staff_daily_progress.empty",
  ) => {
    if (loading) {
      return (
        <div className="py-6 text-center text-sm text-slate-400">
          {t("dashboard.staff_daily_progress.loading")}
        </div>
      );
    }
    if (rows.length === 0) {
      return (
        <div className="py-8 text-center">
          <p className="text-sm text-slate-500 dark:text-slate-400">{t(emptyKey)}</p>
        </div>
      );
    }
    return (
      <ul className="space-y-2">
        {rows.map((row) => {
          const hasProgress = row.has_process_progress !== false;
          if (!hasProgress) return null;
          const pct = Math.max(0, Math.min(100, Number(row.pct) || 0));
          const processLabel = row.process_names?.length
            ? row.process_names.map((name) => checklistLabel(name, t)).join(", ")
            : undefined;
          return (
            <li
              key={row.id}
              className="rounded-lg px-2 py-1.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
            >
              <div className="flex items-center gap-2 min-w-0">
                <div className="min-w-0 flex-1">
                  <div
                    className="truncate text-[13px] font-medium text-slate-900 dark:text-white"
                    title={row.name}
                  >
                    {displayPersonName(row.name) || t("dashboard.staff_daily_progress.fallback_name")}
                  </div>
                  {processLabel ? (
                    <div className="truncate text-[11px] text-slate-400 dark:text-slate-500" title={processLabel}>
                      {processLabel}
                    </div>
                  ) : null}
                </div>
                {row.is_absent ? (
                  <Badge
                    variant="outline"
                    className="shrink-0 text-[10px] font-semibold border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300"
                  >
                    {t("dashboard.staff_daily_progress.absent")}
                  </Badge>
                ) : null}
                <div className="flex shrink-0 flex-col items-end gap-0.5">
                  <WidgetPercentChip pct={pct} />
                  <span className="text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                    {row.done}/{row.total}
                  </span>
                </div>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div
                  className={cn(
                    "h-full rounded-full transition-all",
                    row.is_absent ? "bg-amber-400" : "bg-emerald-500",
                  )}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </li>
          );
        })}
      </ul>
    );
  };

  return (
    <>
      <Card
        className={cn(cardBase, "flex flex-col cursor-pointer")}
        onClick={goToProgress}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            goToProgress();
          }
        }}
      >
        <CardHeader className={cn(cardHeaderBase, "!flex-col !items-stretch gap-2 !space-y-0")}>
          <div className="flex w-full min-w-0 items-center justify-between gap-3">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                <TrendingUp className="h-4 w-4" aria-hidden />
              </div>
              <CardTitle className="text-sm md:text-base font-bold text-slate-900 dark:text-white tracking-tight truncate">
                {t("dashboard.staff_daily_progress.title")}
              </CardTitle>
            </div>
            <WidgetPercentChip pct={teamPct} />
          </div>
          <div className="flex items-center justify-end gap-1.5">
            {data?.date ? (
              <span className="text-[10px] font-semibold rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
                {data.date}
              </span>
            ) : null}
            {isManager ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-[10px] font-semibold"
                onClick={(e) => {
                  e.stopPropagation();
                  setHistoryOpen(true);
                }}
              >
                {t("dashboard.staff_daily_progress.history")}
              </Button>
            ) : null}
          </div>
        </CardHeader>

        <CardContent className="flex min-h-0 flex-1 flex-col pt-1 pb-4 px-5">
          <div className="flex-1 min-h-0 overflow-y-auto -mx-1 px-1">
            {isLoading ? (
              renderStaffList([], true)
            ) : isError ? (
              <div className="py-6 flex flex-col items-center gap-2 text-center">
                <p className="text-sm text-slate-500 dark:text-slate-400">{t("dashboard.staff_daily_progress.error")}</p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 px-3 text-xs"
                  onClick={(e) => {
                    e.stopPropagation();
                    refetch();
                  }}
                  disabled={isFetching}
                >
                  {t("dashboard.staff_daily_progress.retry")}
                </Button>
              </div>
            ) : (
              renderStaffList(liveStaff, false)
            )}
          </div>
        </CardContent>
      </Card>

      <AlertDialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <AlertDialogContent className="max-w-md" onClick={(e) => e.stopPropagation()}>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("dashboard.staff_daily_progress.history_title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("dashboard.staff_daily_progress.history_desc")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="max-h-64 overflow-y-auto space-y-1 py-2">
            {historyIndexQuery.isLoading ? (
              <p className="text-sm text-slate-500">{t("dashboard.staff_daily_progress.loading")}</p>
            ) : (historyIndexQuery.data?.days ?? []).length === 0 ? (
              <p className="text-sm text-slate-500">{t("dashboard.staff_daily_progress.history_empty")}</p>
            ) : (
              (historyIndexQuery.data?.days ?? []).map((day) => (
                <button
                  key={day.date}
                  type="button"
                  className={cn(
                    "w-full flex items-center justify-between rounded-lg border px-3 py-2 text-left text-sm transition-colors",
                    selectedDate === day.date
                      ? "border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/30"
                      : "border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800/50",
                  )}
                  onClick={() => setSelectedDate(day.date)}
                >
                  <span className="font-medium">{day.date}</span>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {day.staff_count} staff · {day.avg_pct}% · {day.incomplete} open
                  </span>
                </button>
              ))
            )}
          </div>
          {selectedDate ? (
            <div className="border-t border-slate-200 dark:border-slate-700 pt-3 max-h-48 overflow-y-auto">
              <p className="text-xs font-semibold text-slate-500 mb-2">{selectedDate}</p>
              {renderStaffList(
                archivedQuery.data?.staff ?? [],
                archivedQuery.isLoading,
                "dashboard.staff_daily_progress.empty_archive",
              )}
            </div>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => {
                setSelectedDate(null);
                setHistoryOpen(false);
              }}
            >
              {t("dashboard.staff_daily_progress.history_close")}
            </AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/** -------------------------------------------------------------------------
 * Reported Incidents widget
 * -------------------------------------------------------------------------
 * Shows the 5 most recent **open** incidents reported by staff (safety,
 * maintenance, service, customer, etc.). Resolved / dismissed items are
 * excluded - they stay on the analytics page, not the live dashboard lane.
 * Tapping the card opens the Reported Incidents tab on /dashboard/analytics.
 *
 * Data source: GET /api/staff/safety-concerns/?status=OPEN (same records as
 * analytics). Refresh every 60 s so a fresh report shows up promptly.
 * ----------------------------------------------------------------------- */
type RecentIncidentItem = {
  id: string;
  title: string | null;
  incident_type: string | null;
  severity: string | null;
  status: string | null;
  location: string | null;
  created_at: string | null;
};

function severityClass(sev: string | null): string {
  const s = String(sev || "").toUpperCase();
  if (s === "CRITICAL" || s === "URGENT")
    return "border-red-200 bg-red-50 text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300";
  if (s === "HIGH")
    return "border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-900/50 dark:bg-orange-950/30 dark:text-orange-300";
  if (s === "LOW")
    return "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-300";
  return "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300";
}

function statusClass(st: string | null): string {
  const s = String(st || "").toUpperCase();
  if (s === "RESOLVED" || s === "CLOSED")
    return "text-emerald-600 dark:text-emerald-400";
  if (s === "INVESTIGATING") return "text-sky-600 dark:text-sky-400";
  return "text-amber-600 dark:text-amber-400";
}

function formatIncidentRelative(iso: string | null, t: (k: string) => string): string {
  if (!iso) return "";
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return "";
  const diffMin = Math.floor((Date.now() - ts) / 60000);
  if (diffMin < 1) return t("dashboard.incidents.just_now") || "just now";
  if (diffMin < 60) return `${diffMin}m`;
  const hours = Math.floor(diffMin / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  try {
    return formatDate(new Date(iso));
  } catch {
    return "";
  }
}

/** Terminal incident states - resolved/dismissed items belong on analytics, not live widgets. */
function isOpenIncidentStatus(status: string | null | undefined): boolean {
  return isUnresolvedIncidentStatus(status);
}

function RecentIncidentsCard({
  cardBase,
  cardHeaderBase,
  t,
  navigate,
}: {
  cardBase: string;
  cardHeaderBase: string;
  t: (key: string, options?: Record<string, string | number> | string) => string;
  navigate: NavigateFunction;
}) {
  const { data, isLoading, isError, refetch, isFetching } = useQuery<unknown>({
    queryKey: ["dashboard", "recent-incidents", "open", 5],
    queryFn: async () => {
      const token =
        localStorage.getItem("access_token") ||
        localStorage.getItem("accessToken") ||
        "";
      const qs = new URLSearchParams({
        status: UNRESOLVED_INCIDENT_STATUS_QUERY,
        ordering: "-created_at",
        page_size: "50",
      });
      const res = await fetch(`${API_BASE}/staff/safety-concerns/?${qs.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Failed to fetch incidents");
      return res.json();
    },
    refetchInterval: 60_000,
    staleTime: 30_000,
    retry: 2,
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 5000),
  });

  const items: RecentIncidentItem[] = useMemo(() => {
    const isRecord = (v: unknown): v is Record<string, unknown> =>
      typeof v === "object" && v !== null;
    const rawList: unknown = Array.isArray(data)
      ? data
      : isRecord(data) && Array.isArray((data as { results?: unknown }).results)
        ? (data as { results: unknown[] }).results
        : [];
    const arr = (Array.isArray(rawList) ? rawList : []).map((x) =>
      isRecord(x) ? x : ({} as Record<string, unknown>),
    );
    const mapped: RecentIncidentItem[] = arr.map((x) => ({
      id: String(x.id ?? ""),
      title: typeof x.title === "string" ? x.title : null,
      incident_type:
        typeof x.incident_type === "string" ? x.incident_type : null,
      severity: typeof x.severity === "string" ? x.severity : null,
      status: typeof x.status === "string" ? x.status : null,
      location: typeof x.location === "string" ? x.location : null,
      created_at: typeof x.created_at === "string" ? x.created_at : null,
    }));
    mapped.sort((a, b) => {
      const at = a.created_at ? new Date(a.created_at).getTime() : 0;
      const bt = b.created_at ? new Date(b.created_at).getTime() : 0;
      return bt - at;
    });
    return mapped.filter((i) => isOpenIncidentStatus(i.status)).slice(0, 5);
  }, [data]);

  const openCount = items.length;

  const goToIncidents = React.useCallback(() => {
    navigate("/dashboard/operations/live?view=incidents");
  }, [navigate]);

  return (
    <Card
      className={cn(cardBase, "flex flex-col cursor-pointer")}
      onClick={goToIncidents}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          goToIncidents();
        }
      }}
    >
      <CardHeader className={cardHeaderBase}>
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rose-500/12 text-rose-600 dark:text-rose-400">
            <ShieldAlert className="h-4 w-4" aria-hidden />
          </div>
          <CardTitle className="text-sm md:text-base font-bold text-slate-900 dark:text-white tracking-tight truncate">
            {t("dashboard.incidents.title")}
          </CardTitle>
        </div>
        {openCount > 0 ? (
          <span
            className={cn(
              "shrink-0 text-[10px] font-semibold rounded-full border px-2 py-0.5",
              "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300",
            )}
          >
            {(t("dashboard.incidents.open_count") || "{n} open").replace(
              "{n}",
              String(openCount),
            )}
          </span>
        ) : null}
      </CardHeader>

      <CardContent className="flex min-h-0 flex-1 flex-col pt-1 pb-4 px-5">
        <div className="flex-1 min-h-0 overflow-y-auto -mx-1 px-1">
          {isLoading ? (
            <div className="py-6 text-center text-sm text-slate-400">
              {t("dashboard.incidents.loading") || "Loading…"}
            </div>
          ) : isError ? (
            <div className="py-6 flex flex-col items-center gap-2 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {t("dashboard.incidents.error") || "Couldn't load incidents."}
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 px-3 text-xs"
                onClick={(e) => {
                  e.stopPropagation();
                  refetch();
                }}
                disabled={isFetching}
              >
                {t("dashboard.incidents.retry") || "Retry"}
              </Button>
            </div>
          ) : items.length === 0 ? (
            <div className="py-8 text-center">
              <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800/60 text-slate-400">
                <ShieldAlert className="h-5 w-5" aria-hidden />
              </div>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {t("dashboard.incidents.all_clear") ||
                  "No open incidents - all clear."}
              </p>
            </div>
          ) : (
            <ul className="space-y-1.5">
              {items.map((inc) => {
                const ts = formatIncidentRelative(inc.created_at, t);
                const heading =
                  inc.title ||
                  inc.incident_type ||
                  t("dashboard.incidents.untitled") ||
                  "Reported incident";
                return (
                  <li
                    key={inc.id}
                    className="flex items-start gap-2.5 rounded-lg px-2 py-1.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <AlertTriangle
                      className={cn(
                        "h-3.5 w-3.5 mt-1 shrink-0",
                        String(inc.severity || "").toUpperCase() === "CRITICAL"
                          ? "text-red-500"
                          : String(inc.severity || "").toUpperCase() === "HIGH"
                            ? "text-orange-500"
                            : "text-amber-500",
                      )}
                      aria-hidden
                    />
                    <div className="min-w-0 flex-1">
                      <div
                        className="truncate text-[13px] font-medium text-slate-900 dark:text-white"
                        title={heading}
                      >
                        {heading}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {inc.severity ? (
                          <span
                            className={cn(
                              "rounded-full border px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide",
                              severityClass(inc.severity),
                            )}
                          >
                            {inc.severity}
                          </span>
                        ) : null}
                        {inc.status ? (
                          <span
                            className={cn(
                              "font-semibold uppercase tracking-wide text-[10px]",
                              statusClass(inc.status),
                            )}
                          >
                            {inc.status}
                          </span>
                        ) : null}
                        {inc.location ? (
                          <span className="inline-flex items-center gap-0.5 truncate max-w-[10rem]">
                            <MapPin className="h-2.5 w-2.5" aria-hidden />
                            {inc.location}
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <span className="shrink-0 text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                      {ts}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            goToIncidents();
          }}
          className="mt-2 flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline self-start"
        >
          {t("dashboard.incidents.view_all") || "View all incidents"}
          <ArrowRight className="h-3.5 w-3.5" aria-hidden />
        </button>
      </CardContent>
    </Card>
  );
}

/* -----------------------------------------------------------------------
 * Category-bucketed task cards (Urgent TOP 5 / Human Resources / Finance
 * / Maintenance).
 *
 * One generic component reads from /api/dashboard/category-tasks/?bucket=…
 * and renders the dashboard mockup: header with a colored icon + title,
 * an "in progress / done" filter chip pair, a list of rows
 * (title + assignee + status pill), and a "More v" affordance that
 * deep-links to the relevant page.
 *
 * Incoming items are pre-classified into a task or staff request into a
 * category (HR, FINANCE, MAINTENANCE, MEETING, …) on ingest, so the
 * widgets are pure indexed reads - no LLM round-trip on the dashboard
 * polling path.
 * ---------------------------------------------------------------------*/

type CategoryWidgetTone =
  // Each tone gives us coordinated icon-bg / accent / link colors so all
  // cards share the same shape and only the hue differs. Keeps the
  // dashboard visually calm even with five list-style cards stacked.
  // ``slate`` is reserved for the catch-all miscellaneous lane - neutral
  // so it doesn't compete with the named categories visually.
  | "rose"
  | "violet"
  | "emerald"
  | "amber"
  | "sky"
  | "slate";

const CATEGORY_TONE: Record<CategoryWidgetTone, {
  iconBg: string;
  iconText: string;
  link: string;
}> = {
  rose: {
    iconBg: "bg-rose-500/12",
    iconText: "text-rose-600 dark:text-rose-400",
    link: "text-rose-600 dark:text-rose-400",
  },
  violet: {
    iconBg: "bg-violet-500/12",
    iconText: "text-violet-600 dark:text-violet-400",
    link: "text-violet-600 dark:text-violet-400",
  },
  emerald: {
    iconBg: "bg-emerald-500/12",
    iconText: "text-emerald-600 dark:text-emerald-400",
    link: "text-emerald-600 dark:text-emerald-400",
  },
  amber: {
    iconBg: "bg-amber-500/12",
    iconText: "text-amber-600 dark:text-amber-400",
    link: "text-amber-600 dark:text-amber-400",
  },
  sky: {
    iconBg: "bg-sky-500/12",
    iconText: "text-sky-600 dark:text-sky-400",
    link: "text-sky-600 dark:text-sky-400",
  },
  slate: {
    iconBg: "bg-slate-500/12",
    iconText: "text-slate-600 dark:text-slate-300",
    link: "text-slate-600 dark:text-slate-300",
  },
};

type CategoryTasksFilter = "open" | "in_progress" | "done";

// MIME-style drag payload type so we can roundtrip a row's identity
// across HTML5 ``DataTransfer``. We deliberately use a custom MIME so
// other native drops (text, URLs, files dragged from the OS) don't
// accidentally trigger our drop-handler - Chrome / Safari only fire
// ``dragenter`` / ``drop`` on a target that has a matching MIME or
// when ``preventDefault`` is called on dragover.
const ROW_DRAG_MIME = "application/x-mizan-dashboard-row";

interface RowDragPayload {
  id: string;
  kind: import("@/lib/types").DashboardTaskDemandItem["kind"];
  sourceTarget: import("@/lib/types").WidgetDropTarget | string;
  /** Title is included so we can render a meaningful toast on success
   *  without re-fetching the row. */
  title: string;
}

// ---------------------------------------------------------------------------
// Global drag session store
// ---------------------------------------------------------------------------
// HTML5 DataTransfer won't let us *read* the payload during ``dragover``
// (only the list of types), so sibling widgets have no way to know which
// bucket a drag came from until the user drops. That led to a confusing
// UX where the source card also lit up as a drop target the moment the
// cursor re-entered it, and sibling cards stayed inert until hovered.
//
// We fix that with a tiny module-level pub/sub that every CategoryTasksCard
// subscribes to via ``useSyncExternalStore``. When a row drag starts we
// publish ``{ active: true, sourceTarget, title }``; every card re-renders
// and can now tell if it's a valid drop target (different bucket) and
// surface a clear "drop here" affordance *before* the user hovers.
//
// This is a render-time concern (styling), never a source of truth for the
// drop operation itself - the actual payload still rides on DataTransfer
// so OS-level cross-window drags remain possible.
interface DragSessionState {
  active: boolean;
  sourceTarget: string | null;
  title: string;
  itemId: string;
}

const _emptyDragSession: DragSessionState = {
  active: false,
  sourceTarget: null,
  title: "",
  itemId: "",
};

let _dragSession: DragSessionState = _emptyDragSession;
const _dragListeners = new Set<() => void>();

function _publishDragSession(next: DragSessionState) {
  _dragSession = next;
  _dragListeners.forEach((fn) => {
    try { fn(); } catch { /* listener errors don't abort others */ }
  });
}

function _subscribeDragSession(cb: () => void) {
  _dragListeners.add(cb);
  return () => { _dragListeners.delete(cb); };
}

function _getDragSession() {
  return _dragSession;
}

function useDragSession(): DragSessionState {
  return React.useSyncExternalStore(
    _subscribeDragSession,
    _getDragSession,
    _getDragSession,
  );
}

function isDashboardTaskDraggable(item: DashboardTaskDemandItem): boolean {
  const kind = item.kind || (item.raw_status ? "staff_request" : "dashboard");
  if (kind !== "dashboard") return false;
  return item.status !== "COMPLETED" && item.status !== "CANCELLED";
}

function isCustomDropTarget(target: string): boolean {
  return target.startsWith(CUSTOM_WIDGET_PREFIX);
}

function resolveRowKind(
  payload: RowDragPayload,
): NonNullable<DashboardTaskDemandItem["kind"]> {
  return payload.kind || "dashboard";
}

function canAcceptBucketDrop(
  payload: RowDragPayload,
  target: string,
  t: (key: string, options?: Record<string, string | number> | string) => string,
): { ok: boolean; message?: string } {
  const kind = resolveRowKind(payload);

  if (isCustomDropTarget(target) || target === "tasks_demands") {
    if (kind === "invoice") {
      return {
        ok: false,
        message:
          t("dashboard.category_tasks.bucket_move_invoice_hint") ||
          "Invoices stay in Finance. Use Mark paid or Mark voided instead.",
      };
    }
    if (kind === "staff_request") {
      return {
        ok: false,
        message:
          t("dashboard.category_tasks.bucket_move_staff_to_custom_hint") ||
          "Staff requests move between category widgets only - not custom tiles.",
      };
    }
    if (kind === "scheduling") {
      return {
        ok: false,
        message:
          t("dashboard.category_tasks.bucket_move_scheduling_hint") ||
          "Scheduled tasks can't be moved from the dashboard.",
      };
    }
    return { ok: true };
  }

  if (kind === "invoice") {
    if (target !== "finance") {
      return {
        ok: false,
        message:
          t("dashboard.category_tasks.bucket_move_invoice_hint") ||
          "Invoices stay in Finance. Use Mark paid or Mark voided instead.",
      };
    }
    return { ok: true };
  }

  if (kind === "scheduling") {
    return {
      ok: false,
      message:
        t("dashboard.category_tasks.bucket_move_scheduling_hint") ||
        "Scheduled tasks can't be moved from the dashboard.",
    };
  }

  return { ok: true };
}

function WidgetDropCaptureOverlay({
  active,
  dropHandlers,
}: {
  active: boolean;
  dropHandlers: {
    onDrop: (e: React.DragEvent<HTMLDivElement>) => void;
    onDragOver: (e: React.DragEvent<HTMLDivElement>) => void;
    onDragEnter: (e: React.DragEvent<HTMLDivElement>) => void;
    onDragLeave: (e: React.DragEvent<HTMLDivElement>) => void;
  };
}) {
  if (!active) return null;
  return (
    <div
      className="absolute inset-0 z-30 rounded-[inherit]"
      {...dropHandlers}
      aria-hidden
    />
  );
}

function invalidateWidgetTaskQueries(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: ["dashboard", "tasks-demands", 5] });
  qc.invalidateQueries({ queryKey: ["dashboard", "operations-live"] });
  qc.invalidateQueries({
    predicate: (q) =>
      Array.isArray(q.queryKey) &&
      q.queryKey[0] === "dashboard" &&
      (q.queryKey[1] === "category-tasks" ||
        q.queryKey[1] === "custom-widget-tasks"),
  });
  qc.invalidateQueries({ queryKey: ["dashboard", "summary"] });
}

function useWidgetDropZone(
  target: string,
  onDrop: (payload: RowDragPayload) => void,
  options?: { isPending?: boolean },
) {
  const [isDropTarget, setIsDropTarget] = React.useState(false);
  const [justReceivedDrop, setJustReceivedDrop] = React.useState(false);
  const dragSession = useDragSession();
  const isValidDropTarget =
    dragSession.active && dragSession.sourceTarget !== target;
  const isSourceTarget =
    dragSession.active && dragSession.sourceTarget === target;

  const onDropRow = React.useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDropTarget(false);
      const raw = e.dataTransfer.getData(ROW_DRAG_MIME);
      if (!raw) return;
      let payload: RowDragPayload | null = null;
      try {
        payload = JSON.parse(raw) as RowDragPayload;
      } catch {
        return;
      }
      if (!payload?.id || payload.sourceTarget === target) return;
      onDrop(payload);
      setJustReceivedDrop(true);
      window.setTimeout(() => setJustReceivedDrop(false), 900);
    },
    [onDrop, target],
  );

  const onDragOverRow = React.useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      const types = e.dataTransfer.types;
      if (!types || !Array.from(types).includes(ROW_DRAG_MIME)) return;
      const sourceTarget = _getDragSession().sourceTarget;
      if (sourceTarget === target) {
        e.preventDefault();
        e.dataTransfer.dropEffect = "none";
        return;
      }
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      if (!isDropTarget) setIsDropTarget(true);
    },
    [isDropTarget, target],
  );

  const onDragLeaveRow = React.useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      const related = e.relatedTarget as Node | null;
      if (related && e.currentTarget.contains(related)) return;
      setIsDropTarget(false);
    },
    [],
  );

  const cardClassName = cn(
    isValidDropTarget &&
    !isDropTarget &&
    "ring-2 ring-dashed ring-emerald-300/70 dark:ring-emerald-500/50 ring-offset-1 ring-offset-background",
    isDropTarget &&
    "ring-2 ring-primary/70 ring-offset-2 ring-offset-background shadow-xl scale-[1.015] bg-emerald-50/40 dark:bg-emerald-950/20",
    isSourceTarget && "opacity-70",
    justReceivedDrop &&
    "ring-2 ring-emerald-500/80 ring-offset-2 ring-offset-background shadow-lg",
    options?.isPending && "opacity-90",
  );

  return {
    cardClassName,
    isDropTarget,
    isValidDropTarget,
    isSourceTarget,
    dropLabel: target,
    dropHandlers: {
      onDrop: onDropRow,
      onDragOver: onDragOverRow,
      onDragEnter: onDragOverRow,
      onDragLeave: onDragLeaveRow,
    },
  };
}

function bindTaskRowDragHandlers(opts: {
  item: DashboardTaskDemandItem;
  sourceTarget: string;
  draggable: boolean;
  onDragStateChange?: (id: string | null) => void;
}) {
  const { item, sourceTarget, draggable, onDragStateChange } = opts;
  return {
    draggable,
    onDragStart: (e: React.DragEvent<HTMLLIElement>) => {
      if (!draggable) return;
      const payload: RowDragPayload = {
        id: item.id,
        kind: item.kind,
        sourceTarget,
        title: item.title,
      };
      e.dataTransfer.setData(ROW_DRAG_MIME, JSON.stringify(payload));
      e.dataTransfer.effectAllowed = "move";
      try {
        const ghost = buildDragImage(item.title || "Moving…");
        e.dataTransfer.setDragImage(ghost, 14, 14);
        window.setTimeout(() => ghost.remove(), 0);
      } catch {
        /* keep default drag image */
      }
      _publishDragSession({
        active: true,
        sourceTarget,
        title: item.title || "",
        itemId: item.id,
      });
      onDragStateChange?.(item.id);
    },
    onDragEnd: () => {
      _publishDragSession(_emptyDragSession);
      onDragStateChange?.(null);
    },
  };
}

// Build a floating "chip" element as the drag image so the cursor carries
// a branded preview of the row instead of a full-width opaque clone of the
// <li>. The element is appended to the body, handed to ``setDragImage``,
// then removed on the next tick (the browser has already snapshotted it
// at that point - GIF-like, the snapshot doesn't track DOM changes).
function buildDragImage(title: string): HTMLElement {
  const chip = document.createElement("div");
  chip.textContent = title;
  // Inline styles (not a class) so we don't depend on Tailwind being
  // computed for a transient, detached element. These deliberately mirror
  // the primary/emerald palette used throughout the dashboard.
  Object.assign(chip.style, {
    position: "fixed",
    top: "-9999px",
    left: "-9999px",
    padding: "6px 12px",
    borderRadius: "8px",
    background: "linear-gradient(135deg, #10b981 0%, #059669 100%)",
    color: "white",
    fontSize: "13px",
    fontWeight: "600",
    fontFamily:
      "system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    boxShadow:
      "0 10px 25px -5px rgba(16, 185, 129, 0.4), 0 4px 6px -2px rgba(0, 0, 0, 0.05)",
    whiteSpace: "nowrap",
    maxWidth: "260px",
    overflow: "hidden",
    textOverflow: "ellipsis",
    pointerEvents: "none",
  } as CSSStyleDeclaration);
  document.body.appendChild(chip);
  return chip;
}

/** Deep-link from a category widget row into the staff-requests command centre. */
function staffStatusFromWidgetItem(item: DashboardTaskDemandItem): string | null {
  if (item.raw_status) return item.raw_status;
  switch (item.pill_status) {
    case "ESCALATED":
      return "ESCALATED";
    case "WAITING_ON":
      return "WAITING_ON";
    case "ASSIGNED":
    case "IN_PROGRESS":
      return "APPROVED";
    default:
      return null;
  }
}

function buildInboxRowDetailHref(opts: { lane?: string; priority?: string }) {
  return (item: DashboardTaskDemandItem) => {
    const kind =
      item.kind ||
      (item.raw_status ? "staff_request" : undefined) ||
      "dashboard";

    // dashboard.Task rows (Operations, Tasks & Demands, custom tiles)
    // live outside the staff-request inbox - open the task detail pane directly.
    if (kind === "dashboard" || kind === "scheduling") {
      return tasksDemandsDetailHref({ ...item, kind });
    }

    const params = new URLSearchParams();
    if (opts.lane) params.set("lane", opts.lane);
    if (opts.priority) params.set("priority", opts.priority);

    if (kind === "staff_request") {
      const status = staffStatusFromWidgetItem(item);
      if (status && status !== "PENDING") {
        params.set("status", status);
      }
      const qs = params.toString();
      return `/dashboard/staff-requests/${item.id}${qs ? `?${qs}` : ""}`;
    }

    if (kind === "invoice") {
      return `/dashboard/operations/live?task=${item.id}`;
    }

    // Legacy payloads without ``kind`` - still try the dashboard detail route.
    return tasksDemandsDetailHref({ ...item, kind: "dashboard" });
  };
}

function tasksDemandsDetailHref(row: DashboardTaskDemandItem): string {
  return `/dashboard/operations/live?task=${row.id}`;
}

function CategoryTasksCard({
  cardBase,
  cardHeaderBase,
  t,
  navigate,
  bucket,
  titleKey,
  icon: Icon,
  tone,
  /**
   * URL the "More" footer + whole-card click navigate to. Should be a
   * deep-link to the page where the manager can see the full list for
   * this bucket (e.g. /dashboard/staff-requests?category=HR).
   */
  moreHref,
  /** When set, clicking a row opens this URL instead of only the list page. */
  rowDetailHref,
}: {
  cardBase: string;
  cardHeaderBase: string;
  t: (key: string, options?: Record<string, string | number> | string) => string;
  navigate: NavigateFunction;
  bucket: import("@/lib/types").CategoryTaskBucket;
  titleKey: string;
  icon: LucideIcon;
  tone: CategoryWidgetTone;
  moreHref: string;
  rowDetailHref?: (item: DashboardTaskDemandItem) => string;
}) {
  const [filter, setFilter] = useState<CategoryTasksFilter>("open");
  // Track whether a row from *another* widget is hovering this card
  // so we can highlight the drop zone. We don't highlight on
  // self-drops (same source/target bucket) because that would be a
  // no-op move and the visual change would be misleading. We also
  // track a per-row "dragging" id so the source widget can fade the
  // row that's leaving.
  const [isDropTarget, setIsDropTarget] = useState(false);
  const [draggingRowId, setDraggingRowId] = useState<string | null>(null);
  // Brief success pulse after a successful incoming drop so the manager
  // sees the landing confirmed visually on top of the toast.
  const [justReceivedDrop, setJustReceivedDrop] = useState(false);
  const [proofPreview, setProofPreview] = useState<AttachmentViewerState | null>(
    null,
  );
  // Global drag session (sibling-aware): tells this card whether *any*
  // drag is in progress and which bucket it came from. Used to light up
  // every valid drop target at once - not just the one under the cursor.
  const dragSession = useDragSession();
  const isValidDropTarget =
    dragSession.active && dragSession.sourceTarget !== bucket;
  const isSourceBucket =
    dragSession.active && dragSession.sourceTarget === bucket;
  const qc = useQueryClient();
  const queryKey = useMemo(
    () => ["dashboard", "category-tasks", bucket, 5] as const,
    [bucket],
  );
  const { data, isLoading, isError, refetch, isFetching } = useQuery<
    import("@/lib/types").CategoryTasksResponse
  >({
    queryKey,
    queryFn: () => api.getDashboardCategoryTasks(bucket, 5),
    // Match the existing tasks_demands cadence - dashboards cluster
    // multiple of these widgets, so we keep them in sync.
    refetchInterval: 60_000,
    staleTime: 30_000,
    retry: 2,
    retryDelay: (attempt) => Math.min(1500 * 2 ** attempt, 6000),
    refetchOnMount: "always",
  });

  // Inline status flip - every row in the widget can be marked
  // pending / in progress / done / cancelled (or paid / voided for an
  // invoice) directly from the card so the manager doesn't have to
  // open the inbox detail page just to close a ticket. The unified
  // backend endpoint figures out which model owns the row id and
  // applies the correct transition.
  const statusMutation = useMutation({
    mutationFn: ({
      id,
      nextStatus,
    }: {
      id: string;
      nextStatus: DashboardTaskDemandItem["status"];
    }) => api.updateDashboardTaskStatus(id, nextStatus),
    onSuccess: () => {
      // Bust the bucket query and the global tasks-demands feed so
      // every widget that surfaces this row picks up the new status
      // on the next render - no stale "Pending" pill.
      qc.invalidateQueries({ queryKey });
      invalidateWidgetTaskQueries(qc);
    },
    onError: (err: unknown) => {
      const msg =
        err instanceof Error
          ? err.message
          : "Couldn't update status. Try again.";
      toast.error(msg);
    },
  });

  const validateMutation = useMutation({
    mutationFn: (id: string) => api.validateDashboardTask(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey });
      invalidateWidgetTaskQueries(qc);
      toast.success(t("generic.toast.marked_as_validated"));
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : "Could not validate");
    },
  });

  const chaseMutation = useMutation({
    mutationFn: (item: DashboardTaskDemandItem) =>
      api.chaseOperationalRecord({
        record_id: item.id,
        record_type: item.kind === "dashboard" ? "dashboard_task" : "staff_request",
      }),
    onSuccess: (data) => {
      toast.success(data?.message_for_user || "WhatsApp follow-up sent");
    },
    onError: (err: unknown) => {
      const msg =
        err instanceof Error
          ? err.message
          : "Could not send follow-up";
      toast.error(msg);
    },
  });

  // Drag-and-drop "move row to this bucket" mutation. Triggered when
  // a row from a *different* widget is dropped here. We invalidate
  // every category bucket query (not just source + target) because
  // a category move can ripple - e.g. an URGENT bump leaves the row
  // in its original category widget too, so every card needs to
  // refresh its "urgent" count.
  const bucketMutation = useMutation({
    mutationFn: ({
      id,
      payload,
      column,
    }: {
      id: string;
      payload: RowDragPayload;
      column: CategoryTasksFilter;
    }) => api.updateDashboardTaskBucket(id, bucket, column),
    onSuccess: (_data, variables) => {
      invalidateWidgetTaskQueries(qc);
      // Staff Inbox lists *all* categories - a bucket move from any
      // widget (including from the inbox itself) should refresh the
      // inbox preview so the row's category pill updates and a row
      // moved out of the inbox via DnD doesn't linger in the UI.
      qc.invalidateQueries({
        predicate: (q) =>
          Array.isArray(q.queryKey) &&
          q.queryKey[0] === "staff-requests-inbox-widget",
      });
      // Confirmation toast - the row's title is in the payload so we
      // can render something specific ("Moved 'Pay butchers invoice'
      // to Finance") rather than a generic "Saved".
      toast.success(
        t("dashboard.category_tasks.bucket_move_success").replace(
          "{title}",
          variables.payload.title || t("dashboard.category_tasks.this_item"),
        ),
      );
      // Flash a soft emerald pulse on the receiving card so the manager
      // sees the row land even if the toast stack is out of view.
      setJustReceivedDrop(true);
      window.setTimeout(() => setJustReceivedDrop(false), 900);
    },
    onError: (err: unknown) => {
      // The backend returns user-readable messages for the rejection
      // cases (invoice can't move, custom-category task, etc.) - we
      // surface those verbatim so the manager understands why.
      const msg =
        err instanceof Error
          ? err.message
          : t("dashboard.category_tasks.bucket_move_error");
      toast.error(msg);
    },
  });

  // Centralised drop-handler for the card. We pull the payload out of
  // ``DataTransfer``, validate it's actually one of our rows, and
  // short-circuit on a same-bucket drop so we don't fire a useless
  // PATCH when the user just dropped the row back where it came from.
  const onDropRow = React.useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDropTarget(false);
      const raw = e.dataTransfer.getData(ROW_DRAG_MIME);
      if (!raw) return;
      let payload: RowDragPayload | null = null;
      try {
        payload = JSON.parse(raw) as RowDragPayload;
      } catch {
        return;
      }
      if (!payload?.id) return;
      if (payload.sourceTarget === bucket) {
        // No-op: dropped on the same widget the drag started in.
        return;
      }
      const check = canAcceptBucketDrop(payload, bucket, t);
      if (!check.ok) {
        toast.error(check.message);
        return;
      }
      bucketMutation.mutate({ id: payload.id, payload, column: filter });
    },
    [bucket, bucketMutation, filter],
  );

  const onDragOverRow = React.useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      // ``preventDefault`` is required to make this element a valid
      // drop target - without it, ``drop`` never fires.
      const types = e.dataTransfer.types;
      if (!types || !Array.from(types).includes(ROW_DRAG_MIME)) return;
      // Self-drop guard: if the drag originated in THIS bucket, do NOT
      // render the "drop here" affordance - releasing here would be a
      // no-op and the ring would lie about the outcome. We still call
      // preventDefault so the drop event fires and the handler can
      // silently no-op (vs the browser bouncing back to origin), but
      // we keep the visual state unchanged.
      const sourceTarget = _getDragSession().sourceTarget;
      if (sourceTarget === bucket) {
        e.preventDefault();
        e.dataTransfer.dropEffect = "none";
        return;
      }
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      if (!isDropTarget) setIsDropTarget(true);
    },
    [isDropTarget, bucket],
  );

  const onDragLeaveRow = React.useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      // ``dragleave`` fires for child enter/exit too. Only reset when
      // the cursor actually leaves the card boundary (relatedTarget
      // is null or outside the card).
      const related = e.relatedTarget as Node | null;
      if (related && e.currentTarget.contains(related)) return;
      setIsDropTarget(false);
    },
    [],
  );

  const toneClasses = CATEGORY_TONE[tone];
  const activeItems: DashboardTaskDemandItem[] = data?.items ?? [];

  const itemIsInProgress = useCallback((it: DashboardTaskDemandItem) => {
    if (it.status === "IN_PROGRESS") return true;
    const pill = (it.pill_status || "").toUpperCase();
    return ["IN_PROGRESS", "ASSIGNED", "WAITING_ON", "ESCALATED"].includes(pill);
  }, []);

  const pendingItems = useMemo(
    () => sortByAttention(activeItems.filter((it) => !itemIsInProgress(it))),
    [activeItems, itemIsInProgress],
  );
  const inProgressItems = useMemo(
    () => sortByAttention(activeItems.filter(itemIsInProgress)),
    [activeItems, itemIsInProgress],
  );

  const items: DashboardTaskDemandItem[] = useMemo(() => {
    if (!data) return [];
    if (filter === "done") return data.completed ?? [];
    if (filter === "in_progress") return inProgressItems;
    return pendingItems;
  }, [data, filter, inProgressItems, pendingItems]);

  const counts = data?.counts ?? { open: 0, in_progress: 0, completed: 0 };
  const donePct = percentDone(counts);
  const attentionItem = filter === "done" ? null : topAttentionItem([...pendingItems, ...inProgressItems]);

  // New tasks land as Pending (open lane). If the manager left
  // "in progress" selected from a prior visit, the card looks empty
  // even though open items exist - snap back to the open lane.
  React.useEffect(() => {
    if (filter !== "in_progress" || !data) return;
    const openCount = data.counts?.open ?? 0;
    const inProgCount = data.counts?.in_progress ?? 0;
    if (openCount > 0 && inProgCount === 0 && inProgressItems.length === 0) {
      setFilter("open");
    }
  }, [data, filter, inProgressItems.length]);

  React.useEffect(() => {
    if (filter !== "open" || !data) return;
    if (pendingItems.length === 0 && inProgressItems.length > 0) {
      setFilter("in_progress");
    }
  }, [data, filter, pendingItems.length, inProgressItems.length]);

  const activeTotal =
    filter === "done"
      ? counts.completed
      : filter === "in_progress"
        ? counts.in_progress
        : counts.open;
  const previewItems = items.slice(0, WIDGET_TASK_PREVIEW_LIMIT);
  const showMoreFooter =
    activeTotal > WIDGET_TASK_PREVIEW_LIMIT || items.length > WIDGET_TASK_PREVIEW_LIMIT;

  const goMore = React.useCallback(() => {
    // Preserve the widget's status filter so "More" matches what the manager
    // is looking at (e.g. In progress → inbox In progress, not empty Pending).
    try {
      const hashIdx = moreHref.indexOf("#");
      const withoutHash = hashIdx >= 0 ? moreHref.slice(0, hashIdx) : moreHref;
      const [path, rawQs = ""] = withoutHash.split("?");
      const params = new URLSearchParams(rawQs);
      if (filter === "in_progress") {
        params.set("status", "APPROVED");
      } else if (filter === "done") {
        params.set("status", "CLOSED");
      } else if (!params.has("status")) {
        params.set("status", "PENDING");
      }
      const qs = params.toString();
      navigate(qs ? `${path}?${qs}` : path);
    } catch {
      navigate(moreHref);
    }
  }, [navigate, moreHref, filter]);

  return (
    <Card
      className={cn(
        cardBase,
        "flex flex-col transition-all relative",
        // Tier 1 - global "a drag is in progress and you can drop me
        // here" affordance. Shows as soon as any row starts dragging
        // from a different bucket, before the user hovers this card.
        // A soft dashed emerald border signals receptivity without
        // yelling. We don't apply this to the source bucket (that
        // would be misleading - dropping back yourself is a no-op).
        isValidDropTarget &&
        !isDropTarget &&
        "ring-2 ring-dashed ring-emerald-300/70 dark:ring-emerald-500/50 ring-offset-1 ring-offset-background",
        // Tier 2 - cursor is currently over this card, so it's the
        // row's live destination. Solid ring + lift so the manager
        // knows releasing here commits the move.
        isDropTarget &&
        "ring-2 ring-primary/70 ring-offset-2 ring-offset-background shadow-xl scale-[1.015] bg-emerald-50/40 dark:bg-emerald-950/20",
        // Source-bucket affordance - a gentle dim so the manager sees
        // "this is where the row is leaving from". Deliberately not a
        // drop-target ring.
        isSourceBucket && "opacity-70",
        // Success pulse after a successful incoming drop.
        justReceivedDrop &&
        "ring-2 ring-emerald-500/80 ring-offset-2 ring-offset-background shadow-lg",
        bucketMutation.isPending && "opacity-90",
      )}
      onDrop={onDropRow}
      onDragOver={onDragOverRow}
      onDragEnter={onDragOverRow}
      onDragLeave={onDragLeaveRow}
      aria-dropeffect={isDropTarget ? "move" : undefined}
    >
      <WidgetDropCaptureOverlay
        active={isValidDropTarget || isDropTarget}
        dropHandlers={{
          onDrop: onDropRow,
          onDragOver: onDragOverRow,
          onDragEnter: onDragOverRow,
          onDragLeave: onDragLeaveRow,
        }}
      />
      {/* "Drop to move to <Category>" pill - shown only on the live
          drop-target card. Gives the manager a direct-manipulation
          confirmation of what will happen on release so they don't
          have to guess based on which card has the stronger ring. */}
      {isDropTarget ? (
        <div
          className="pointer-events-none absolute left-1/2 -top-3 -translate-x-1/2 z-10 flex items-center gap-1.5 rounded-full bg-primary px-3 py-1 text-[11px] font-semibold text-white shadow-lg animate-in fade-in slide-in-from-top-1 duration-150"
          aria-hidden
        >
          <span>↓</span>
          <span>
            {(
              t("dashboard.category_tasks.drop_here_hint") ||
              "Drop to move to {bucket}"
            ).replace("{bucket}", t(titleKey))}
          </span>
        </div>
      ) : null}
      <CardHeader className={cn(cardHeaderBase, "!flex-col !items-stretch gap-2 !space-y-0")}>
        <div className="flex w-full min-w-0 items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <div
              className={cn(
                "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                toneClasses.iconBg,
                toneClasses.iconText,
              )}
            >
              <Icon className="h-4 w-4" aria-hidden />
            </div>
            <CardTitle className="text-sm md:text-base font-bold text-slate-900 dark:text-white tracking-tight leading-snug line-clamp-2">
              {t(titleKey)}
            </CardTitle>
          </div>
          <WidgetPercentChip pct={donePct} />
        </div>
        {/* Filter chip pair — second row so the % stays on the title line. */}
        <div className="flex flex-wrap items-center justify-end gap-1">
          <CategoryFilterChip
            active={filter === "in_progress"}
            count={counts.in_progress}
            onClick={(e) => {
              e.stopPropagation();
              setFilter((cur) => (cur === "in_progress" ? "open" : "in_progress"));
            }}
            label={t("dashboard.category_tasks.filter_in_progress")}
            tone="sky"
          />
          <CategoryFilterChip
            active={filter === "done"}
            count={counts.completed}
            onClick={(e) => {
              e.stopPropagation();
              setFilter((cur) => (cur === "done" ? "open" : "done"));
            }}
            label={t("dashboard.category_tasks.filter_done")}
            tone="emerald"
          />
        </div>
      </CardHeader>

      <CardContent
        className="flex min-h-0 flex-1 flex-col pt-1 pb-3 px-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Status strip - at-a-glance counts so the manager doesn't have
            to skim every row to spot trouble. Rendered only when there's
            something to call out (overdue / waiting / escalated / new);
            otherwise the area collapses and the list gets the full
            vertical space. */}
        {!isLoading && !isError ? (
          <>
            <ManagerAttentionCallout
              item={attentionItem}
              label={t("dashboard.widget.needs_attention", { defaultValue: "Needs attention:" })}
            />
            <CategoryStatusStrip
              counts={counts}
              filter={filter}
              t={t}
              onSelect={(next) => setFilter(next)}
            />
          </>
        ) : null}
        <div className="flex-1 min-h-0 overflow-y-auto -mx-1 px-1">
          {isLoading ? (
            <div className="py-6 text-center text-sm text-slate-400">
              {t("dashboard.category_tasks.loading")}
            </div>
          ) : isError ? (
            <div className="py-6 flex flex-col items-center gap-2 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {t("dashboard.category_tasks.error")}
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 px-3 text-xs"
                onClick={(e) => {
                  e.stopPropagation();
                  refetch();
                }}
                disabled={isFetching}
              >
                {t("dashboard.category_tasks.retry")}
              </Button>
            </div>
          ) : items.length === 0 ? (
            <div className="py-8 text-center">
              <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800/60 text-slate-400">
                <Icon className="h-5 w-5" aria-hidden />
              </div>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {filter === "in_progress" && pendingItems.length > 0
                  ? t("dashboard.category_tasks.empty_in_progress_with_open", {
                    defaultValue: "{{count}} open items are still pending - nothing marked in progress yet.",
                    count: pendingItems.length,
                  })
                  : t(
                    filter === "done"
                      ? "dashboard.category_tasks.empty_done"
                      : "dashboard.category_tasks.empty_open",
                  )}
              </p>
              {filter === "in_progress" && pendingItems.length > 0 ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="mt-3 h-8 text-xs"
                  onClick={(e) => {
                    e.stopPropagation();
                    setFilter("open");
                  }}
                >
                  {t("dashboard.category_tasks.view_all_open", {
                    defaultValue: "View all open ({{count}})",
                    count: pendingItems.length,
                  })}
                </Button>
              ) : null}
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {previewItems.map((it) => (
                <CategoryTaskRow
                  key={it.id}
                  item={it}
                  t={t}
                  sourceTarget={bucket}
                  isDragging={draggingRowId === it.id}
                  onDragStateChange={setDraggingRowId}
                  onStatusChange={(nextStatus) =>
                    statusMutation.mutate({ id: it.id, nextStatus })
                  }
                  onValidate={
                    it.kind === "dashboard"
                      ? () => validateMutation.mutate(it.id)
                      : undefined
                  }
                  onChase={
                    it.status !== "COMPLETED" && it.status !== "CANCELLED"
                      ? () => chaseMutation.mutate(it)
                      : undefined
                  }
                  isPendingId={
                    (statusMutation.isPending && statusMutation.variables?.id === it.id) ||
                      (validateMutation.isPending && validateMutation.variables === it.id) ||
                      (chaseMutation.isPending && chaseMutation.variables?.id === it.id)
                      ? it.id
                      : null
                  }
                  onRowNavigate={
                    rowDetailHref
                      ? () => navigate(rowDetailHref(it))
                      : undefined
                  }
                  onOpenProofMedia={
                    it.proof_media_url
                      ? () => {
                        const url =
                          resolveStoredMediaUrl(it.proof_media_url!, BACKEND_URL) ||
                          it.proof_media_url!;
                        setProofPreview({
                          url,
                          name: it.title,
                          label: "picture",
                        });
                      }
                      : undefined
                  }
                />
              ))}
            </ul>
          )}
        </div>

        {/* Footer "More" when the bucket has more rows than the preview. */}
        {showMoreFooter ? (
          <WidgetTasksMoreFooter
            visible
            t={t}
            hiddenCount={Math.max(0, activeTotal - previewItems.length)}
            onClick={(e) => {
              e.stopPropagation();
              goMore();
            }}
          />
        ) : null}
      </CardContent>
      <AttachmentViewerModal
        open={!!proofPreview}
        onOpenChange={(open) => {
          if (!open) setProofPreview(null);
        }}
        attachment={proofPreview}
      />
    </Card>
  );
}

/**
 * Status strip under the attention callout. Open and in-progress counts
 * stay visible together so the manager can see both lanes without
 * switching filters first. Each chip selects that lane. Granular
 * signals (overdue, escalated, waiting, new) sit beside them when the
 * API reports any. The strip collapses when the bucket is empty.
 */
function CategoryStatusStrip({
  counts,
  filter,
  t,
  onSelect,
}: {
  counts: import("@/lib/types").CategoryTasksResponse["counts"];
  filter: CategoryTasksFilter;
  t: (key: string, options?: Record<string, string | number> | string) => string;
  onSelect: (next: CategoryTasksFilter) => void;
}) {
  // ``counts`` may come from older deployments without the granular
  // breakdown - coerce missing fields to 0 so we never render NaN.
  const overdue = counts.overdue ?? 0;
  const waitingOn = counts.waiting_on ?? 0;
  const escalated = counts.escalated ?? 0;
  const fresh = counts.new ?? 0;
  const open = counts.open ?? 0;
  const inProgress = counts.in_progress ?? 0;

  const hasBreakdown = overdue + waitingOn + escalated + fresh > 0;
  const hasWork = open + inProgress + (counts.completed ?? 0) > 0;

  // Nothing useful to show - return null so the card's vertical space
  // collapses cleanly to the list.
  if (!hasWork && !hasBreakdown) return null;

  return (
    <div className="mb-2.5 flex flex-wrap items-center gap-2">
      <CategoryLaneChip
        count={open}
        label={t("dashboard.category_tasks.strip_total_open")}
        active={filter === "open"}
        tone="amber"
        onClick={() => onSelect("open")}
      />
      <CategoryLaneChip
        count={inProgress}
        label={t("dashboard.category_tasks.strip_total_in_progress")}
        active={filter === "in_progress"}
        tone="sky"
        onClick={() => onSelect("in_progress")}
      />
      {overdue > 0 ? (
        <CategoryStatusChip
          label={t("dashboard.category_tasks.strip_overdue")}
          count={overdue}
          tone="red"
        />
      ) : null}
      {escalated > 0 ? (
        <CategoryStatusChip
          label={t("dashboard.category_tasks.strip_escalated")}
          count={escalated}
          tone="orange"
        />
      ) : null}
      {waitingOn > 0 ? (
        <CategoryStatusChip
          label={t("dashboard.category_tasks.strip_waiting")}
          count={waitingOn}
          tone="violet"
        />
      ) : null}
      {fresh > 0 ? (
        <CategoryStatusChip
          label={t("dashboard.category_tasks.strip_new")}
          count={fresh}
          tone="cyan"
        />
      ) : null}
    </div>
  );
}

function CategoryLaneChip({
  count,
  label,
  active,
  tone,
  onClick,
}: {
  count: number;
  label: string;
  active: boolean;
  tone: "amber" | "sky";
  onClick: () => void;
}) {
  const palette =
    tone === "amber"
      ? {
          idle:
            "border-amber-300 bg-amber-50 text-amber-900 shadow-sm dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100",
          active:
            "border-amber-400 bg-amber-100 text-amber-950 ring-2 ring-amber-300/80 shadow-md dark:border-amber-600 dark:bg-amber-900/50 dark:text-amber-50 dark:ring-amber-700/70",
        }
      : {
          idle:
            "border-sky-300 bg-sky-50 text-sky-900 shadow-sm dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-100",
          active:
            "border-sky-400 bg-sky-100 text-sky-950 ring-2 ring-sky-300/80 shadow-md dark:border-sky-600 dark:bg-sky-900/50 dark:text-sky-50 dark:ring-sky-700/70",
        };
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      aria-pressed={active}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold tracking-tight transition-colors",
        active ? palette.active : palette.idle,
      )}
    >
      <span className="text-sm tabular-nums leading-none">{count}</span>
      <span className="font-semibold">{label}</span>
    </button>
  );
}

function CategoryStatusChip({
  label,
  count,
  tone,
}: {
  label: string;
  count: number;
  tone: "red" | "orange" | "violet" | "cyan";
}) {
  const cls = {
    red:
      "bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-300",
    orange:
      "bg-orange-50 text-orange-700 dark:bg-orange-950/30 dark:text-orange-300",
    violet:
      "bg-violet-50 text-violet-700 dark:bg-violet-950/30 dark:text-violet-300",
    cyan:
      "bg-cyan-50 text-cyan-700 dark:bg-cyan-950/30 dark:text-cyan-300",
  }[tone];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold",
        cls,
      )}
    >
      <span className="tabular-nums">{count}</span>
      <span>{label}</span>
    </span>
  );
}

/** Header filter chip ("+ in progress" / "Done"). When inactive we show
 * the count next to the label as a faint tabular number; when active we
 * tint the chip in the bucket-appropriate hue. */
function CategoryFilterChip({
  active,
  count,
  onClick,
  label,
  tone,
}: {
  active: boolean;
  count: number;
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
  label: string;
  tone: "sky" | "emerald";
}) {
  const activeCls =
    tone === "sky"
      ? "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-900/50 dark:bg-sky-950/30 dark:text-sky-300"
      : "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300";
  const idleCls =
    "border-slate-200 bg-card text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800/60";
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "h-5 inline-flex items-center gap-1 rounded-full border px-2 text-[10px] font-semibold whitespace-nowrap transition-colors",
        active ? activeCls : idleCls,
      )}
      aria-pressed={active}
    >
      <span className="leading-none">{label}</span>
      {count > 0 ? (
        <span className="tabular-nums opacity-70">{count}</span>
      ) : null}
    </button>
  );
}

/** Task row used by every category widget. Renders, in order:
 *
 *   • Title (truncated, hover-tooltipped with the full string)
 *   • Optional ``ai_summary`` line (one-line gist of the request)
 *   • A meta strip: assignee chip · "•" · age label ("12m ago", "yesterday", …)
 *   • A small URGENT chip when ``priority === "URGENT"`` AND the row's pill
 *     isn't already red (so we don't double-stamp OVERDUE rows)
 *   • The granular status pill on the right - ALWAYS rendered, even when
 *     the backend's ``pill_status`` field is missing (we fall back to the
 *     coarse ``status`` so older responses still get a status indicator).
 */
function CategoryTaskRow({
  item,
  t,
  onStatusChange,
  onValidate,
  onChase,
  isPendingId,
  sourceTarget,
  isDragging,
  onDragStateChange,
  onRowNavigate,
  onOpenProofMedia,
}: {
  item: DashboardTaskDemandItem;
  t: (key: string, options?: Record<string, string | number> | string) => string;
  onStatusChange?: (nextStatus: DashboardTaskDemandItem["status"]) => void;
  onValidate?: () => void;
  onChase?: () => void;
  isPendingId?: string | null;
  sourceTarget?: import("@/lib/types").WidgetDropTarget | string;
  isDragging?: boolean;
  onDragStateChange?: (id: string | null) => void;
  onRowNavigate?: () => void;
  onOpenProofMedia?: () => void;
}) {
  const pill = statusPillClass(item.status, item.priority, item.pill_status);
  const assigneeLabel = item.assignee?.name?.trim()
    ? item.assignee.name.split(" ")[0]
    : t("dashboard.category_tasks.unassigned");
  const initials = item.assignee?.initials || "-";
  const showUrgentBadge =
    item.priority === "URGENT" &&
    item.pill_status !== "OVERDUE" &&
    item.pill_status !== "DUE_SOON" &&
    item.status !== "COMPLETED" &&
    item.status !== "CANCELLED";

  const isTerminal =
    item.status === "COMPLETED" || item.status === "CANCELLED";
  const isInvoice = item.kind === "invoice";
  const canEdit = !isTerminal && !!onStatusChange;
  const isPending = !!isPendingId && isPendingId === item.id;
  const needsValidation =
    !!item.requires_manager_validation && item.manager_validated !== true;
  const showValidated =
    !!item.requires_manager_validation && item.manager_validated === true;

  const quickCompleteLabel = isInvoice
    ? t("dashboard.category_tasks.action_mark_paid")
    : t("dashboard.category_tasks.action_mark_done");

  const stop = (e: React.SyntheticEvent) => e.stopPropagation();

  // Drag-and-drop wiring. We disable drag for terminal rows (already
  // done / cancelled) so a closed ticket can't be silently revived
  // in another bucket, and for invoices because the BE rejects any
  // cross-bucket move on those - letting the manager drag them would
  // just produce an error toast on every drop.
  const draggable = !isTerminal && !isInvoice && !!sourceTarget;
  const onRowDragStart = React.useCallback(
    (e: React.DragEvent<HTMLLIElement>) => {
      if (!draggable || !sourceTarget) return;
      const payload = {
        id: item.id,
        kind: item.kind,
        sourceTarget,
        title: item.title,
      };
      e.dataTransfer.setData(ROW_DRAG_MIME, JSON.stringify(payload));
      e.dataTransfer.effectAllowed = "move";
      // Replace the browser's default full-row drag image (an opaque
      // clone of the <li>) with a compact branded chip that follows
      // the cursor. Makes the drag feel like a proper UI gesture
      // instead of "I'm yanking a whole row across the screen".
      try {
        const ghost = buildDragImage(item.title || "Moving…");
        // Offset (14, 14) puts the chip just below-right of the
        // cursor so it doesn't cover the cursor hotspot.
        e.dataTransfer.setDragImage(ghost, 14, 14);
        // setDragImage snapshots the element at this instant -
        // remove the DOM node on the next tick to keep the page
        // clean.
        window.setTimeout(() => ghost.remove(), 0);
      } catch {
        // Safari/older-browser fallback: silently keep the default
        // drag image. Functionality is unchanged.
      }
      // Publish the drag session so *every* CategoryTasksCard can
      // light up as a valid drop target at once, not just the one
      // the user eventually hovers over.
      _publishDragSession({
        active: true,
        sourceTarget,
        title: item.title || "",
        itemId: item.id,
      });
      onDragStateChange?.(item.id);
    },
    [draggable, sourceTarget, item.id, item.kind, item.title, onDragStateChange],
  );
  const onRowDragEnd = React.useCallback(() => {
    // Always clear the global session on drag end - even on a failed
    // drop (user released outside any card) so sibling affordances
    // collapse back to idle state.
    _publishDragSession(_emptyDragSession);
    onDragStateChange?.(null);
  }, [onDragStateChange]);

  return (
    <li
      className={cn(
        "group/row flex flex-col gap-1.5 rounded-lg px-2 py-2 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-all",
        onRowNavigate && "cursor-pointer",
        // Subtle "you can drag this" affordance: a grab cursor on
        // hover so the manager realises the rows are interactive
        // even before they grab one.
        draggable && "cursor-grab active:cursor-grabbing",
        // Source-row ghost while dragging - a stronger fade plus a
        // dashed emerald outline and a "Moving…" watermark via
        // ``italic``. Makes it unambiguous that this row is the one
        // being carried, so the manager isn't confused by the chip
        // that also floats with the cursor.
        isDragging &&
        "opacity-35 border border-dashed border-emerald-400/70 bg-emerald-50/40 dark:bg-emerald-950/20 italic",
      )}
      draggable={draggable}
      onClick={
        onRowNavigate
          ? (e) => {
            e.stopPropagation();
            onRowNavigate();
          }
          : undefined
      }
      onDragStart={onRowDragStart}
      onDragEnd={onRowDragEnd}
      aria-grabbed={isDragging || undefined}
      aria-label={
        draggable
          ? t("dashboard.category_tasks.row_draggable_aria").replace(
            "{title}",
            item.title,
          )
          : undefined
      }
    >
      <div className="min-w-0 w-full space-y-0.5">
        <div className="flex items-start gap-2 min-w-0 w-full">
          <div
            className="min-w-0 flex-1 text-[13px] font-medium text-slate-900 dark:text-white line-clamp-2 break-words"
            title={item.title}
          >
            {item.title}
          </div>
          {showUrgentBadge ? (
            <span
              className="shrink-0 inline-flex items-center rounded-sm border border-red-200 bg-red-50 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300"
              title={t("dashboard.category_tasks.priority_urgent")}
            >
              {t("dashboard.category_tasks.priority_urgent_short")}
            </span>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0">
          {needsValidation ? (
            <span className="shrink-0 inline-flex items-center rounded-sm border border-amber-200 bg-amber-50 px-1 py-px text-[9px] font-semibold text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
              {item.validation_label || t("dashboard.category_tasks.not_validated")}
            </span>
          ) : null}
          {showValidated ? (
            <span className="shrink-0 inline-flex items-center rounded-sm border border-emerald-200 bg-emerald-50 px-1 py-px text-[9px] font-semibold text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
              {t("dashboard.category_tasks.validated")}
            </span>
          ) : null}
          {item.require_photo_proof && !item.has_photo_proof ? (
            <span className="shrink-0 inline-flex items-center rounded-sm border border-violet-200 bg-violet-50 px-1 py-px text-[9px] font-semibold text-violet-800 dark:border-violet-900/50 dark:bg-violet-950/30 dark:text-violet-200">
              {t("dashboard.category_tasks.photo_proof_needed")}
            </span>
          ) : null}
          {item.has_photo_proof ? (
            onOpenProofMedia && item.proof_media_url ? (
              <button
                type="button"
                onClick={(e) => {
                  stop(e);
                  onOpenProofMedia();
                }}
                className="shrink-0 inline-flex items-center gap-1 rounded-sm border border-violet-200 bg-violet-50 px-1 py-px text-[9px] font-semibold text-violet-800 hover:bg-violet-100 dark:border-violet-900/50 dark:bg-violet-950/30 dark:text-violet-200 dark:hover:bg-violet-950/50"
                title={t("dashboard.task_detail.view_full_image", {
                  defaultValue: "View full size",
                })}
              >
                <img
                  src={
                    resolveStoredMediaUrl(item.proof_media_url, BACKEND_URL) ||
                    item.proof_media_url
                  }
                  alt=""
                  className="h-4 w-4 rounded object-cover"
                />
                {t("dashboard.category_tasks.photo_proof_ok")}
              </button>
            ) : (
              <span className="shrink-0 inline-flex items-center gap-1 rounded-sm border border-violet-200 bg-violet-50 px-1 py-px text-[9px] font-semibold text-violet-800 dark:border-violet-900/50 dark:bg-violet-950/30 dark:text-violet-200">
                {item.proof_media_url ? (
                  <img
                    src={
                      resolveStoredMediaUrl(item.proof_media_url, BACKEND_URL) ||
                      item.proof_media_url
                    }
                    alt=""
                    className="h-4 w-4 rounded object-cover"
                  />
                ) : null}
                {t("dashboard.category_tasks.photo_proof_ok")}
              </span>
            )
          ) : null}
        </div>
        {item.ai_summary ? (
          <div className="truncate text-[10.5px] text-emerald-700 dark:text-emerald-300">
            {localizeAiSummaryLine(item.ai_summary, t)}
          </div>
        ) : null}
        <div
          className="flex items-center gap-2 min-w-0 w-full"
          onClick={stop}
        >
          <div className="flex min-w-0 flex-1 items-center gap-1.5 text-[10.5px] text-slate-500 dark:text-slate-400">
            <span
              className="inline-flex min-w-0 items-center gap-1"
              title={item.assignee?.name || ""}
            >
              <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-slate-200 dark:bg-slate-700 text-[9px] font-semibold text-slate-600 dark:text-slate-200">
                {initials.slice(0, 2)}
              </span>
              <span className="truncate max-w-[5.5rem] sm:max-w-[7rem]">{assigneeLabel}</span>
              {item.assignee_absent ? (
                <span
                  className="shrink-0 rounded bg-orange-100 px-1 text-[9px] font-bold uppercase tracking-wide text-orange-800 dark:bg-orange-950/40 dark:text-orange-200"
                  title={t("dashboard.category_tasks.absent_title")}
                >
                  {t("dashboard.category_tasks.absent")}
                </span>
              ) : null}
            </span>
            {item.age_label ? (
              <>
                <span aria-hidden className="shrink-0 text-slate-300 dark:text-slate-600">·</span>
                <span className="shrink-0 tabular-nums whitespace-nowrap">
                  {localizeAgeLabel(item.age_label, t)}
                </span>
              </>
            ) : null}
          </div>

          <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
            {needsValidation && onValidate && item.kind === "dashboard" ? (
              <button
                type="button"
                onClick={(e) => {
                  stop(e);
                  onValidate();
                }}
                disabled={isPending}
                className="shrink-0 rounded-md border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100"
                title={t("dashboard.category_tasks.validate_title")}
              >
                {t("dashboard.category_tasks.validate")}
              </button>
            ) : null}

            {onChase && item.kind === "dashboard" ? (
              <button
                type="button"
                onClick={(e) => {
                  stop(e);
                  onChase();
                }}
                disabled={isPending}
                className="inline-flex shrink-0 rounded-md border border-sky-300 bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-900 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-100 disabled:opacity-50 max-w-[5.5rem] truncate sm:max-w-none sm:px-2"
                title={t("dashboard.category_tasks.update_now_title")}
              >
                <span className="truncate sm:hidden">{t("dashboard.category_tasks.update_now_short")}</span>
                <span className="hidden sm:inline">{t("dashboard.category_tasks.update_now")}</span>
              </button>
            ) : null}

            {/* Quick-complete button - ALWAYS visible for non-terminal rows
          (not hover-only) so the affordance is discoverable. This was
          the user's primary complaint: "no clear action or button to
          update the status". One tap → COMPLETED, with a spinner while
          the mutation flies. Disabled state when another row in this
          card is currently mutating to avoid race conditions. */}
            {canEdit ? (
              <button
                type="button"
                onClick={(e) => {
                  stop(e);
                  onStatusChange?.("COMPLETED");
                }}
                disabled={isPending}
                aria-label={quickCompleteLabel}
                title={quickCompleteLabel}
                className={cn(
                  "shrink-0 inline-flex h-6 w-6 items-center justify-center rounded-md border transition-all",
                  "border-slate-200 bg-white text-slate-500 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700",
                  "dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-400 dark:hover:border-emerald-700/60 dark:hover:bg-emerald-950/30 dark:hover:text-emerald-300",
                  "disabled:opacity-50 disabled:cursor-wait",
                )}
              >
                {isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                ) : (
                  <Check className="h-3.5 w-3.5" aria-hidden />
                )}
              </button>
            ) : null}

            {/* Status pill - clickable when editable so the manager has a
          second discoverable entry point ("the colored chip is the
          status; tap it to change") on top of the explicit menu. */}
            {canEdit ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    onClick={stop}
                    aria-label={t("dashboard.category_tasks.row_actions")}
                    className={cn(
                      "shrink-0 inline-flex max-w-[7.5rem] items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold transition-colors hover:brightness-95 focus:outline-none focus:ring-2 focus:ring-slate-300 dark:focus:ring-slate-600",
                      pill.bg,
                      pill.text,
                    )}
                    title={t("dashboard.category_tasks.click_pill_to_change")}
                  >
                    <span className={cn("inline-block h-1.5 w-1.5 shrink-0 rounded-full", pill.dot)} />
                    <span className="truncate">{t(`dashboard.category_tasks.pill_${pill.label}`)}</span>
                    <ChevronDown className="h-3 w-3 shrink-0 opacity-60" aria-hidden />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" onClick={stop} className="w-48">
                  {isInvoice ? (
                    <>
                      {/* Invoices have their own state machine - only mark
                    paid / mark voided are meaningful. PENDING /
                    IN_PROGRESS would be misleading verbs for a bill. */}
                      <DropdownMenuItem
                        onClick={() => onStatusChange?.("COMPLETED")}
                        disabled={isPending}
                      >
                        {t("dashboard.category_tasks.action_mark_paid")}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() => onStatusChange?.("CANCELLED")}
                        disabled={isPending}
                      >
                        {t("dashboard.category_tasks.action_mark_voided")}
                      </DropdownMenuItem>
                    </>
                  ) : (
                    <>
                      {item.status !== "PENDING" ? (
                        <DropdownMenuItem
                          onClick={() => onStatusChange?.("PENDING")}
                          disabled={isPending}
                        >
                          {t("dashboard.category_tasks.action_mark_pending")}
                        </DropdownMenuItem>
                      ) : null}
                      {item.status !== "IN_PROGRESS" ? (
                        <DropdownMenuItem
                          onClick={() => onStatusChange?.("IN_PROGRESS")}
                          disabled={isPending}
                        >
                          {t("dashboard.category_tasks.action_mark_in_progress")}
                        </DropdownMenuItem>
                      ) : null}
                      <DropdownMenuItem
                        onClick={() => onStatusChange?.("COMPLETED")}
                        disabled={isPending}
                      >
                        {t("dashboard.category_tasks.action_mark_done")}
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        onClick={() => onStatusChange?.("CANCELLED")}
                        disabled={isPending}
                        className="text-red-600 focus:text-red-700 dark:text-red-400 dark:focus:text-red-300"
                      >
                        {t("dashboard.category_tasks.action_mark_cancelled")}
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              // Read-only pill for terminal rows - same shape, no chevron.
              <span
                className={cn(
                  "shrink-0 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                  pill.bg,
                  pill.text,
                )}
                title={t(`dashboard.category_tasks.pill_${pill.label}`)}
              >
                <span className={cn("inline-block h-1.5 w-1.5 rounded-full", pill.dot)} />
                {t(`dashboard.category_tasks.pill_${pill.label}`)}
              </span>
            )}
          </div>
        </div>
      </div>
    </li>
  );
}

export type DashboardWidgetBundleProps = {
  t: (key: string, options?: Record<string, string | number>) => string;
  navigate: NavigateFunction;
  cardBase: string;
  cardHeaderBase: string;
  summary: Record<string, unknown> | null | undefined;
  isLoading: boolean;
  showAllInsights: boolean;
  setShowAllInsights: React.Dispatch<React.SetStateAction<boolean>>;
  criticalCount: number;
  insights: InsightItem[];
  insightsVisible: InsightItem[];
  attentionNow: number;
  noShowsCount: number;
  noShowsLabelKey: string;
  noShowsDescKey: string;
  todaySales: { connected?: boolean; currency?: string; total_sales?: number; order_count?: number; avg_ticket?: number } | undefined;
  salesLoading: boolean;
  hasRole: (roles: string[]) => boolean;
  /** Map slot_id → definition for custom tiles (`custom:<uuid>`). */
  customWidgetsById: Record<string, DashboardCustomWidgetDef>;
};

export function SortableDashboardWidget({
  id,
  editMode,
  colClassName,
  onRemove,
  children,
}: {
  id: string;
  editMode: boolean;
  colClassName: string;
  onRemove: () => void;
  children: React.ReactNode;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
    disabled: !editMode,
  });
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 20 : undefined,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        colClassName,
        "flex h-full min-h-0 flex-col",
        editMode && "ring-2 ring-dashed ring-emerald-500/35 rounded-2xl",
        isDragging && "opacity-90 shadow-lg",
      )}
    >
      {editMode && (
        <div className="absolute top-2 right-2 z-20 flex items-center gap-1">
          <button
            type="button"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white/95 text-slate-600 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-300 dark:hover:bg-slate-800 cursor-grab active:cursor-grabbing"
            aria-label="Drag to reorder"
            {...attributes}
            {...listeners}
          >
            <GripVertical className="h-4 w-4" />
          </button>
          <button
            type="button"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white/95 text-slate-600 shadow-sm hover:bg-red-50 hover:text-red-600 dark:border-slate-700 dark:bg-slate-900/95 dark:hover:bg-red-950/40"
            aria-label="Remove widget"
            onClick={(e) => {
              e.stopPropagation();
              onRemove();
            }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      <div
        className={cn(
          "flex min-h-0 flex-1 flex-col",
          editMode &&
          "pointer-events-none [&_button]:pointer-events-auto [&_a]:pointer-events-auto [&_input]:pointer-events-auto [&_textarea]:pointer-events-auto [&_select]:pointer-events-auto",
        )}
      >
        {children}
      </div>
    </div>
  );
}

export function CustomWidgetTasksCard({
  def,
  cardBase,
  cardHeaderBase,
  t,
  navigate,
  canManageAccess = false,
  canEdit = false,
}: {
  def: DashboardCustomWidgetDef;
  cardBase: string;
  cardHeaderBase: string;
  t: (key: string, options?: Record<string, string | number> | string) => string;
  navigate: NavigateFunction;
  canManageAccess?: boolean;
  canEdit?: boolean;
}) {
  const qc = useQueryClient();
  const [tab, setTab] = useState<TasksDemandsTab>("pending");
  const [draggingRowId, setDraggingRowId] = useState<string | null>(null);
  const [detailTaskId, setDetailTaskId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [accessOpen, setAccessOpen] = useState(false);
  const [projectOpen, setProjectOpen] = useState(false);
  const customDropTarget = def.slot_id || `${CUSTOM_WIDGET_PREFIX}${def.id}`;
  const queryKey = useMemo(
    () => ["dashboard", "custom-widget-tasks", def.id, 5] as const,
    [def.id],
  );
  const fetchKey = useMemo(
    () => (expanded ? [...queryKey, "expanded"] : queryKey),
    [expanded, queryKey],
  );

  const Icon = CUSTOM_WIDGET_ICONS[def.icon] || ClipboardCheck;
  const link = (def.link_url || "").trim();
  const hasNavigableLink =
    !!link && (link.startsWith("/") || /^https?:\/\//i.test(link));

  const openLink = () => {
    if (!hasNavigableLink) return;
    if (/^https?:\/\//i.test(link)) {
      window.open(link, "_blank", "noopener,noreferrer");
      return;
    }
    const path = link.startsWith("/") ? link : `/${link}`;
    navigate(path);
  };

  const { data, isLoading, isError, error, refetch, isFetching } =
    useQuery<CustomWidgetTasksResponse>({
      queryKey: fetchKey,
      queryFn: () => api.getCustomWidgetTasks(
        def.id,
        expanded ? WIDGET_TASK_EXPANDED_LIMIT : WIDGET_TASK_PREVIEW_LIMIT,
      ),
      placeholderData: (previous) => previous,
      // Edits on the dashboard invalidate this right away; the poll only picks up changes made on WhatsApp / by
      // Miya. 30s keeps cards live without every card hitting the API four times a minute.
      refetchInterval: 30_000,
      staleTime: 15_000,
      retry: 3,
      retryDelay: (attempt) => Math.min(1500 * 2 ** attempt, 8000),
      refetchOnMount: "always",
    });

  const mutation = useMutation({
    mutationFn: ({
      id,
      nextStatus,
    }: {
      id: string;
      nextStatus: DashboardTaskDemandItem["status"];
    }) => api.updateDashboardTaskStatus(id, nextStatus),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey });
      invalidateWidgetTaskQueries(qc);
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : "Failed to update task";
      toast.error(msg);
    },
  });

  const bucketMutation = useMutation({
    mutationFn: ({
      id,
      target,
      column,
      title,
    }: {
      id: string;
      target: import("@/lib/types").WidgetDropTarget | string;
      column: TasksDemandsTab;
      title?: string;
    }) => api.updateDashboardTaskBucket(id, target, column),
    onSuccess: (_data, variables) => {
      invalidateWidgetTaskQueries(qc);
      toast.success(
        (t("dashboard.category_tasks.bucket_move_success") || 'Moved "{title}" to its new widget.').replace(
          "{title}",
          variables.title || def.title,
        ),
      );
    },
    onError: (err: unknown) => {
      const msg =
        err instanceof Error
          ? err.message
          : t("dashboard.category_tasks.bucket_move_error");
      toast.error(msg);
    },
  });

  const dropZone = useWidgetDropZone(
    customDropTarget,
    (payload) => {
      const check = canAcceptBucketDrop(payload, customDropTarget, t);
      if (!check.ok) {
        toast.error(check.message);
        return;
      }
      bucketMutation.mutate({
        id: payload.id,
        target: customDropTarget,
        column: tab,
        title: payload.title,
      });
    },
    { isPending: bucketMutation.isPending },
  );

  const counts = data?.counts ?? {
    pending: 0,
    in_progress: 0,
    completed: 0,
  };
  const tabCounts = {
    pending: counts.pending ?? 0,
    in_progress: counts.in_progress ?? 0,
    completed: counts.completed ?? 0,
  };
  const donePct = percentDone(tabCounts);
  const rows: DashboardTaskDemandItem[] = useMemo(() => {
    if (!data) return [];
    if (tab === "pending") return sortByAttention(data.pending);
    if (tab === "in_progress") return sortByAttention(data.in_progress);
    return data.completed;
  }, [data, tab]);
  const attentionItem =
    tab === "completed"
      ? null
      : topAttentionItem([...(data?.pending ?? []), ...(data?.in_progress ?? [])]);

  const activeTabCount =
    tab === "pending"
      ? tabCounts.pending
      : tab === "in_progress"
        ? tabCounts.in_progress
        : tabCounts.completed;
  const previewRows = expanded ? rows : rows.slice(0, WIDGET_TASK_PREVIEW_LIMIT);
  const showMoreLink =
    activeTabCount > WIDGET_TASK_PREVIEW_LIMIT || rows.length > WIDGET_TASK_PREVIEW_LIMIT;

  const tabs: { id: TasksDemandsTab; labelKey: string; count: number }[] = [
    {
      id: "pending",
      labelKey: "dashboard.tasks_demands.tab_pending",
      count: tabCounts.pending,
    },
    {
      id: "in_progress",
      labelKey: "dashboard.tasks_demands.tab_in_progress",
      count: tabCounts.in_progress,
    },
    {
      id: "completed",
      labelKey: "dashboard.tasks_demands.tab_completed",
      count: tabCounts.completed,
    },
  ];

  const showActionButton = hasNavigableLink;
  const hasAnyTasks =
    tabCounts.pending + tabCounts.in_progress + tabCounts.completed > 0;

  return (
    <Card
      className={cn(`${cardBase} flex flex-col transition-all relative`, dropZone.cardClassName)}
      {...dropZone.dropHandlers}
      aria-dropeffect={dropZone.isDropTarget ? "move" : undefined}
    >
      <WidgetDropCaptureOverlay
        active={dropZone.isValidDropTarget || dropZone.isDropTarget}
        dropHandlers={dropZone.dropHandlers}
      />
      {dropZone.isDropTarget ? (
        <div
          className="pointer-events-none absolute left-1/2 -top-3 -translate-x-1/2 z-10 flex items-center gap-1.5 rounded-full bg-primary px-3 py-1 text-[11px] font-semibold text-white shadow-lg animate-in fade-in slide-in-from-top-1 duration-150"
          aria-hidden
        >
          <span>↓</span>
          <span>
            {(t("dashboard.category_tasks.drop_here_hint") || "Drop to move to {bucket}").replace(
              "{bucket}",
              def.title,
            )}
          </span>
        </div>
      ) : null}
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
      <CardHeader
        className={`${cardHeaderBase} cursor-pointer pb-2 pt-5 !flex-col !items-stretch gap-2 !space-y-0`}
        onClick={() => setProjectOpen(true)}
      >
        <div className="flex w-full min-w-0 items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 dark:bg-slate-800/90 dark:text-slate-300">
              <Icon className="h-5 w-5" aria-hidden />
            </div>
            <CardTitle className="min-w-0 flex-1 text-left text-sm md:text-base font-bold text-slate-900 dark:text-white tracking-tight truncate hover:underline underline-offset-2">
              {def.title}
            </CardTitle>
          </div>
          <WidgetPercentChip pct={donePct} />
        </div>
        {def.subtitle || canManageAccess ? (
          <div className="flex w-full min-w-0 items-center justify-between gap-3">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <div className="w-10 shrink-0" aria-hidden />
              {def.subtitle ? (
                <p className="min-w-0 flex-1 text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                  {translateWidgetTaskSubtitle(def.subtitle, t) ?? def.subtitle}
                </p>
              ) : null}
            </div>
            {canManageAccess ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className={PROJECT_ACCESS_BUTTON_CLASS}
                onClick={(e) => {
                  e.stopPropagation();
                  setAccessOpen(true);
                }}
              >
                <Lock className="h-3 w-3" aria-hidden />
                {t("dashboard.project_access.button")}
              </Button>
            ) : null}
          </div>
        ) : null}
      </CardHeader>

      <CardContent className="flex min-h-0 flex-1 flex-col px-5 pb-4 pt-0">
        <WidgetTasksTabBar
          activeId={tab}
          onSelect={(id) => setTab(id as TasksDemandsTab)}
          tabs={tabs.map((tb) => ({ id: tb.id, count: tb.count, label: t(tb.labelKey) }))}
        />
        <ManagerAttentionCallout
          item={attentionItem}
          label={t("dashboard.widget.needs_attention", { defaultValue: "Needs attention:" })}
        />

        <div className="flex-1 min-h-0 overflow-y-auto -mx-1 px-1">
          {isLoading ? (
            <div className="py-6 text-center text-sm text-slate-400">
              {t("dashboard.tasks_demands.loading")}
            </div>
          ) : isError ? (
            <div className="py-6 flex flex-col items-center gap-2 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {t("dashboard.tasks_demands.error")}
              </p>
              {error instanceof Error && error.message ? (
                <p className="text-[11px] text-slate-400 dark:text-slate-500 font-mono truncate max-w-full px-2">
                  {error.message}
                </p>
              ) : null}
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 px-3 text-xs"
                onClick={() => refetch()}
                disabled={isFetching}
              >
                {t("dashboard.tasks_demands.retry")}
              </Button>
            </div>
          ) : rows.length === 0 ? (
            <div className="py-4 text-center text-sm text-slate-500 dark:text-slate-400">
              {t(`dashboard.tasks_demands.empty_${tab}`)}
            </div>
          ) : (
            <ul className={cn("divide-y divide-slate-100 dark:divide-slate-800/80", expanded && "max-h-[420px] overflow-y-auto pr-1")}>
              {previewRows.map((row) => {
                const pill = statusPillClass(row.status, row.priority, row.pill_status);
                const SrcIcon = sourceIcon(row.source);
                const showSource =
                  Boolean(row.created_by?.name) ||
                  (row.source !== "SYSTEM" &&
                    Boolean(row.source_label?.trim() || sourcePrefix(row.source)));
                const srcLabel = [
                  row.created_by?.name,
                  row.source_label?.trim() || sourcePrefix(row.source),
                ]
                  .filter(Boolean)
                  .join(" · ");
                const rowDraggable = isDashboardTaskDraggable(row);
                const dragHandlers = bindTaskRowDragHandlers({
                  item: row,
                  sourceTarget: customDropTarget,
                  draggable: rowDraggable,
                  onDragStateChange: setDraggingRowId,
                });
                const isDragging = draggingRowId === row.id;
                return (
                  <li
                    key={row.id}
                    onClick={() => setDetailTaskId(row.id)}
                    className={cn(
                      "group rounded-lg border border-transparent hover:border-slate-200 dark:hover:border-slate-700/80 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 px-2 py-1.5 transition-colors cursor-pointer",
                      rowDraggable && "cursor-grab active:cursor-grabbing",
                      isDragging && "opacity-35 border border-dashed border-emerald-400/70",
                    )}
                    {...dragHandlers}
                  >
                    <div className="flex items-start gap-2.5">
                      <div className="shrink-0 mt-0.5">
                        {row.assignee ? (
                          <div
                            className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-fuchsia-500 text-[10px] font-bold text-white"
                            aria-label={displayPersonName(row.assignee.name)}
                            title={displayPersonName(row.assignee.name)}
                          >
                            {row.assignee.initials}
                          </div>
                        ) : (
                          <span className="inline-flex items-center rounded-full border border-dashed border-slate-300 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:border-slate-600 dark:text-slate-400">
                            {t("dashboard.project.unassigned")}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        {showSource ? (
                          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                            <SrcIcon className="h-3 w-3 shrink-0" aria-hidden />
                            <span className="truncate">{srcLabel}</span>
                          </div>
                        ) : null}
                        <div className="line-clamp-2 text-[13px] font-semibold leading-snug text-slate-900 dark:text-white" title={row.title}>
                          {row.title}
                        </div>
                        {(() => {
                          const raw = (row.ai_summary || row.description || "").trim();
                          if (!raw) return null;
                          const line = localizeAiSummaryLine(raw, t).trim();
                          const prefix = t("dashboard.category_tasks.ai_part_of_project").trim();
                          const rest = line.replace(new RegExp(`^${prefix}\\s*`, "i"), "").trim();
                          if (!rest || rest.toLowerCase() === def.title.trim().toLowerCase()) return null;
                          return (
                            <div className="mt-0.5 line-clamp-1 text-[11px] leading-snug text-emerald-600 dark:text-emerald-400">
                              {t("dashboard.tasks_demands.ai_prefix")} {line}
                            </div>
                          );
                        })()}
                        {row.assignee ? (
                          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {displayPersonName(row.assignee.name)}
                          </div>
                        ) : null}
                      </div>
                      <span
                        className={cn(
                          "shrink-0 mt-0.5 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap",
                          pill.bg,
                          pill.text,
                        )}
                      >
                        <span
                          className={cn("h-1.5 w-1.5 rounded-full", pill.dot)}
                          aria-hidden
                        />
                        {taskDemandStatusLabel(pill, t)}
                      </span>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button
                            type="button"
                            className="shrink-0 inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors opacity-0 group-hover:opacity-100 focus:opacity-100"
                            aria-label={t("dashboard.tasks_demands.row_actions")}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <MoreHorizontal className="h-4 w-4" aria-hidden />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-44">
                          {row.status !== "PENDING" && (
                            <DropdownMenuItem
                              onClick={() =>
                                mutation.mutate({
                                  id: row.id,
                                  nextStatus: "PENDING",
                                })
                              }
                            >
                              {t("dashboard.tasks_demands.mark_pending")}
                            </DropdownMenuItem>
                          )}
                          {row.status !== "IN_PROGRESS" && (
                            <DropdownMenuItem
                              onClick={() =>
                                mutation.mutate({
                                  id: row.id,
                                  nextStatus: "IN_PROGRESS",
                                })
                              }
                            >
                              {t("dashboard.tasks_demands.mark_in_progress")}
                            </DropdownMenuItem>
                          )}
                          {row.status !== "ACCEPTED" && (
                            <DropdownMenuItem
                              onClick={() =>
                                mutation.mutate({
                                  id: row.id,
                                  nextStatus: "ACCEPTED",
                                })
                              }
                            >
                              {t("dashboard.tasks_demands.mark_accepted", {
                                defaultValue: "Mark accepted",
                              })}
                            </DropdownMenuItem>
                          )}
                          {row.status !== "COMPLETED" && (
                            <DropdownMenuItem
                              onClick={() =>
                                mutation.mutate({
                                  id: row.id,
                                  nextStatus: "COMPLETED",
                                })
                              }
                            >
                              {t("dashboard.tasks_demands.mark_completed")}
                            </DropdownMenuItem>
                          )}
                          {row.status !== "UNABLE_TO_COMPLETE" && (
                            <DropdownMenuItem
                              onClick={() =>
                                mutation.mutate({
                                  id: row.id,
                                  nextStatus: "UNABLE_TO_COMPLETE",
                                })
                              }
                            >
                              {t("dashboard.tasks_demands.mark_unable", {
                                defaultValue: "Mark unable to complete",
                              })}
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onClick={() => navigate(tasksDemandsDetailHref(row))}
                          >
                            {t("dashboard.tasks_demands.open_board")}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {showMoreLink ? (
          <WidgetTasksMoreFooter
            visible
            t={t}
            expanded={expanded}
            hiddenCount={Math.max(0, activeTabCount - previewRows.length)}
            onClick={(e) => {
              e.stopPropagation();
              setExpanded((v) => !v);
            }}
          />
        ) : null}

        {showActionButton ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-3 w-fit gap-1.5 self-start"
            onClick={openLink}
          >
            {t("dashboard.custom_widget.open", { defaultValue: "Open" })}
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        ) : !hasAnyTasks && !isLoading ? (
          <p className="mt-3 text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
            {t("dashboard.custom_widget.no_link", { defaultValue: "No link set for this card." })}
          </p>
        ) : null}
      </CardContent>
      <DashboardTaskDetailSheet
        taskId={detailTaskId}
        open={!!detailTaskId}
        onOpenChange={(open) => {
          if (!open) setDetailTaskId(null);
        }}
        widgetTitle={def.title}
        queryKeysToInvalidate={[queryKey]}
      />
      <ProjectDetailSheet
        def={def}
        open={projectOpen}
        onOpenChange={setProjectOpen}
        t={t}
        canManageAccess={canManageAccess}
        canEdit={canEdit}
      />
    </Card>
  );
}

// --------------------------------------------------------------------------
// Staff Messages - admin-to-staff WhatsApp messaging from the dashboard.
//
// Two surfaces in one card:
//
// 1. A compact composer at the top: recipient combobox, message body,
//    optional priority bump, and a row of one-tap templates the system
//    surfaces ("Urgent call-in", "Shift reminder", …). Goes through
//    POST /api/dashboard/staff-messages/send/, which dispatches
//    via the same NotificationService ``inform_staff`` path
//    uses, so a structured form send and a free-text WhatsApp send
//    land in the same NotificationLog feed.
//
// 2. A scrollable feed of recent outbound WhatsApp messages with
//    SENT / DELIVERED / READ / FAILED pills. The pills are kept in
//    sync by the WhatsApp webhook (statuses events) so the manager
//    sees ✓ → ✓✓ → ✓✓-blue evolve in near real time on a 30s poll.
// --------------------------------------------------------------------------

/** Recent feed always shows the three most recent outbound sends. */
const STAFF_MESSAGES_RECENT_LIMIT = 3;

const STAFF_MESSAGE_STATUS_PILL: Record<
  import("@/lib/types").StaffMessageStatus,
  { bg: string; text: string; dot: string; labelKey: string }
> = {
  PENDING: {
    bg: "bg-slate-100 dark:bg-slate-800/60",
    text: "text-slate-600 dark:text-slate-300",
    dot: "bg-slate-400",
    labelKey: "dashboard.staff_messages.status_pending",
  },
  SENT: {
    bg: "bg-slate-100 dark:bg-slate-800/60",
    text: "text-slate-600 dark:text-slate-300",
    dot: "bg-slate-500",
    labelKey: "dashboard.staff_messages.status_sent",
  },
  DELIVERED: {
    bg: "bg-emerald-50 dark:bg-emerald-950/30",
    text: "text-emerald-700 dark:text-emerald-300",
    dot: "bg-emerald-500",
    labelKey: "dashboard.staff_messages.status_delivered",
  },
  READ: {
    bg: "bg-sky-50 dark:bg-sky-950/30",
    text: "text-sky-700 dark:text-sky-300",
    dot: "bg-sky-500",
    labelKey: "dashboard.staff_messages.status_read",
  },
  FAILED: {
    bg: "bg-rose-50 dark:bg-rose-950/30",
    text: "text-rose-700 dark:text-rose-300",
    dot: "bg-rose-500",
    labelKey: "dashboard.staff_messages.status_failed",
  },
};

function StaffMessagesCard({
  cardBase,
  cardHeaderBase,
  t,
}: {
  cardBase: string;
  cardHeaderBase: string;
  t: (key: string, options?: Record<string, string | number>) => string;
  navigate: NavigateFunction;
}) {
  const qc = useQueryClient();
  const { accessToken, user: authUser } = useAuth() as AuthContextType;

  type StaffRow = {
    id: string;
    first_name?: string;
    last_name?: string;
    email?: string;
    phone?: string;
    role?: string;
    profile?: { department?: string | null; tags?: string[] };
  };

  const recentQuery = useQuery({
    queryKey: ["dashboard", "staff-messages", "recent", STAFF_MESSAGES_RECENT_LIMIT] as const,
    queryFn: () => api.getStaffMessagesRecent(STAFF_MESSAGES_RECENT_LIMIT),
    // 30 s poll mirrors the other operational widgets - also gives
    // the WhatsApp webhook a quick window to flip ✓ → ✓✓ → blue.
    refetchInterval: 30_000,
    staleTime: 15_000,
    refetchOnMount: "always",
  });

  // Staff list for the recipient combobox. We hit the same endpoint
  // the escalate modal uses (with all_branches=1) so a manager at HQ
  // can ping anyone in the tenant, not just their managed_locations
  // subset.
  const staffQuery = useQuery({
    queryKey: ["dashboard", "staff-messages", "staff-list", accessToken ?? ""] as const,
    enabled: !!accessToken,
    queryFn: () =>
      fetchStaffDirectoryForPicker(accessToken || "", { forMessaging: true }),
    staleTime: 60_000,
  });

  const myId = authUser?.id ?? "";

  const staffRows = useMemo(() => {
    const all = staffQuery.data ?? [];
    if (!myId) return all;
    return all.filter((s) => s.id !== myId);
  }, [staffQuery.data, myId]);

  const uniqueDepartments = useMemo(() => {
    const set = new Set<string>();
    for (const s of staffRows) {
      const d = (s.profile?.department || "").trim();
      if (d) set.add(d);
    }
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [staffRows]);

  const uniqueRoles = useMemo(() => {
    const byUpper = new Map<string, string>();
    for (const s of staffRows) {
      const r = (s.role || "").trim();
      if (!r) continue;
      const key = r.toUpperCase();
      if (!byUpper.has(key)) byUpper.set(key, key);
    }
    return [...byUpper.values()].sort((a, b) => a.localeCompare(b));
  }, [staffRows]);

  type AudienceMode = "one" | "many" | "tags" | "department" | "role";

  const [audienceMode, setAudienceMode] = useState<AudienceMode>("one");
  const [recipientId, setRecipientId] = useState<string>("");
  const [recipientIdsMany, setRecipientIdsMany] = useState<string[]>([]);
  const [audienceTags, setAudienceTags] = useState<StaffTag[]>([]);
  const [departmentTokens, setDepartmentTokens] = useState<string[]>([]);
  const [departmentInput, setDepartmentInput] = useState("");
  const [rolePick, setRolePick] = useState<string[]>([]);

  const [body, setBody] = useState<string>("");
  const [priority, setPriority] = useState<"NORMAL" | "URGENT">("NORMAL");
  const [recipientOpen, setRecipientOpen] = useState<boolean>(false);
  const [recipientSearch, setRecipientSearch] = useState<string>("");
  const [manyOpen, setManyOpen] = useState<boolean>(false);
  const [manySearch, setManySearch] = useState<string>("");
  const recipientAnchorRef = useRef<HTMLButtonElement | null>(null);
  const manyAnchorRef = useRef<HTMLButtonElement | null>(null);
  const [dropdownPos, setDropdownPos] = useState<{
    top: number;
    left: number;
    width: number;
  } | null>(null);

  const closePickers = () => {
    setRecipientOpen(false);
    setManyOpen(false);
    setDropdownPos(null);
  };

  useEffect(() => {
    if (!recipientOpen && !manyOpen) {
      setDropdownPos(null);
      return;
    }
    const anchor = recipientOpen
      ? recipientAnchorRef.current
      : manyAnchorRef.current;
    if (!anchor) return;
    const update = () => {
      const r = anchor.getBoundingClientRect();
      setDropdownPos({
        top: r.bottom + 4,
        left: r.left,
        width: r.width,
      });
    };
    update();
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [recipientOpen, manyOpen]);

  useEffect(() => {
    if (!recipientOpen && !manyOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closePickers();
    };
    const onPointer = (e: MouseEvent) => {
      const t = e.target as Node | null;
      if (!t) return;
      if (recipientAnchorRef.current?.contains(t)) return;
      if (manyAnchorRef.current?.contains(t)) return;
      const portal = document.getElementById("staff-messages-picker-portal");
      if (portal?.contains(t)) return;
      closePickers();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onPointer);
    };
  }, [recipientOpen, manyOpen]);

  const switchAudienceMode = (mode: AudienceMode) => {
    setAudienceMode(mode);
    closePickers();
    setRecipientSearch("");
    setManySearch("");
    if (mode !== "one") setRecipientId("");
    if (mode !== "many") setRecipientIdsMany([]);
    if (mode !== "tags") setAudienceTags([]);
    if (mode !== "department") {
      setDepartmentTokens([]);
      setDepartmentInput("");
    }
    if (mode !== "role") setRolePick([]);
  };

  const filteredStaff = useMemo(() => {
    const q = recipientSearch.trim().toLowerCase();
    const all = staffRows;
    if (!q) return all;
    return all.filter((s) => {
      const name = `${s.first_name || ""} ${s.last_name || ""}`.toLowerCase();
      const email = (s.email || "").toLowerCase();
      const phone = (s.phone || "").toLowerCase();
      const role = (s.role || "").toLowerCase();
      const dept = (s.profile?.department || "").toLowerCase();
      return (
        name.includes(q) ||
        email.includes(q) ||
        phone.includes(q) ||
        role.includes(q) ||
        dept.includes(q)
      );
    });
  }, [staffRows, recipientSearch]);

  const filteredStaffMany = useMemo(() => {
    const q = manySearch.trim().toLowerCase();
    const all = staffRows;
    if (!q) return all;
    return all.filter((s) => {
      const name = `${s.first_name || ""} ${s.last_name || ""}`.toLowerCase();
      const email = (s.email || "").toLowerCase();
      const role = (s.role || "").toLowerCase();
      return name.includes(q) || email.includes(q) || role.includes(q);
    });
  }, [staffRows, manySearch]);

  const selectedStaff = useMemo(
    () => staffRows.find((s) => s.id === recipientId) || null,
    [staffRows, recipientId],
  );

  const toggleManyRecipient = (id: string) => {
    setRecipientIdsMany((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const addDepartmentToken = () => {
    const raw = departmentInput
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);
    if (!raw.length) {
      const one = departmentInput.trim();
      if (!one) return;
      raw.push(one);
    }
    setDepartmentTokens((prev) => {
      const next = [...prev];
      for (const r of raw) {
        if (!next.some((p) => p.toLowerCase() === r.toLowerCase())) next.push(r);
      }
      return next;
    });
    setDepartmentInput("");
  };

  const removeDepartmentToken = (d: string) => {
    setDepartmentTokens((prev) => prev.filter((x) => x !== d));
  };

  const toggleRole = (r: string) => {
    setRolePick((prev) =>
      prev.includes(r) ? prev.filter((x) => x !== r) : [...prev, r],
    );
  };

  const sendMutation = useMutation({
    mutationFn: () => {
      const base = { body: body.trim(), priority } as Parameters<
        typeof api.sendStaffMessage
      >[0];
      if (audienceMode === "one") {
        return api.sendStaffMessage({ ...base, recipient_user_id: recipientId });
      }
      if (audienceMode === "many") {
        return api.sendStaffMessage({
          ...base,
          recipient_user_ids: [...recipientIdsMany],
        });
      }
      if (audienceMode === "tags") {
        return api.sendStaffMessage({ ...base, tags: [...audienceTags] });
      }
      if (audienceMode === "department") {
        return api.sendStaffMessage({ ...base, departments: [...departmentTokens] });
      }
      return api.sendStaffMessage({ ...base, roles: [...rolePick] });
    },
    onSuccess: (resp) => {
      closePickers();
      const wa = resp.whatsapp_sent ?? 0;
      const n = resp.notified_count ?? wa;
      if (resp.success && wa > 0) {
        if (wa > 1 || n > 1) {
          toast.success(
            t("dashboard.staff_messages.send_success_group", { count: wa }) ||
            `WhatsApp accepted for ${wa} teammates.`,
          );
        } else {
          const who = (resp.recipient_name || "").trim();
          const phone = (resp.recipient_phone || "").trim();
          const dest =
            who && phone
              ? `${who} (+${phone})`
              : who || (phone ? `+${phone}` : "");
          toast.success(
            dest
              ? `WhatsApp accepted for ${dest}. Check their chat with Mizan AI.`
              : t("dashboard.staff_messages.send_success") ||
              "Message sent on WhatsApp.",
          );
        }
      } else if (resp.whatsapp_failed) {
        const reason = (resp.failure_reason || "").trim();
        if (resp.whatsapp_platform_issue && reason) {
          toast.warning(
            t("dashboard.staff_messages.send_whatsapp_platform_issue") || reason,
          );
        } else {
          const base =
            t("dashboard.staff_messages.send_no_whatsapp") ||
            "Saved, but WhatsApp delivery failed.";
          toast.warning(reason ? `${base} ${reason}` : base);
        }
      } else {
        toast.success(
          t("dashboard.staff_messages.send_queued") || "Message queued.",
        );
      }
      setBody("");
      setPriority("NORMAL");
      switchAudienceMode("one");
      qc.invalidateQueries({
        queryKey: ["dashboard", "staff-messages", "recent", STAFF_MESSAGES_RECENT_LIMIT],
      });
    },
    onError: (err: unknown) => {
      const msg =
        err instanceof Error
          ? err.message
          : t("dashboard.staff_messages.send_error") ||
          "Couldn't send the message.";
      toast.error(msg);
    },
  });

  const templates = recentQuery.data?.templates ?? [];
  const items = (recentQuery.data?.items ?? []).slice(0, STAFF_MESSAGES_RECENT_LIMIT);

  const canSend =
    body.trim().length > 0 &&
    !sendMutation.isPending &&
    (audienceMode === "one"
      ? !!recipientId
      : audienceMode === "many"
        ? recipientIdsMany.length > 0
        : audienceMode === "tags"
          ? audienceTags.length > 0
          : audienceMode === "department"
            ? departmentTokens.length > 0
            : rolePick.length > 0);

  const onPickTemplate = (tpl: import("@/lib/types").StaffMessageTemplate) => {
    setBody(tpl.body);
    if (tpl.priority === "URGENT") setPriority("URGENT");
  };

  return (
    <Card className={cn(cardBase, "flex flex-col")}>
      <CardHeader className={cn(cardHeaderBase, "gap-2 flex-wrap")}>
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
            <Send className="h-4 w-4" aria-hidden />
          </div>
          <CardTitle className="text-sm md:text-base font-bold text-slate-900 dark:text-white tracking-tight truncate">
            {t("dashboard.staff_messages.title")}
          </CardTitle>
        </div>
        <Badge
          variant="outline"
          className="shrink-0 whitespace-nowrap border-emerald-200 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300 dark:border-emerald-900/60 text-[10px] font-semibold leading-none px-2 py-1"
        >
          {t("dashboard.staff_messages.via_whatsapp")}
        </Badge>
      </CardHeader>

      <CardContent className="flex min-h-0 flex-1 flex-col gap-3 px-5 pb-4 pt-1">
        {/* Composer ----------------------------------------------------- */}
        <div
          className="space-y-2 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 p-3"
          role="group"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          {/* Audience mode + recipient controls + priority */}
          <div className="flex flex-wrap gap-1">
            {(
              [
                ["one", "dashboard.staff_messages.audience_one"],
                ["many", "dashboard.staff_messages.audience_many"],
                ["tags", "dashboard.staff_messages.audience_tags"],
                ["department", "dashboard.staff_messages.audience_department"],
                ["role", "dashboard.staff_messages.audience_role"],
              ] as const
            ).map(([mode, key]) => (
              <button
                key={mode}
                type="button"
                onClick={() => switchAudienceMode(mode)}
                className={cn(
                  "rounded-md px-2 py-0.5 text-[10px] font-semibold transition-colors",
                  audienceMode === mode
                    ? "bg-emerald-600 text-white shadow-sm"
                    : "bg-card text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 hover:border-emerald-300 dark:hover:border-emerald-700",
                )}
              >
                {t(key)}
              </button>
            ))}
          </div>

          <div className="flex items-start gap-2">
            <div className="relative flex-1 min-w-0">
              {audienceMode === "one" ? (
                <>
                  <button
                    ref={recipientAnchorRef}
                    type="button"
                    onClick={() => {
                      setManyOpen(false);
                      setRecipientOpen((o) => !o);
                    }}
                    className={cn(
                      "w-full inline-flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[12px] font-medium transition-colors",
                      "border-slate-200 dark:border-slate-700 bg-card",
                      "hover:border-emerald-300 dark:hover:border-emerald-700",
                    )}
                  >
                    <span className="truncate">
                      {selectedStaff
                        ? `${selectedStaff.first_name || ""} ${selectedStaff.last_name || ""}`.trim() ||
                        selectedStaff.email ||
                        selectedStaff.phone
                        : t("dashboard.staff_messages.recipient_placeholder")}
                    </span>
                    <ChevronDown
                      className={cn(
                        "h-3.5 w-3.5 text-slate-400 transition-transform",
                        recipientOpen && "rotate-180",
                      )}
                      aria-hidden
                    />
                  </button>
                </>
              ) : null}

              {audienceMode === "many" ? (
                <>
                  <button
                    ref={manyAnchorRef}
                    type="button"
                    onClick={() => {
                      setRecipientOpen(false);
                      setManyOpen((o) => !o);
                    }}
                    className={cn(
                      "w-full inline-flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[12px] font-medium transition-colors",
                      "border-slate-200 dark:border-slate-700 bg-card",
                      "hover:border-emerald-300 dark:hover:border-emerald-700",
                    )}
                  >
                    <span className="truncate">
                      {recipientIdsMany.length === 0
                        ? t("dashboard.staff_messages.audience_many_placeholder")
                        : t("dashboard.staff_messages.audience_many_selected", {
                          count: recipientIdsMany.length,
                        })}
                    </span>
                    <ChevronDown
                      className={cn(
                        "h-3.5 w-3.5 text-slate-400 transition-transform",
                        manyOpen && "rotate-180",
                      )}
                      aria-hidden
                    />
                  </button>
                </>
              ) : null}

              {audienceMode === "tags" ? (
                <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-card px-2 py-2">
                  <StaffTagSelector
                    compact
                    showHelp={false}
                    value={audienceTags}
                    onChange={setAudienceTags}
                    className="space-y-0"
                  />
                  <p className="mt-1.5 text-[10px] text-slate-500 dark:text-slate-400">
                    {t("dashboard.staff_messages.audience_tags_hint")}
                  </p>
                </div>
              ) : null}

              {audienceMode === "department" ? (
                <div className="space-y-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-card px-2 py-2">
                  <div className="flex gap-1">
                    <input
                      type="text"
                      value={departmentInput}
                      onChange={(e) => setDepartmentInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addDepartmentToken();
                        }
                      }}
                      list="staff-msg-dept-suggestions"
                      placeholder={t(
                        "dashboard.staff_messages.department_input_placeholder",
                      )}
                      className="min-w-0 flex-1 rounded-md border border-slate-200 dark:border-slate-700 bg-card px-2 py-1 text-[12px] focus:outline-none focus:ring-1 focus:ring-emerald-400"
                    />
                    <datalist id="staff-msg-dept-suggestions">
                      {uniqueDepartments.map((d) => (
                        <option key={d} value={d} />
                      ))}
                    </datalist>
                    <Button
                      type="button"
                      variant="secondary"
                      className="h-7 shrink-0 px-2 text-[11px]"
                      onClick={(e) => {
                        e.stopPropagation();
                        addDepartmentToken();
                      }}
                    >
                      {t("dashboard.staff_messages.department_add")}
                    </Button>
                  </div>
                  {departmentTokens.length ? (
                    <div className="flex flex-wrap gap-1">
                      {departmentTokens.map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeDepartmentToken(d);
                          }}
                          className="inline-flex items-center gap-0.5 rounded-full border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-800/80 pl-2 pr-1 py-0.5 text-[10px] font-medium text-slate-700 dark:text-slate-200"
                        >
                          <span className="max-w-[140px] truncate">{d}</span>
                          <X className="h-3 w-3 shrink-0 opacity-70" aria-hidden />
                        </button>
                      ))}
                    </div>
                  ) : null}
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">
                    {t("dashboard.staff_messages.audience_department_hint")}
                  </p>
                </div>
              ) : null}

              {audienceMode === "role" ? (
                <div className="space-y-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-card px-2 py-2">
                  {uniqueRoles.length === 0 ? (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {t("dashboard.staff_messages.no_roles_on_team")}
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1">
                      {uniqueRoles.map((r) => {
                        const on = rolePick.includes(r);
                        return (
                          <button
                            key={r}
                            type="button"
                            onClick={() => toggleRole(r)}
                            className={cn(
                              "rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide transition-colors",
                              on
                                ? "border-emerald-500 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-700"
                                : "border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-400 hover:border-emerald-300",
                            )}
                          >
                            {on ? <Check className="inline h-3 w-3 mr-0.5 align-text-bottom" aria-hidden /> : null}
                            {r.replace(/_/g, " ")}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">
                    {t("dashboard.staff_messages.audience_role_hint")}
                  </p>
                </div>
              ) : null}
            </div>

            <button
              type="button"
              onClick={() =>
                setPriority((p) => (p === "URGENT" ? "NORMAL" : "URGENT"))
              }
              className={cn(
                "shrink-0 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide transition-colors self-start",
                priority === "URGENT"
                  ? "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300"
                  : "border-slate-200 bg-card text-slate-500 dark:border-slate-700 dark:text-slate-400",
              )}
              title={t("dashboard.staff_messages.priority_toggle_hint")}
            >
              <Flame className="h-3 w-3" aria-hidden />
              {priority === "URGENT"
                ? t("dashboard.staff_messages.priority_urgent")
                : t("dashboard.staff_messages.priority_normal")}
            </button>
          </div>

          {/* Body textarea */}
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={t("dashboard.staff_messages.body_placeholder")}
            rows={2}
            maxLength={2000}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-card px-2.5 py-2 text-[12px] resize-none focus:outline-none focus:ring-1 focus:ring-emerald-400"
          />

          {/* Templates + Send */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {templates.slice(0, 3).map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => onPickTemplate(tpl)}
                className="inline-flex items-center rounded-full border border-slate-200 dark:border-slate-700 bg-card px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:text-slate-300 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 dark:hover:bg-emerald-950/30 dark:hover:text-emerald-300 transition-colors"
                title={tpl.body}
              >
                {staffMessageTemplateLabel(tpl, t)}
              </button>
            ))}
            <Button
              type="button"
              size="sm"
              disabled={!canSend}
              onClick={(e) => {
                e.stopPropagation();
                sendMutation.mutate();
              }}
              className="ml-auto h-7 gap-1 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white px-3 text-[11px]"
            >
              {sendMutation.isPending ? (
                <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
              ) : (
                <Send className="h-3 w-3" aria-hidden />
              )}
              {t("dashboard.staff_messages.send")}
            </Button>
          </div>
        </div>

        {/* Recent feed -------------------------------------------------- */}
        <div className="flex-1 min-h-0 -mx-1 overflow-y-auto px-1">
          {recentQuery.isLoading ? (
            <div className="py-6 text-center text-[12px] text-slate-400">
              {t("dashboard.staff_messages.loading")}
            </div>
          ) : items.length === 0 ? (
            <div className="py-6 text-center">
              <div className="mx-auto mb-1.5 flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800/60 text-slate-400">
                <MessageSquare className="h-4 w-4" aria-hidden />
              </div>
              <p className="text-[12px] text-slate-500 dark:text-slate-400">
                {t("dashboard.staff_messages.empty")}
              </p>
            </div>
          ) : (
            <ul className="space-y-1">
              {items.map((it) => {
                const pill =
                  STAFF_MESSAGE_STATUS_PILL[it.status] ||
                  STAFF_MESSAGE_STATUS_PILL.SENT;
                // Pick the right tick icon: failed → x; read → ✓✓; delivered → ✓✓; sent → ✓.
                const TickIcon =
                  it.status === "FAILED"
                    ? XCircle
                    : it.status === "READ"
                      ? CheckCheck
                      : it.status === "DELIVERED"
                        ? CheckCheck
                        : Check;
                return (
                  <li
                    key={it.id}
                    className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                    title={it.error_message || it.preview}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="truncate text-[12.5px] font-medium text-slate-900 dark:text-white">
                          {it.recipient.name}
                        </span>
                        {it.priority === "URGENT" ? (
                          <span className="shrink-0 inline-flex items-center rounded-sm border border-rose-200 bg-rose-50 px-1 py-px text-[9px] font-bold uppercase tracking-wider text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300">
                            {t("dashboard.staff_messages.priority_urgent_short")}
                          </span>
                        ) : null}
                      </div>
                      <div className="truncate text-[10.5px] text-slate-500 dark:text-slate-400">
                        {it.status === "FAILED" && it.error_message
                          ? it.error_message
                          : it.preview}
                      </div>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold",
                        pill.bg,
                        pill.text,
                      )}
                    >
                      <TickIcon className="h-3 w-3" aria-hidden />
                      {t(pill.labelKey)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </CardContent>

      {dropdownPos &&
        (recipientOpen || manyOpen) &&
        createPortal(
          <div
            id="staff-messages-picker-portal"
            className="fixed z-[80] rounded-lg border border-slate-200 dark:border-slate-700 bg-card shadow-lg"
            style={{
              top: dropdownPos.top,
              left: dropdownPos.left,
              width: dropdownPos.width,
            }}
          >
            <div className="p-2 border-b border-slate-100 dark:border-slate-800">
              <input
                type="text"
                value={recipientOpen ? recipientSearch : manySearch}
                onChange={(e) =>
                  recipientOpen
                    ? setRecipientSearch(e.target.value)
                    : setManySearch(e.target.value)
                }
                placeholder={
                  t("dashboard.staff_messages.recipient_search_placeholder") ||
                  "Search staff…"
                }
                className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-card px-2 py-1 text-[12px] focus:outline-none focus:ring-1 focus:ring-emerald-400"
                autoFocus
              />
            </div>
            <div className="max-h-72 overflow-y-auto py-1 custom-scrollbar">
              {staffQuery.isLoading ? (
                <div className="py-3 text-center text-[11px] text-slate-400">
                  {t("dashboard.staff_messages.loading_staff")}
                </div>
              ) : (recipientOpen ? filteredStaff : filteredStaffMany).length ===
                0 ? (
                <div className="py-3 text-center text-[11px] text-slate-400">
                  {t("dashboard.staff_messages.no_staff_match")}
                </div>
              ) : (
                (recipientOpen ? filteredStaff : filteredStaffMany).map((s) => {
                  const fullName =
                    `${s.first_name || ""} ${s.last_name || ""}`.trim() ||
                    s.email ||
                    s.phone ||
                    s.id;
                  const hasPhone = !!(s.phone && s.phone.length > 4);
                  const checked = recipientIdsMany.includes(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        if (recipientOpen) {
                          setRecipientId(s.id);
                          closePickers();
                          setRecipientSearch("");
                        } else {
                          toggleManyRecipient(s.id);
                        }
                      }}
                      className={cn(
                        "w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-left text-[12px] transition-colors",
                        "hover:bg-slate-100 dark:hover:bg-slate-800",
                        (recipientOpen
                          ? recipientId === s.id
                          : checked) &&
                        "bg-emerald-50 dark:bg-emerald-950/30",
                      )}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {!recipientOpen ? (
                          <span
                            className={cn(
                              "flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border",
                              checked
                                ? "border-emerald-600 bg-emerald-600 text-white"
                                : "border-slate-300 dark:border-slate-600",
                            )}
                          >
                            {checked ? (
                              <Check className="h-2.5 w-2.5" aria-hidden />
                            ) : null}
                          </span>
                        ) : null}
                        <span className="min-w-0 flex flex-col">
                          <span className="truncate font-medium text-slate-900 dark:text-white">
                            {fullName}
                          </span>
                          <span className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                            {s.role || ""}
                            {hasPhone ? ` · ${s.phone}` : ""}
                          </span>
                        </span>
                      </span>
                      {!hasPhone ? (
                        <span
                          className="shrink-0 text-[9px] font-bold text-amber-600 dark:text-amber-400"
                          title={t("dashboard.staff_messages.no_phone_warning")}
                        >
                          {t("dashboard.staff_messages.no_phone_short")}
                        </span>
                      ) : null}
                    </button>
                  );
                })
              )}
            </div>
            {!staffQuery.isLoading &&
              (recipientOpen ? filteredStaff : filteredStaffMany).length > 0 ? (
              <div className="border-t border-slate-100 dark:border-slate-800 px-2.5 py-1.5 text-[10px] text-slate-500 dark:text-slate-400">
                {(recipientOpen ? filteredStaff : filteredStaffMany).length} of{" "}
                {staffRows.length}{" "}
                {staffRows.length === 1 ? "teammate" : "teammates"}
              </div>
            ) : null}
          </div>,
          document.body,
        )}
    </Card>
  );
}


// The "sales" case formats money with it (it was referenced without being defined: a crash once a POS is connected).
const locale = typeof navigator !== "undefined" && navigator.language ? navigator.language : "en-US";

export function DashboardWidgetById({
  id,
  props,
}: {
  id: string;
  props: DashboardWidgetBundleProps;
}) {
  const {
    t,
    navigate,
    cardBase,
    cardHeaderBase,
    summary,
    isLoading,
    showAllInsights,
    setShowAllInsights,
    criticalCount,
    insights,
    insightsVisible,
    attentionNow,
    noShowsCount,
    noShowsLabelKey,
    noShowsDescKey,
    todaySales,
    salesLoading,
    hasRole,
    customWidgetsById,
  } = props;

  if (isCustomWidgetSlotId(id)) {
    const def = customWidgetsById[id];
    if (!def) {
      return (
        <Card className={cardBase}>
          <CardContent className="p-5 text-sm text-slate-500 dark:text-slate-400">{t("dashboard.custom_widget.loading", { defaultValue: "Loading this card…" })}</CardContent>
        </Card>
      );
    }
    // Render-time alias swap: a custom tile titled "Purchases" /
    // "HR" / "Finance" / "Maintenance" / etc. should render the
    // data-bound built-in widget (live request list) instead of the
    // static "Ask custom" placeholder. The backend deletes the
    // placeholder + inserts the built-in into the layout on next read,
    // so this branch is mostly a transitional safety net for cached
    // layouts. Once that propagates we fall through to the regular
    // built-in switch below.
    const aliasedBuiltin = resolveCustomWidgetAlias(def);
    if (aliasedBuiltin) {
      // Re-enter with the built-in id so the rest of the switch handles
      // rendering - keeps the data-binding path identical to a
      // user-added built-in widget.
      return <DashboardWidgetById id={aliasedBuiltin} props={props} />;
    }
    return (
      <CustomWidgetTasksCard
        def={def}
        cardBase={cardBase}
        cardHeaderBase={cardHeaderBase}
        t={t}
        navigate={navigate}
        canManageAccess={hasRole(["SUPER_ADMIN", "OWNER", "ADMIN"])}
        canEdit={hasRole(["SUPER_ADMIN", "OWNER", "ADMIN", "MANAGER"])}
      />
    );
  }

  const attendance = summary?.attendance as Record<string, unknown> | undefined;
  const operations = summary?.operations as Record<string, unknown> | undefined;
  const wellbeing = summary?.wellbeing as Record<string, unknown> | undefined;

  const builtinId = id as DashboardWidgetId;

  if (builtinId === "staff_messages") {
    return (
      <StaffMessagesCard
        cardBase={cardBase}
        cardHeaderBase={cardHeaderBase}
        t={t}
        navigate={navigate}
      />
    );
  }

  switch (builtinId) {
    case "insights": {
      // The "brain" widget. Shows the top 5 most important operational
      // issues, ranked by urgency. Whole card is clickable → dedicated
      // operational-issues page with the complete ranked list grouped
      // by severity. Each row also navigates to the specific action.
      const totalIssues = Number((summary?.insights as { total?: number } | undefined)?.total || insights.length);
      const goToAllIssues = () => navigate("/dashboard/operational-issues");
      return (
        <Card
          className={cn(
            cardBase,
            "overflow-hidden cursor-pointer",
            // cardBase already has relative + premium shadows + hover
            // lift; we only override the border tint when there's a
            // critical alert so the card visibly urgent.
            criticalCount > 0 &&
            "border-red-200 dark:border-red-900/40 ring-red-500/10",
          )}
          onClick={goToAllIssues}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              goToAllIssues();
            }
          }}
        >
          <div
            className={cn(
              "absolute inset-0 pointer-events-none",
              criticalCount > 0
                ? "bg-gradient-to-br from-red-500/12 via-transparent to-transparent"
                : "bg-gradient-to-br from-emerald-500/10 via-transparent to-transparent",
            )}
          />
          <CardHeader className="pb-1.5 px-6 pt-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <div
                  className={cn(
                    "w-8 h-8 rounded-xl flex items-center justify-center",
                    criticalCount > 0
                      ? "bg-red-500/10 dark:bg-red-500/15 animate-pulse"
                      : "bg-emerald-500/10 dark:bg-emerald-500/15",
                  )}
                >
                  {criticalCount > 0 ? (
                    <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400" />
                  ) : (
                    <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  )}
                </div>
                <div className="leading-tight min-w-0">
                  <CardTitle className="text-sm md:text-base font-bold text-slate-900 dark:text-white tracking-tight truncate">
                    {t("dashboard.insights.title")}
                  </CardTitle>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium truncate">
                    {t("dashboard.insights.subtitle")}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Badge
                  variant="outline"
                  className={cn(
                    "border-none text-[10px] font-bold h-5 px-2",
                    attentionNow > 0
                      ? "text-red-600 dark:text-red-400"
                      : "text-slate-500 dark:text-slate-400",
                  )}
                >
                  {isLoading ? "…" : attentionNow} {t("dashboard.insights.need_attention")}
                </Badge>
                {criticalCount > 0 && (
                  <Badge
                    variant="outline"
                    className="border-red-200 bg-red-50 text-red-700 dark:border-red-900/40 dark:bg-red-950/30 dark:text-red-300 text-[10px] font-black h-5 px-2"
                  >
                    {criticalCount} {t("dashboard.insights.critical_badge")}
                  </Badge>
                )}
              </div>
            </div>
          </CardHeader>

          <CardContent className="flex min-h-0 flex-1 flex-col space-y-3 px-5 pb-4 pt-2">
            {isLoading ? (
              <div className="text-sm text-slate-400">
                {t("dashboard.insights.loading")}
              </div>
            ) : insightsVisible.length > 0 ? (
              <>
                {criticalCount > 0 && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 dark:border-red-900/40 dark:bg-red-950/25">
                    <div className="flex items-start gap-3">
                      <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-red-800 dark:text-red-200">
                          {t("dashboard.insights.critical_banner_title")}
                        </div>
                        <div className="text-[11px] text-red-700/90 dark:text-red-300/80">
                          {t("dashboard.insights.critical_banner_body")}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
                <ol className="space-y-1.5">
                  {insightsVisible.map((it, idx) => {
                    const level = String(it.level || "").toUpperCase();
                    const dot =
                      level === "CRITICAL"
                        ? "bg-red-500"
                        : level === "OPERATIONAL"
                          ? "bg-amber-500"
                          : level === "PERFORMANCE"
                            ? "bg-blue-500"
                            : level === "PREVENTIVE"
                              ? "bg-violet-500"
                              : level === "RESOLVED"
                                ? "bg-slate-400 dark:bg-slate-500"
                                : "bg-emerald-500";

                    const levelPill =
                      level === "CRITICAL"
                        ? "border-red-200 bg-red-50 text-red-700 dark:border-red-900/40 dark:bg-red-950/30 dark:text-red-300"
                        : level === "OPERATIONAL"
                          ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-200"
                          : level === "PERFORMANCE"
                            ? "border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-900/40 dark:bg-blue-950/30 dark:text-blue-200"
                            : level === "PREVENTIVE"
                              ? "border-violet-200 bg-violet-50 text-violet-800 dark:border-violet-900/40 dark:bg-violet-950/30 dark:text-violet-200"
                              : level === "RESOLVED"
                                ? "border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-300"
                                : "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/40 dark:bg-emerald-950/30 dark:text-emerald-200";

                    return (
                      <li key={it.id || idx}>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(getActionRoute(it.action_url));
                          }}
                          className={cn(
                            "group w-full text-left rounded-xl px-3 py-2 -mx-3 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 focus:outline-none focus:ring-2 focus:ring-emerald-500/30",
                            level === "CRITICAL" && "bg-red-50/40 dark:bg-red-950/10",
                          )}
                        >
                          <div className="flex items-start gap-3">
                            {/* Rank pill - makes it obvious the list is
                                priority-ordered. 1 is the single most
                                urgent issue right now. */}
                            <div
                              className={cn(
                                "shrink-0 mt-0.5 h-5 w-5 rounded-full flex items-center justify-center text-[10px] font-black tabular-nums border",
                                idx === 0 && criticalCount > 0
                                  ? "border-red-300 bg-red-100 text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200"
                                  : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300",
                              )}
                              aria-hidden
                            >
                              {idx + 1}
                            </div>
                            <div className={cn("w-2 h-2 rounded-full shrink-0 mt-1.5", dot)} />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-2">
                                <div className="text-sm text-slate-900 dark:text-white leading-tight font-semibold truncate">
                                  {it.summary || t("dashboard.insights.item_fallback")}
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <Badge
                                    variant="outline"
                                    className={cn("text-[10px] font-bold", levelPill)}
                                  >
                                    {level}
                                  </Badge>
                                  <ChevronRight className="w-4 h-4 text-slate-300 dark:text-slate-600 group-hover:text-slate-500 dark:group-hover:text-slate-400 mt-0.5" />
                                </div>
                              </div>
                              {it.recommended_action && (
                                <div className="text-[11px] text-slate-600 dark:text-slate-400 leading-snug line-clamp-2 mt-0.5">
                                  {level === "CRITICAL"
                                    ? t("dashboard.insights.action_prefix")
                                    : level === "RESOLVED"
                                      ? t("dashboard.insights.resolved_prefix")
                                      : t("dashboard.insights.recommendation_prefix")}
                                  : {it.recommended_action}
                                </div>
                              )}
                            </div>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </>
            ) : (
              <div className="flex items-center gap-3">
                <div className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                <span className="text-sm text-slate-800 dark:text-white leading-tight font-medium">
                  {t("dashboard.insights.none")}
                </span>
              </div>
            )}

            {/* Always-visible CTA at the bottom. Navigation happens on
                the whole card anyway, but a visible affordance makes
                the "go see everything" flow obvious. */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goToAllIssues();
              }}
              className="mt-auto border-t border-slate-100 pt-2.5 flex items-center justify-between text-left text-xs font-semibold text-emerald-600 hover:text-emerald-700 dark:border-slate-800 dark:text-emerald-400 dark:hover:text-emerald-300"
            >
              <span>
                {totalIssues > 5
                  ? t("dashboard.insights.view_all_count").replace(
                    "{n}",
                    String(totalIssues),
                  )
                  : t("dashboard.insights.view_all")}
              </span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden />
            </button>
          </CardContent>
        </Card>
      );
    }

    case "staffing":
      return (
        <StaffingCoverageCard
          cardBase={cardBase}
          cardHeaderBase={cardHeaderBase}
          t={t}
          attendance={attendance}
          isLoading={isLoading}
          noShowsCount={noShowsCount}
          noShowsLabelKey={noShowsLabelKey}
          noShowsDescKey={noShowsDescKey}
        />
      );

    case "sales_or_tasks":
      if (hasRole(["SUPER_ADMIN", "ADMIN", "MANAGER"])) {
        return (
          <Card className={`${cardBase} cursor-pointer hover:shadow-md transition-shadow flex flex-col`} onClick={() => navigate("/dashboard/sales-and-prep")}>
            <CardHeader className={cardHeaderBase}>
              <div className="flex items-center gap-2">
                <DollarSign className="w-4 h-4 text-emerald-500" />
                <CardTitle className="text-base font-bold text-slate-900 dark:text-white tracking-tight">
                  {t("dashboard.sales.title") || "Sales Analysis"}
                </CardTitle>
              </div>
              <div className="flex items-center gap-1.5">
                <Badge variant="outline" className="text-slate-500 border-none px-0 text-[10px] font-bold h-4">
                  {todaySales?.connected ? "LIVE" : "POS"}
                </Badge>
                <ArrowRight className="w-4 h-4 text-slate-400" />
              </div>
            </CardHeader>
            <CardContent className="flex flex-col flex-1 px-6 pb-6 pt-2 min-h-0">
              {salesLoading ? (
                <div className="text-sm text-slate-400">{t("dashboard.sales.loading") || "Loading…"}</div>
              ) : !todaySales?.connected ? (
                <p className="text-sm text-slate-600 dark:text-slate-400">{t("dashboard.sales.connect_pos") || "Connect your POS in Settings to see today's sales."}</p>
              ) : (
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-500 dark:text-slate-400">{t("dashboard.sales.total") || "Revenue"}</span>
                    <span className="font-bold text-slate-900 dark:text-white">{todaySales?.currency || ""} {(todaySales?.total_sales ?? 0).toLocaleString(locale, { minimumFractionDigits: 0 })}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-500 dark:text-slate-400">{t("dashboard.sales.orders") || "Orders"}</span>
                    <span className="font-medium text-slate-700 dark:text-slate-300">{todaySales?.order_count ?? 0}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-500 dark:text-slate-400">{t("dashboard.sales.avg_ticket") || "Avg ticket"}</span>
                    <span className="font-medium text-slate-700 dark:text-slate-300">{todaySales?.currency || ""} {(todaySales?.avg_ticket ?? 0).toFixed(2)}</span>
                  </div>
                </div>
              )}
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); navigate("/dashboard/sales-and-prep"); }}
                className="flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline mt-auto pt-4"
              >
                {t("dashboard.sales.see_more") || "See more"}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </CardContent>
          </Card>
        );
      }
      return (
        <Card className={cardBase}>
          <CardHeader className={cardHeaderBase}>
            <div className="flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-slate-400 dark:text-slate-500" />
              <CardTitle className="text-base font-bold text-slate-900 dark:text-white tracking-tight">
                {t("dashboard.tasks.title")}
              </CardTitle>
            </div>
            <Badge variant="outline" className="text-slate-500 border-none px-0 text-[10px] font-bold h-4">{isLoading ? "..." : (summary?.tasks_due as unknown[])?.length || 0} TODAY</Badge>
          </CardHeader>
          <CardContent className="flex min-h-0 flex-1 flex-col space-y-4 px-6 pb-6 pt-2">
            {isLoading ? (
              <div className="text-sm text-slate-400">{t("dashboard.tasks.loading")}</div>
            ) : (summary?.tasks_due as TaskDueItem[])?.length > 0 ? (
              (summary?.tasks_due as TaskDueItem[]).slice(0, 4).map((task: TaskDueItem, i: number) => (
                <div key={i} className="flex items-center justify-between group cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 p-1 -mx-1 rounded-lg transition-colors">
                  <span className="text-sm text-slate-700 dark:text-slate-300 truncate pr-4">{task.label}</span>
                  <span className={`text-[10px] whitespace-nowrap tracking-wider ${task.status === "OVERDUE" ? "text-red-500 font-bold" : "text-slate-500 dark:text-slate-400 font-medium"}`}>{task.status}</span>
                </div>
              ))
            ) : (
              <div className="text-sm text-slate-500 py-2 text-center">{t("dashboard.tasks.none")}</div>
            )}
          </CardContent>
        </Card>
      );

    case "operations": {
      // Operations widget - purely operational productivity signals.
      // Replaces the former review-based stats (negative reviews /
      // average rating) that were deprecated when the Shift Reviews
      // feature was removed. The three rows below pull from the
      // `analytics` and `operations.next_delivery` payloads the
      // summary endpoint already emits - zero new backend work.
      const az = summary?.analytics as Record<string, number> | undefined;
      const openTasks = az?.tasks_open_today ?? 0;
      const urgentOpen = az?.urgent_tasks_open ?? 0;
      const nextDel = operations?.next_delivery as
        | { supplier?: string; date?: string }
        | undefined;
      const supplier =
        nextDel?.supplier && nextDel.supplier !== "None" ? nextDel.supplier : null;
      const deliveryDate =
        nextDel?.date && nextDel.date !== "None" ? nextDel.date : null;
      const completion = (operations?.completion_rate as number) || 0;
      return (
        <Card className={cardBase}>
          <CardHeader className={cardHeaderBase}>
            <CardTitle className="text-sm md:text-base font-bold text-slate-900 dark:text-white tracking-tight">
              {t("dashboard.operations.title")}
            </CardTitle>
            <Calendar className="w-4 h-4 text-slate-300 dark:text-slate-600" />
          </CardHeader>
          <CardContent className="flex min-h-0 flex-1 flex-col space-y-4 pt-2 pb-6 px-6">
            <div className="flex items-baseline justify-between gap-2">
              <div>
                <div className="text-3xl font-black tracking-tight text-slate-900 dark:text-white">
                  {isLoading ? "…" : completion}%
                </div>
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {t("dashboard.operations.completion_today")}
                </div>
              </div>
              {!isLoading && urgentOpen > 0 ? (
                <Badge
                  variant="outline"
                  className="border-red-200 bg-red-50 text-red-700 dark:border-red-900/40 dark:bg-red-950/30 dark:text-red-300 text-[10px] font-bold h-5 px-2"
                >
                  {urgentOpen} {t("dashboard.operations.urgent")}
                </Badge>
              ) : null}
            </div>

            <div className="space-y-3 pt-1">
              <div className="flex items-start gap-3">
                <ListTodo
                  className={cn(
                    "w-4 h-4 mt-0.5 shrink-0",
                    openTasks > 0
                      ? "text-amber-500"
                      : "text-slate-300 dark:text-slate-600",
                  )}
                />
                <p className="text-sm text-slate-700 dark:text-slate-300">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {isLoading ? "…" : openTasks}
                  </span>{" "}
                  {t("dashboard.operations.open_tasks")}
                </p>
              </div>
              <div className="flex items-start gap-3">
                <Package
                  className={cn(
                    "w-4 h-4 mt-0.5 shrink-0",
                    supplier
                      ? "text-violet-500"
                      : "text-slate-300 dark:text-slate-600",
                  )}
                />
                <p className="text-sm text-slate-700 dark:text-slate-300 min-w-0">
                  {supplier && deliveryDate ? (
                    <>
                      <span className="font-semibold text-slate-900 dark:text-white truncate">
                        {supplier}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        {" "}
                        · {deliveryDate}
                      </span>
                    </>
                  ) : (
                    t("dashboard.operations.no_delivery")
                  )}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      );
    }

    case "wellbeing":
      return (
        <Card className={cardBase}>
          <CardHeader className={cardHeaderBase}>
            <CardTitle className="text-sm md:text-base font-bold text-slate-900 dark:text-white tracking-tight">
              {t("dashboard.wellbeing.title")}
            </CardTitle>
            <Heart className="w-4 h-4 text-slate-300 dark:text-slate-600" />
          </CardHeader>
          <CardContent className="flex min-h-0 flex-1 flex-col space-y-4 pt-2 pb-6 px-6">
            <div className="bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl">
              <p className="text-sm text-slate-700 dark:text-slate-300 font-semibold truncate">
                {isLoading
                  ? t("dashboard.wellbeing.loading")
                  : ((wellbeing?.risk_staff as { name?: string }[])?.length || 0) > 0
                    ? `${(wellbeing?.risk_staff as { name: string }[])[0].name} ${t("dashboard.wellbeing.flagged")}`
                    : t("dashboard.wellbeing.none")}
              </p>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-1">
                {t("dashboard.wellbeing.based_on")}
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Clock className="w-4 h-4 text-slate-300 dark:text-slate-600" />
                  <p className="text-sm text-slate-700 dark:text-slate-300">
                    <span className="font-semibold text-slate-900 dark:text-white">{isLoading ? "…" : (wellbeing?.swap_requests as number) || 0}</span>{" "}
                    {t("dashboard.wellbeing.swap_requests")}
                  </p>
                </div>
                {((wellbeing?.swap_requests as number) || 0) > 0 && (
                  <Badge variant="outline" className="border-none text-[10px] font-bold h-5 px-2 text-amber-600 dark:text-amber-400">
                    NEW
                  </Badge>
                )}
              </div>
              <div className="flex items-start gap-3">
                <Users className="w-4 h-4 text-slate-300 dark:text-slate-600 mt-0.5 shrink-0" />
                <p className="text-sm text-slate-700 dark:text-slate-300">
                  <span className="font-semibold text-slate-900 dark:text-white">{isLoading ? "…" : (wellbeing?.new_hires as number) || 0}</span>{" "}
                  {t("dashboard.wellbeing.new_hires_7d")}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      );

    case "live_attendance": {
      const present = (attendance?.present_count as number) ?? 0;
      const active = (attendance?.active_shifts as number) ?? 0;
      return (
        <Card className={cardBase}>
          <CardHeader className={cardHeaderBase}>
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-sky-500" />
              <CardTitle className="text-sm md:text-base font-bold text-slate-900 dark:text-white tracking-tight">
                {t("dashboard.live_attendance.title")}
              </CardTitle>
            </div>
            <Badge variant="outline" className="border-emerald-200/60 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-[10px] font-bold h-5 px-2">
              LIVE
            </Badge>
          </CardHeader>
          <CardContent className="flex min-h-0 flex-1 flex-col space-y-4 pt-2 pb-6 px-6">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">{t("dashboard.live_attendance.subtitle")}</p>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <div className="text-3xl font-black tracking-tight text-slate-900 dark:text-white">
                  {isLoading ? "…" : present}
                </div>
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {t("dashboard.live_attendance.present")}
                </div>
              </div>
              <div>
                <div className="text-3xl font-black tracking-tight text-slate-900 dark:text-white">
                  {isLoading ? "…" : active}
                </div>
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {t("dashboard.live_attendance.active_shifts")}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate("/dashboard/attendance")}
              className="mt-auto flex items-center gap-1 text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
            >
              {t("dashboard.live_attendance.view")}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </CardContent>
        </Card>
      );
    }

    case "compliance_risk": {
      const az = summary?.analytics as Record<string, number> | undefined;
      const safetyOpen = az?.safety_alerts_open ?? 0;
      const incOpen = az?.incidents_open ?? 0;
      const missingGeo = az?.missing_geo_clock_ins ?? 0;
      // safetyOpen is HIGH/CRITICAL only; incOpen is all open incidents (superset). Do not sum both.
      const risk = incOpen + missingGeo;
      return (
        <Card className={cardBase}>
          <CardHeader className={cardHeaderBase}>
            <div className="flex items-center gap-2">
              <ShieldAlert className={`w-4 h-4 ${risk > 0 ? "text-amber-500" : "text-slate-400"}`} />
              <CardTitle className="text-sm md:text-base font-bold text-slate-900 dark:text-white tracking-tight">
                {t("dashboard.compliance_risk.title")}
              </CardTitle>
            </div>
            <Badge variant="outline" className="border-none text-[10px] font-bold h-5 px-2 text-slate-500">
              {isLoading ? "…" : risk}
            </Badge>
          </CardHeader>
          <CardContent className="flex min-h-0 flex-1 flex-col space-y-3 pt-2 pb-6 px-6">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">{t("dashboard.compliance_risk.subtitle")}</p>
            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-slate-500 dark:text-slate-400">{t("dashboard.compliance_risk.safety")}</span>
                <span className={`font-semibold ${safetyOpen > 0 ? "text-amber-600 dark:text-amber-400" : "text-slate-900 dark:text-white"}`}>
                  {isLoading ? "…" : safetyOpen}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-slate-500 dark:text-slate-400">{t("dashboard.compliance_risk.incidents")}</span>
                <span className={`font-semibold ${incOpen > 0 ? "text-amber-600 dark:text-amber-400" : "text-slate-900 dark:text-white"}`}>
                  {isLoading ? "…" : incOpen}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-slate-500 dark:text-slate-400">{t("dashboard.compliance_risk.missing_geo")}</span>
                <span className={`font-semibold ${missingGeo > 0 ? "text-red-600 dark:text-red-400" : "text-slate-900 dark:text-white"}`}>
                  {isLoading ? "…" : missingGeo}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate("/dashboard/analytics")}
              className="mt-auto flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:underline"
            >
              {t("dashboard.compliance_risk.open")}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </CardContent>
        </Card>
      );
    }

    case "inventory_delivery": {
      const nextDel = operations?.next_delivery as { supplier?: string; date?: string } | undefined;
      const supplier = nextDel?.supplier && nextDel.supplier !== "None" ? nextDel.supplier : null;
      const dStr = nextDel?.date && nextDel.date !== "None" ? nextDel.date : null;
      return (
        <Card className={cardBase}>
          <CardHeader className={cardHeaderBase}>
            <div className="flex items-center gap-2">
              <Package className="w-4 h-4 text-violet-500" />
              <CardTitle className="text-sm md:text-base font-bold text-slate-900 dark:text-white tracking-tight">
                {t("dashboard.inventory_delivery.title")}
              </CardTitle>
            </div>
            <Badge variant="outline" className="text-slate-500 border-none px-0 text-[10px] font-bold h-4">
              PO
            </Badge>
          </CardHeader>
          <CardContent className="flex min-h-0 flex-1 flex-col space-y-3 pt-2 pb-6 px-6">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">{t("dashboard.inventory_delivery.subtitle")}</p>
            {isLoading ? (
              <div className="text-sm text-slate-400">{t("dashboard.status.updating")}</div>
            ) : supplier && dStr ? (
              <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40 px-3 py-2">
                <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">{supplier}</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{dStr}</div>
              </div>
            ) : (
              <p className="text-sm text-slate-600 dark:text-slate-400">{t("dashboard.inventory_delivery.none")}</p>
            )}
            {hasRole(["SUPER_ADMIN", "ADMIN", "MANAGER"]) && (
              <button
                type="button"
                onClick={() => navigate("/dashboard/inventory")}
                className="mt-auto flex items-center gap-1 text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline"
              >
                {t("dashboard.inventory_delivery.view")}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </CardContent>
        </Card>
      );
    }

    case "task_execution": {
      const az = summary?.analytics as Record<string, number> | undefined;
      const total = az?.tasks_total_today ?? 0;
      const done = az?.tasks_completed_today ?? 0;
      const open = az?.tasks_open_today ?? 0;
      const urgent = az?.urgent_tasks_open ?? 0;
      const pct = total > 0 ? Math.round((done / total) * 100) : 0;
      return (
        <Card className={cardBase}>
          <CardHeader className={cardHeaderBase}>
            <div className="flex items-center gap-2">
              <ListTodo className="w-4 h-4 text-orange-500" />
              <CardTitle className="text-sm md:text-base font-bold text-slate-900 dark:text-white tracking-tight">
                {t("dashboard.task_execution.title")}
              </CardTitle>
            </div>
            <Badge variant="outline" className="border-none text-[10px] font-bold h-5 px-2 text-slate-600 dark:text-slate-300">
              {isLoading ? "…" : `${pct}%`}
            </Badge>
          </CardHeader>
          <CardContent className="flex min-h-0 flex-1 flex-col space-y-3 pt-2 pb-6 px-6">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">{t("dashboard.task_execution.subtitle")}</p>
            <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-orange-400 to-emerald-500 transition-all duration-500"
                style={{ width: `${isLoading ? 0 : pct}%` }}
              />
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div>
                <div className="text-lg font-bold text-slate-900 dark:text-white">{isLoading ? "…" : done}</div>
                <div className="text-[10px] text-slate-500">{t("dashboard.task_execution.done")}</div>
              </div>
              <div>
                <div className="text-lg font-bold text-slate-900 dark:text-white">{isLoading ? "…" : open}</div>
                <div className="text-[10px] text-slate-500">{t("dashboard.task_execution.open")}</div>
              </div>
              <div>
                <div className={`text-lg font-bold ${urgent > 0 ? "text-red-500" : "text-slate-900 dark:text-white"}`}>
                  {isLoading ? "…" : urgent}
                </div>
                <div className="text-[10px] text-slate-500">{t("dashboard.task_execution.urgent")}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate("/dashboard/tasks")}
              className="mt-auto flex items-center gap-1 text-xs font-medium text-orange-600 dark:text-orange-400 hover:underline"
            >
              {t("dashboard.task_execution.open_board")}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </CardContent>
        </Card>
      );
    }

    case "take_orders":
      return (
        <TakeOrdersDashboardCard
          cardBase={cardBase}
          cardHeaderBase={cardHeaderBase}
          t={t}
          navigate={navigate}
        />
      );

    case "reservations":
      return (
        <ReservationsDashboardCard
          cardBase={cardBase}
          cardHeaderBase={cardHeaderBase}
          t={t}
          navigate={navigate}
          hasRole={hasRole}
        />
      );

    case "retail_store_ops": {
      const nextDel = operations?.next_delivery as { supplier?: string; date?: string } | undefined;
      const supplier = nextDel?.supplier && nextDel.supplier !== "None" ? nextDel.supplier : null;
      const dStr = nextDel?.date && nextDel.date !== "None" ? nextDel.date : null;
      const present = (attendance?.present_count as number) ?? 0;
      return (
        <Card
          className={`${cardBase} cursor-pointer hover:shadow-md transition-shadow flex flex-col`}
          onClick={() => navigate("/dashboard/inventory")}
        >
          <CardHeader className={cardHeaderBase}>
            <div className="flex items-start gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                <Store className="w-5 h-5" aria-hidden />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <CardTitle className="text-sm md:text-base font-bold text-slate-900 dark:text-white tracking-tight">
                    {t("dashboard.retail_store_ops.title")}
                  </CardTitle>
                  <Badge variant="secondary" className="text-[10px] font-bold h-5 px-2 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20">
                    {t("dashboard.retail_store_ops.badge")}
                  </Badge>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{t("dashboard.retail_store_ops.subtitle")}</p>
              </div>
            </div>
          </CardHeader>
          <CardContent className="flex min-h-0 flex-1 flex-col space-y-3 pt-0 pb-6 px-6">
            <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40 px-3 py-2">
              <div className="text-2xl font-black text-slate-900 dark:text-white">{isLoading ? "…" : present}</div>
              <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">{t("dashboard.retail_store_ops.kpi_clocked_in")}</div>
            </div>
            {isLoading ? (
              <div className="text-sm text-slate-400">{t("dashboard.status.updating")}</div>
            ) : supplier && dStr ? (
              <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.06] dark:bg-emerald-950/20 px-3 py-2">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">{t("dashboard.inventory_delivery.title")}</div>
                <div className="text-xs font-semibold text-slate-900 dark:text-white truncate mt-0.5">{supplier}</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">{dStr}</div>
              </div>
            ) : (
              <p className="text-sm text-slate-600 dark:text-slate-400">{t("dashboard.retail_store_ops.empty_hint")}</p>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                navigate("/dashboard/inventory");
              }}
              className="mt-auto flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline"
            >
              {t("dashboard.retail_store_ops.open")}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </CardContent>
        </Card>
      );
    }

    case "jobsite_crew": {
      const active = (attendance?.active_shifts as number) ?? 0;
      const gaps = (attendance?.shift_gaps as number) ?? 0;
      const onSite = (attendance?.present_count as number) ?? 0;
      return (
        <Card
          className={`${cardBase} cursor-pointer hover:shadow-md transition-shadow flex flex-col`}
          onClick={() => navigate("/dashboard/scheduling")}
        >
          <CardHeader className={cardHeaderBase}>
            <div className="flex items-start gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/12 text-amber-600 dark:text-amber-400">
                <HardHat className="w-5 h-5" aria-hidden />
              </div>
              <div className="min-w-0 flex-1">
                <CardTitle className="text-sm md:text-base font-bold text-slate-900 dark:text-white tracking-tight">
                  {t("dashboard.jobsite_crew.title")}
                </CardTitle>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{t("dashboard.jobsite_crew.subtitle")}</p>
              </div>
            </div>
          </CardHeader>
          <CardContent className="flex min-h-0 flex-1 flex-col space-y-3 pt-0 pb-6 px-6">
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40 px-2 py-2 text-center sm:text-left">
                <div className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tabular-nums">{isLoading ? "…" : onSite}</div>
                <div className="text-[9px] sm:text-[10px] font-semibold text-slate-500 dark:text-slate-400 leading-tight">{t("dashboard.jobsite_crew.kpi_on_site")}</div>
              </div>
              <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40 px-2 py-2 text-center sm:text-left">
                <div className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tabular-nums">{isLoading ? "…" : active}</div>
                <div className="text-[9px] sm:text-[10px] font-semibold text-slate-500 dark:text-slate-400 leading-tight">{t("dashboard.jobsite_crew.active_shifts")}</div>
              </div>
              <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40 px-2 py-2 text-center sm:text-left">
                <div className={`text-xl sm:text-2xl font-black tabular-nums ${gaps > 0 ? "text-amber-600 dark:text-amber-400" : "text-slate-900 dark:text-white"}`}>
                  {isLoading ? "…" : gaps}
                </div>
                <div className="text-[9px] sm:text-[10px] font-semibold text-slate-500 dark:text-slate-400 leading-tight">{t("dashboard.jobsite_crew.open_roles")}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                navigate("/dashboard/scheduling");
              }}
              className="mt-auto flex items-center gap-1 text-xs font-medium text-amber-600 dark:text-amber-400 hover:underline"
            >
              {t("dashboard.jobsite_crew.open")}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </CardContent>
        </Card>
      );
    }

    case "ops_reports":
      return (
        <OpsReportsEnterpriseCard cardBase={cardBase} cardHeaderBase={cardHeaderBase} t={t} navigate={navigate} />
      );

    case "staff_inbox":
      return (
        <StaffInboxEnterpriseCard cardBase={cardBase} cardHeaderBase={cardHeaderBase} t={t} navigate={navigate} />
      );

    case "team_travel":
      return (
        <CategoryTasksCard
          cardBase={cardBase}
          cardHeaderBase={cardHeaderBase}
          t={t}
          navigate={navigate}
          bucket="team_travel"
          titleKey="dashboard.team_travel.title"
          icon={Plane}
          tone="sky"
          moreHref="/dashboard/staff-requests?lane=team_travel"
          rowDetailHref={buildInboxRowDetailHref({ lane: "team_travel" })}
        />
      );

    case "team_medical_service":
      return (
        <CategoryTasksCard
          cardBase={cardBase}
          cardHeaderBase={cardHeaderBase}
          t={t}
          navigate={navigate}
          bucket="team_medical_service"
          titleKey="dashboard.team_medical_service.title"
          icon={Heart}
          tone="rose"
          moreHref="/dashboard/staff-requests?lane=team_medical_service"
          rowDetailHref={buildInboxRowDetailHref({ lane: "team_medical_service" })}
        />
      );

    case "tasks_demands":
      return (
        <TasksDemandsCard cardBase={cardBase} cardHeaderBase={cardHeaderBase} t={t} navigate={navigate} />
      );

    case "meetings_reminders":
      return (
        <MeetingsRemindersCard cardBase={cardBase} cardHeaderBase={cardHeaderBase} t={t} navigate={navigate} />
      );

    case "clock_ins":
      return (
        <ClockInsCard cardBase={cardBase} cardHeaderBase={cardHeaderBase} t={t} navigate={navigate} />
      );

    case "staff_daily_progress":
      return (
        <StaffDailyProgressCard
          cardBase={cardBase}
          cardHeaderBase={cardHeaderBase}
          t={t}
          navigate={navigate}
        />
      );

    case "incidents":
      return (
        <RecentIncidentsCard cardBase={cardBase} cardHeaderBase={cardHeaderBase} t={t} navigate={navigate} />
      );

    case "urgent_top":
      return (
        <CategoryTasksCard
          cardBase={cardBase}
          cardHeaderBase={cardHeaderBase}
          t={t}
          navigate={navigate}
          bucket="urgent"
          titleKey="dashboard.urgent_top.title"
          icon={Flame}
          tone="rose"
          moreHref="/dashboard/staff-requests?priority=URGENT"
          rowDetailHref={buildInboxRowDetailHref({ priority: "URGENT" })}
        />
      );

    case "human_resources":
      return (
        <CategoryTasksCard
          cardBase={cardBase}
          cardHeaderBase={cardHeaderBase}
          t={t}
          navigate={navigate}
          bucket="human_resources"
          titleKey="dashboard.human_resources.title"
          icon={Briefcase}
          tone="violet"
          // HR widget aggregates HR + DOCUMENT + PAYROLL (see
          // BUCKET_TO_CATEGORIES on the backend) so unpaid wages show here.
          moreHref="/dashboard/staff-requests?lane=human_resources"
          rowDetailHref={buildInboxRowDetailHref({ lane: "human_resources" })}
        />
      );

    case "finance":
      return (
        <CategoryTasksCard
          cardBase={cardBase}
          cardHeaderBase={cardHeaderBase}
          t={t}
          navigate={navigate}
          bucket="finance"
          titleKey="dashboard.finance.title"
          icon={Wallet}
          tone="emerald"
          // Finance widget aggregates vendor/AP invoices (FINANCE only).
          moreHref="/dashboard/staff-requests?list=finance"
          rowDetailHref={buildInboxRowDetailHref({ lane: "finance" })}
        />
      );

    case "maintenance":
      return (
        <CategoryTasksCard
          cardBase={cardBase}
          cardHeaderBase={cardHeaderBase}
          t={t}
          navigate={navigate}
          bucket="maintenance"
          titleKey="dashboard.maintenance.title"
          icon={Wrench}
          tone="amber"
          moreHref="/dashboard/staff-requests?lane=maintenance"
          rowDetailHref={buildInboxRowDetailHref({ lane: "maintenance" })}
        />
      );

    case "operations_tasks":
      return (
        <CategoryTasksCard
          cardBase={cardBase}
          cardHeaderBase={cardHeaderBase}
          t={t}
          navigate={navigate}
          bucket="operations"
          titleKey="dashboard.operations_tasks.title"
          icon={ListTodo}
          tone="emerald"
          moreHref="/dashboard/operations/live"
          rowDetailHref={buildInboxRowDetailHref({ lane: "operations_tasks" })}
        />
      );

    case "purchase_orders":
      return (
        <CategoryTasksCard
          cardBase={cardBase}
          cardHeaderBase={cardHeaderBase}
          t={t}
          navigate={navigate}
          bucket="purchase_orders"
          titleKey="dashboard.purchase_orders.title"
          icon={ShoppingBag}
          tone="sky"
          moreHref="/dashboard/staff-requests?lane=purchase_orders"
          rowDetailHref={buildInboxRowDetailHref({ lane: "purchase_orders" })}
        />
      );

    case "miscellaneous":
      return (
        <CategoryTasksCard
          cardBase={cardBase}
          cardHeaderBase={cardHeaderBase}
          t={t}
          navigate={navigate}
          bucket="miscellaneous"
          titleKey="dashboard.miscellaneous.title"
          icon={Layers}
          tone="slate"
          moreHref="/dashboard/staff-requests?lane=miscellaneous"
          rowDetailHref={buildInboxRowDetailHref({ lane: "miscellaneous" })}
        />
      );

    default:
      return null;
  }
}

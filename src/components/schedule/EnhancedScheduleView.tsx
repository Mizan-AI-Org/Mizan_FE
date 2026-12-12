import { Loader2, Download, FileSpreadsheet, FileText, CalendarDays, Table2, List } from "lucide-react";
import { WeeklyTimeGridView } from "./WeeklyTimeGridView";
import { RotaWeekView } from "./RotaViews";
import { StaffScheduleListView } from "./StaffScheduleListView";
import { StaffTimesheetView } from "./StaffTimesheetView";
import ShiftModal from "@/components/ShiftModal";
import { PlanningWarningsBanner } from "@/components/schedule/PlanningWarningsBanner";
import type { Shift, StaffMember, WeeklyScheduleData, BackendShift, TaskPriority } from "@/types/schedule";
import { displayShiftTitle } from "@/lib/shiftDisplay";
import { mergeTeamShifts } from "@/lib/mergeTeamShifts";
import { useLanguage } from "@/hooks/use-language";
import { startOfWeek, endOfWeek, format, addDays, parseISO, addWeeks, addMonths, isBefore, isEqual } from "date-fns";
import { API_BASE } from "@/lib/api";
import { toast } from "sonner";
import React, { useState, useMemo, useCallback } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { AuthContextType } from "@/contexts/AuthContext.types";
import { getStaffColor } from "@/lib/utils";
import { exportTimesheetToPDF, exportTimesheetToExcel } from "@/utils/timesheetExport";
import { Button } from "@/components/ui/button";
import { HUB_TABS_TRIGGER, MIZAN_ELEVATED_CARD } from "@/lib/mizan-ui";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/** API returns a placeholder row with `id: ""` when the week has no DB schedule yet — ignore it and create. */
async function resolveWeeklyScheduleId(
  token: string,
  weekStart: string,
  weekEnd: string,
): Promise<string | null> {
  const headers = { Authorization: `Bearer ${token}` };

  const fetchPersisted = async (): Promise<WeeklyScheduleData | undefined> => {
    const response = await fetch(
      `${API_BASE}/scheduling/weekly-schedules/?week_start=${encodeURIComponent(weekStart)}`,
      { headers },
    );
    if (!response.ok) return undefined;
    const listJson = await response.json();
    const listData = (listJson?.results ?? listJson) as WeeklyScheduleData[];
    if (!Array.isArray(listData)) return undefined;
    const row = listData.find((s) => s.week_start === weekStart);
    if (!row?.id) return undefined;
    return row;
  };

  const existing = await fetchPersisted();
  if (existing?.id) return String(existing.id);

  const createRes = await fetch(`${API_BASE}/scheduling/weekly-schedules/`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ week_start: weekStart, week_end: weekEnd, is_published: false }),
  });
  if (createRes.ok) {
    const created = (await createRes.json()) as WeeklyScheduleData;
    if (created?.id) return String(created.id);
  }

  const afterCreate = await fetchPersisted();
  return afterCreate?.id ? String(afterCreate.id) : null;
}

/**
 * EnhancedScheduleView serves as the main scheduling hub.
 * It now prioritizes the 24-hour weekly grid view for optimized staff allocation.
 */
const EnhancedScheduleView: React.FC = () => {
  const { hasRole } = useAuth() as AuthContextType;
  const { t } = useLanguage();
  const canEditShifts = hasRole?.([ 'SUPER_ADMIN', 'ADMIN', 'MANAGER', 'OWNER' ]) ?? false;

  const [currentView, setCurrentView] = useState<"week" | "shifts" | "timesheet" | "list">("week");
  const [currentDate, setCurrentDate] = useState(new Date());
  const [isShiftModalOpen, setIsShiftModalOpen] = useState(false);
  const [currentShift, setCurrentShift] = useState<Shift | null>(null);
  const [shiftModalOpensInView, setShiftModalOpensInView] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const openExistingShift = useCallback((shift: Shift) => {
    setShiftModalOpensInView(true);
    setCurrentShift(shift);
    setIsShiftModalOpen(true);
  }, []);

  const openCreateShift = useCallback(() => {
    setShiftModalOpensInView(false);
    setCurrentShift(null);
    setIsShiftModalOpen(true);
  }, []);

  const toYMD = (d: Date) => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

  const getWeekStart = (date: Date) => {
    const d = new Date(date);
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    return new Date(d.setDate(diff));
  };

  // Fetch staff members
  const { data: staffMembers = [], isLoading: isLoadingStaff } = useQuery<StaffMember[]>({
    queryKey: ["staff-members"],
    queryFn: async () => {
      const response = await fetch(`${API_BASE}/staff/`, {
        headers: {
          Authorization: `Bearer ${localStorage.getItem("access_token")}`,
        },
      });
      if (!response.ok) throw new Error("Failed to fetch staff");
      const json = await response.json();
      const staffArr = (
        Array.isArray(json?.data)
          ? json.data
          : Array.isArray(json?.results)
            ? json.results
            : Array.isArray(json)
              ? json
              : []
      ) as Record<string, unknown>[];
      return staffArr.map((s: Record<string, unknown>) => {
        const id = String(s.id ?? (s.user as Record<string, unknown>)?.id ?? "").trim();
        const firstName = String(s.first_name ?? '');
        const lastName = String(s.last_name ?? '');
        return {
          id,
          user: { id, first_name: firstName, last_name: lastName },
          first_name: firstName,
          last_name: lastName,
          role: s.role as string | undefined,
          tags: Array.isArray((s.profile as { tags?: string[] } | undefined)?.tags)
            ? (s.profile as { tags: string[] }).tags
            : [],
        } satisfies StaffMember;
      });
    },
  });

  // Fetch shifts for the current week (filter by week_start - list is paginated
  // and older/current weeks fall off page 1 when many future schedules exist).
  const weekStartStr = toYMD(getWeekStart(currentDate));
  const { data: scheduleData, isLoading: isLoadingShifts, refetch: refetchShifts } = useQuery<WeeklyScheduleData>({
    queryKey: ["weekly-schedule", weekStartStr],
    queryFn: async () => {
      const token = localStorage.getItem("access_token");
      const headers = { Authorization: `Bearer ${token}` };
      const weekEndStr = toYMD(addDays(getWeekStart(currentDate), 6));

      if (canEditShifts && token) {
        await resolveWeeklyScheduleId(token, weekStartStr, weekEndStr);
      }

      const response = await fetch(
        `${API_BASE}/scheduling/weekly-schedules/?week_start=${encodeURIComponent(weekStartStr)}`,
        { headers },
      );
      if (!response.ok) throw new Error("Failed to fetch schedules");
      const listJson = await response.json();
      const listData = (listJson?.results ?? listJson) as WeeklyScheduleData[];
      const persisted = Array.isArray(listData)
        ? listData.find((s) => s.week_start === weekStartStr && s.id)
        : undefined;
      if (persisted) return persisted;

      const placeholder = Array.isArray(listData)
        ? listData.find((s) => s.week_start === weekStartStr)
        : undefined;

      return {
        id: placeholder?.id || "",
        week_start: weekStartStr,
        week_end: weekEndStr,
        is_published: placeholder?.is_published ?? false,
        assigned_shifts: placeholder?.assigned_shifts ?? [],
        process_occurrences: placeholder?.process_occurrences ?? [],
        planning_warnings: placeholder?.planning_warnings ?? [],
      };
    },
    // Light polling so newly generated schedules show up on the calendar
    // without requiring a manual refresh/navigation. 90s is plenty for a
    // background-generated artefact and halves request volume vs. 45s.
    refetchInterval: 90_000,
    refetchIntervalInBackground: false,
  });

  const shifts: Shift[] = useMemo(() => {
    const toHHmm = (val: string) => {
      if (!val) return "00:00";
      const m = val.match(/^\d{2}:\d{2}/);
      if (m) return m[0];
      const d = new Date(val);
      if (!isNaN(d.getTime())) {
        return format(d, "HH:mm");
      }
      return "00:00";
    };

    const mapBackendShift = (shift: BackendShift): Shift => {
      const members = shift.staff_members?.length ? shift.staff_members : (shift.staff ? [shift.staff] : []);
      const firstStaffId = members[0] || shift.staff;
      const staffInfoDetails = shift.staff_info
        ? [{
            id: String(shift.staff_info.id),
            first_name: shift.staff_info.first_name || "",
            last_name: shift.staff_info.last_name || "",
          }]
        : undefined;
      return {
        id: shift.id,
        source: "shift",
        title: displayShiftTitle(shift),
        start: toHHmm(shift.start_time),
        end: toHHmm(shift.end_time),
        date: shift.shift_date,
        type: "confirmed" as const,
        day: new Date(shift.shift_date).getDay() === 0 ? 6 : new Date(shift.shift_date).getDay() - 1,
        staffId: firstStaffId ?? shift.staff,
        staff_members: members,
        staff_members_details: shift.staff_members_details?.length
          ? shift.staff_members_details
          : staffInfoDetails,
        color: firstStaffId ? getStaffColor(firstStaffId) : (shift.color || "#6b7280"),
        role: shift.role,
        location: shift.location,
        location_data: shift.location_data ?? undefined,
        task_templates: shift.task_templates ?? [],
        task_templates_details: shift.task_templates_details,
        staff_templates: shift.staff_templates ?? {},
        tasks: (shift.tasks ?? []).map((t: { id?: string; title: string; priority?: string }) => ({
          id: t.id,
          title: t.title,
          priority: (t.priority as TaskPriority) || "MEDIUM",
        })),
        isRecurring: !!shift.is_recurring,
        recurrence_group_id: shift.recurrence_group_id ?? undefined,
        recurringEndDate: shift.recurrence_end_date ?? undefined,
        frequency: shift.is_recurring ? "WEEKLY" : undefined,
      };
    };

    // Only rostered assigned shifts belong on this grid. `process_occurrences` are standing
    // Processes & Tasks templates (often DAILY) and look like silent "recurrence" when merged.
    const mapped = (scheduleData?.assigned_shifts ?? []).map(mapBackendShift);
    return mergeTeamShifts(mapped);
  }, [scheduleData]);

  const isLoading = isLoadingStaff || isLoadingShifts;

  const withSeconds = (t: string) => (t && t.length === 5 ? `${t}:00` : t);
  const toMinutes = (t: string) => {
    const [h, m] = (t || "0:0").split(":").map(Number);
    return (h || 0) * 60 + (m || 0);
  };
  const addOneDayYMD = (dStr: string) => {
    const d = new Date(`${dStr}T12:00:00`);
    d.setDate(d.getDate() + 1);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  };
  const makeISO = (dStr: string, tStr: string) => {
    const d = new Date(`${dStr}T${withSeconds(tStr)}`);
    const offsetMin = -d.getTimezoneOffset();
    const sign = offsetMin >= 0 ? "+" : "-";
    const abs = Math.abs(offsetMin);
    return `${dStr}T${withSeconds(tStr)}${sign}${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
  };
  /** End datetime: bump calendar date when end clock is on/before start (overnight). */
  const makeEndISO = (dStr: string, startT: string, endT: string) => {
    const endDate = toMinutes(endT) <= toMinutes(startT) ? addOneDayYMD(dStr) : dStr;
    return makeISO(endDate, endT);
  };

  const handleSaveShift = async (shift: Shift) => {
    const token = localStorage.getItem("access_token");
    if (!token) {
      toast.error(t("schedule.not_authenticated"));
      return;
    }
    if (shift.source === "process" || String(shift.id).startsWith("process-")) {
      toast.info(t("schedule.process_edit_hint"));
      setIsShiftModalOpen(false);
      return;
    }
    const isUpdate = shifts.some((s) => s.id === shift.id && !String(s.id).startsWith("temp"));
    const staffIds = (shift.staff_members?.length ? shift.staff_members : shift.staffIds?.length ? shift.staffIds : null) ?? [shift.staffId];
    const title = (shift.title || "").trim() || "Shift";
    const tasksPayload = (shift.tasks || []).map((t) => ({ title: t.title, priority: t.priority || "MEDIUM" }));

    try {
      // -- Recurring: use batch API (one request create, or delete+create for edit) --
      const hasCustomDays = Array.isArray(shift.days_of_week) && shift.days_of_week.length > 0;
      const isRecurringSave =
        shift.isRecurring === true &&
        Boolean(shift.recurringEndDate?.trim()) &&
        (shift.frequency === "CUSTOM" ? hasCustomDays : Boolean(shift.frequency));
      if (isRecurringSave) {
        if (isUpdate) {
          if (shift.recurrence_group_id) {
            const delRes = await fetch(`${API_BASE}/scheduling/recurring-shifts/batch-delete/`, {
              method: "POST",
              headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
              body: JSON.stringify({ recurrence_group_id: shift.recurrence_group_id }),
            });
            if (!delRes.ok) {
              const err = await delRes.json().catch(() => ({}));
              throw new Error((err as { detail?: string }).detail || "Failed to update recurring series");
            }
          } else {
            // Converting a single shift into a series: delete the original so batch-create doesn't conflict
            const delRes = await fetch(`${API_BASE}/scheduling/assigned-shifts-v2/${shift.id}/`, {
              method: "DELETE",
              headers: { Authorization: `Bearer ${token}` },
            });
            if (!delRes.ok) {
              const err = await delRes.json().catch(() => ({}));
              throw new Error((err as { detail?: string }).detail || "Failed to remove original shift");
            }
          }
        }
        const createRes = await fetch(`${API_BASE}/scheduling/recurring-shifts/batch-create/`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            start_date: shift.date,
            end_date: shift.recurringEndDate,
            frequency: shift.frequency === 'CUSTOM' ? 'CUSTOM' : shift.frequency,
            ...(hasCustomDays ? { days_of_week: shift.days_of_week } : {}),
            start_time: shift.start.length === 5 ? `${shift.start}:00` : shift.start,
            end_time: shift.end.length === 5 ? `${shift.end}:00` : shift.end,
            staff_members: staffIds,
            title,
            task_templates: (shift as Shift).task_templates || [],
            staff_templates: (shift as Shift).staff_templates || {},
            tasks: tasksPayload,
            color: shift.color || getStaffColor(staffIds[0]),
          }),
        });
        const createJson = await createRes.json().catch(() => ({})) as { detail?: string; staff?: string[] };
        if (!createRes.ok) {
          const msg = createJson.detail
            || (Array.isArray(createJson.staff) ? createJson.staff.join(" ") : null)
            || t("schedule.recurring_failed");
          throw new Error(typeof msg === "string" ? msg : JSON.stringify(msg));
        }
        const created = (createJson as { created?: number }).created ?? 0;
        toast.success(t("schedule.recurring_created", { count: created }));
        refetchShifts();
        setIsShiftModalOpen(false);
        return;
      }

      // -- Single shift: one PUT or one POST --
      const shiftWeekStart = toYMD(getWeekStart(parseISO(shift.date)));
      const shiftWeekEnd = toYMD(addDays(getWeekStart(parseISO(shift.date)), 6));
      const targetedScheduleId = await resolveWeeklyScheduleId(token, shiftWeekStart, shiftWeekEnd);
      if (!targetedScheduleId) {
        toast.error(t("schedule.could_not_resolve_schedule"));
        return;
      }

      const method = isUpdate ? "PUT" : "POST";
      const url = `${API_BASE}/scheduling/weekly-schedules/${targetedScheduleId}/assigned-shifts/${isUpdate ? shift.id + "/" : ""}`;
      const payload: Record<string, unknown> = {
        staff: staffIds[0],
        staff_members: staffIds,
        shift_date: shift.date,
        start_time: makeISO(shift.date, shift.start),
        end_time: makeEndISO(shift.date, shift.start, shift.end),
        title,
        notes: title,
        color: shift.color || getStaffColor(staffIds[0]),
        task_templates: (shift as Shift).task_templates || [],
        staff_templates: (shift as Shift).staff_templates || {},
        tasks: shift.tasks || [],
      };

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        const errBody = await response.json().catch(() => ({}));
        throw new Error((errBody as { detail?: string }).detail || t("schedule.save_failed"));
      }
      toast.success(isUpdate ? t("toasts.shift_updated") : t("toasts.shift_created"));
      const saved = (await response.json().catch(() => null)) as { warning?: string } | null;
      if (saved?.warning) toast.warning(saved.warning);
      refetchShifts();
      setIsShiftModalOpen(false);
    } catch (error) {
      console.error(error);
      toast.error(error instanceof Error ? error.message : t("schedule.save_failed"));
    }
  };

  const handleDeleteShift = async (shiftId: string) => {
    if (String(shiftId).startsWith("process-")) {
      toast.info(t("schedule.process_edit_hint"));
      setIsShiftModalOpen(false);
      return;
    }
    try {
      const token = localStorage.getItem("access_token");
      const url = `${API_BASE}/scheduling/assigned-shifts-v2/${shiftId}/`;
      const response = await fetch(url, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) throw new Error("Failed to delete shift");
      toast.success(t("toasts.shift_deleted"));
      refetchShifts();
    } catch (error) {
      toast.error(t("schedule.failed_delete_shift"));
    } finally {
      setIsShiftModalOpen(false);
    }
  };

  return (
    <div className="space-y-4">
      <PlanningWarningsBanner warnings={scheduleData?.planning_warnings} />
      <Tabs
        value={currentView}
        onValueChange={(v) => setCurrentView(v as "week" | "shifts" | "timesheet" | "list")}
        className="w-full"
      >
        <TabsList className="grid h-auto w-full grid-cols-2 gap-1.5 rounded-xl border border-border/60 bg-muted/40 p-1.5 sm:grid-cols-4 sm:gap-2">
          <TabsTrigger
            value="week"
            className={cn(HUB_TABS_TRIGGER, "w-full justify-center gap-2 py-3 text-sm font-semibold sm:text-[15px]")}
          >
            <CalendarDays className="h-4 w-4 shrink-0" aria-hidden />
            {t("schedule.calendar_view")}
          </TabsTrigger>
          <TabsTrigger value="shifts" className={cn(HUB_TABS_TRIGGER, "w-full justify-center gap-2 py-3 text-sm font-semibold sm:text-[15px]")}>
            {t("nav.employees.shifts")}
          </TabsTrigger>
          <TabsTrigger
            value="timesheet"
            className={cn(HUB_TABS_TRIGGER, "w-full justify-center gap-2 py-3 text-sm font-semibold sm:text-[15px]")}
          >
            <Table2 className="h-4 w-4 shrink-0" aria-hidden />
            {t("schedule.timesheet_view")}
          </TabsTrigger>
          <TabsTrigger
            value="list"
            className={cn(HUB_TABS_TRIGGER, "w-full justify-center gap-2 py-3 text-sm font-semibold sm:text-[15px]")}
          >
            <List className="h-4 w-4 shrink-0" aria-hidden />
            {t("schedule.list_view")}
          </TabsTrigger>
        </TabsList>
      </Tabs>

      <div className={cn(MIZAN_ELEVATED_CARD, "w-full overflow-hidden")}>
        {currentView === "week" && (
          <WeeklyTimeGridView
            shifts={shifts}
            staffMembers={staffMembers}
            currentDate={currentDate}
            setCurrentDate={setCurrentDate}
            onEditShift={openExistingShift}
            onCreateShift={openCreateShift}
            isLoading={isLoading}
          />
        )}
        {currentView === "shifts" && (
          <RotaWeekView shifts={shifts} currentDate={currentDate} onCreateShift={openCreateShift} />
        )}
        {currentView === "timesheet" && (
          <StaffTimesheetView
            shifts={shifts}
            staffMembers={staffMembers}
            currentDate={currentDate}
            setCurrentDate={setCurrentDate}
            onEditShift={openExistingShift}
            onCreateShift={openCreateShift}
            isLoading={isLoading}
          />
        )}
        {currentView === "list" && (
          <StaffScheduleListView
            shifts={shifts}
            staffMembers={staffMembers}
            currentDate={currentDate}
            onEditShift={openExistingShift}
            onCreateShift={openCreateShift}
            isLoading={isLoading}
          />
        )}

        {/* Export actions: only for Timesheet view, at the bottom */}
        {currentView === "timesheet" && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 bg-muted/20 px-4 py-2.5 sm:px-5">
              <div className="flex items-center gap-2">
                <Download className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm font-medium text-muted-foreground">
                  {t("schedule.export_timesheet")}
                </span>
              </div>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 gap-2 rounded-full"
                  onClick={async () => {
                    setIsExporting(true);
                    try {
                      await exportTimesheetToPDF(shifts, staffMembers, currentDate);
                      toast.success(t("schedule.export_pdf_success"));
                    } catch (e) {
                      toast.error(t("schedule.export_failed"));
                    } finally {
                      setIsExporting(false);
                    }
                  }}
                  disabled={isExporting}
                >
                  {isExporting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <FileText className="h-4 w-4" />
                  )}
                  {t("schedule.export_as_pdf")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 gap-2 rounded-full"
                  onClick={async () => {
                    setIsExporting(true);
                    try {
                      await exportTimesheetToExcel(shifts, staffMembers, currentDate);
                      toast.success(t("schedule.export_excel_success"));
                    } catch (e) {
                      toast.error(t("schedule.export_failed"));
                    } finally {
                      setIsExporting(false);
                    }
                  }}
                  disabled={isExporting}
                >
                  {isExporting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <FileSpreadsheet className="h-4 w-4" />
                  )}
                  {t("schedule.export_as_excel")}
                </Button>
              </div>
          </div>
        )}
      </div>

      <ShiftModal
        isOpen={isShiftModalOpen}
        onClose={() => {
          setIsShiftModalOpen(false);
          setShiftModalOpensInView(false);
        }}
        onSave={handleSaveShift}
        onDelete={handleDeleteShift}
        initialShift={currentShift}
        referenceDate={toYMD(currentDate)}
        staffMembers={staffMembers}
        opensInViewMode={shiftModalOpensInView}
        canEdit={canEditShifts}
      />
    </div>
  );
};

export default EnhancedScheduleView;
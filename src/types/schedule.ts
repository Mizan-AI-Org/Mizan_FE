// Unified schedule types for shifts and tasks used across the app

export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

// Superset of all frequency enums appearing in the codebase
export type TaskFrequency =
  | 'ONE_TIME'
  | 'DAILY'
  | 'WEEKLY'
  | 'MONTHLY'
  | 'QUARTERLY'
  | 'ANNUALLY'
  | 'CUSTOM';

export interface Task {
  id?: string;
  title: string;
  priority: TaskPriority;
  frequency?: TaskFrequency;
}

export type ShiftSource = 'shift' | 'process';

export interface Shift {
  id: string;
  title: string;
  /** When set to process, block is derived from Processes & Tasks (not editable as a shift). */
  source?: ShiftSource;
  template_id?: string;
  start: string;
  end: string;
  // ISO date string (YYYY-MM-DD)
  date: string;
  day: number;
  staffId: string;
  /** Optional list of staff IDs (e.g. from ShiftModal when assigning multiple); used alongside staff_members. */
  staffIds?: string[];
  staff_members?: string[];
  staff_members_details?: { id: string; first_name: string; last_name: string; }[];
  isRecurring?: boolean;
  frequency?: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'CUSTOM';
  /** When frequency is CUSTOM, 0=Mon, 1=Tue, ... 6=Sun */
  days_of_week?: number[];
  recurringEndDate?: string; // ISO date string (YYYY-MM-DD) for when recurrence ends
  recurrence_group_id?: string | null;
  color?: string;
  type?: 'confirmed' | 'pending' | 'tentative';
  tasks?: Task[];
  task_templates?: string[];
  task_templates_details?: { id: string; name?: string; title?: string; }[];
  /** Process checklist ids per staff member when a slot has several people. */
  staff_templates?: Record<string, string[]>;
  /** All DB row ids when this card is a merged multi-staff slot (save/delete use primary `id`). */
  group_shift_ids?: string[];
  /** Shift's declared role (e.g. WAITER / CHEF), independent of any member's role. */
  role?: string;
  location?: string;
  location_data?: { id: string; name: string } | null;
}

export interface StaffMember {
  id: string;
  user?: {
    id: string;
    first_name: string;
    last_name: string;
  };
  first_name?: string;
  last_name?: string;
  email?: string;
  role?: string;
  tags?: string[];
}

export interface ProcessOccurrence {
  id: string;
  kind?: 'process';
  template_id: string;
  staff: string;
  staff_members: string[];
  staff_info?: {
    id: string;
    first_name: string;
    last_name: string;
    email?: string;
  };
  shift_date: string;
  start_time: string;
  end_time: string;
  title: string;
  notes?: string;
  frequency?: TaskFrequency;
  schedule_days?: number[];
  priority_level?: TaskPriority;
  status?: string;
  role?: string;
}

export interface BackendShift {
  id: string;
  staff: string;
  staff_members: string[];
  staff_info?: {
    id: string;
    first_name: string;
    last_name: string;
    email?: string;
  };
  staff_members_details?: { id: string; first_name: string; last_name: string; }[];
  shift_date: string;
  start_time: string;
  end_time: string;
  notes: string;
  title?: string; // same as notes, for viewing saved details
  role?: string;
  location?: string;
  location_data?: { id: string; name: string } | null;
  color?: string;
  staff_name?: string;
  staff_email?: string;
  task_templates?: string[];
  task_templates_details?: { id: string; name?: string; title?: string; }[];
  staff_templates?: Record<string, string[]>;
  tasks?: { id?: string; title: string; priority?: TaskPriority; description?: string; }[];
  is_recurring?: boolean;
  recurrence_group_id?: string | null;
  recurrence_end_date?: string | null;
}

export interface WeeklyScheduleData {
  id: string;
  week_start: string;
  week_end: string;
  is_published: boolean;
  assigned_shifts: BackendShift[];
  process_occurrences?: ProcessOccurrence[];
  /** Planning rules this week breaks (rules only warn; saving is never blocked). */
  planning_warnings?: PlanningWarning[];
}

export interface PlanningWarning {
  ruleId: string;
  kind: "min_staff" | "max_days";
  day: string;
  message: string;
}
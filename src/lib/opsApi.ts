/** Data behind the admin's Today, Revenue, Messages, Miya and System pages. Definitions live in the backend's metrics.py. */
import { platformFetch } from "@/lib/platformApi";

export type Stamp = { updated_at: string };
export type Paged<T> = Stamp & { count: number; page: number; page_size: number; results: T[] };

export type OpsAlert = {
  id: string; area: string; severity: "critical" | "warning"; title: string; body: string; link: string;
  restaurant_id: string | null; restaurant_name: string; first_seen: string; last_seen: string;
  resolved_at: string | null; seen_by: string; seen_at: string | null;
  delivered: { whatsapp?: number; email?: boolean | number };
};

export type Used = { people: number; miya: number; clock: number; web: number };
export type MessageCounts = {
  total: number; delivered: number; read: number; failed: number; unconfirmed: number; queued: number;
  delivered_pct: number | null; read_pct: number | null; failed_pct: number | null;
  reasons: { label: string; count: number }[];
};
export type MessageDay = { day: string; total: number; delivered: number; failed: number };
export type MiyaSummary = {
  turns: number; failed: number; worked: number; failed_pct: number | null; worked_pct: number | null; timed: number;
  p50_ms: number | null; p95_ms: number | null; people: number; conversations: number;
};

export type TenantMoney = {
  restaurant_id: string; name: string; state: string; state_label: string; monthly_ht: number;
  counts_as_revenue: boolean; interval: "month" | "year"; modules: number; lines: { label: string; monthly: number }[];
  locations: number; balance_ttc: number; overdue_ttc: number; trial_ends_at: string | null; next_invoice_at: string | null;
};
export type Revenue = {
  /** False while nobody is billed. */
  charging_on: boolean;
  currency: string; expected_monthly_ht: number; billed_tenants: number; possible_monthly_ht: number;
  waiting_tenants: number; invoiced_month_ttc: number; collected_month_ttc: number; collected_all_ttc: number;
  unpaid_ttc: number; unpaid_count: number; overdue_ttc: number; overdue_count: number; reported_count: number;
  by_state: { state: string; label: string; count: number; monthly_ht: number }[];
};

/** How much a business uses Mizan, apart from any problem it has. */
export type Use = "using" | "stopped" | "never" | "new" | "closed";
export type Charging = {
  on: boolean; changed_at: string | null; changed_by: string; businesses: number; trial_days: number;
  first_invoice_on: string; provider: string;
};
export type FoundInAdmin = {
  businesses: { id: string; name: string }[]; people: { id: string; name: string; is_active: boolean; business: string }[];
};

export type Health = "good" | "watch" | "risk" | "off";
export type ServiceStatus = "ok" | "warn" | "down" | "off" | "unknown";
export type Service = {
  id: string; name: string; matters: string; status: ServiceStatus; message: string; ms: number | null;
  detail: Record<string, unknown>; since: string | null; checked_at: string | null; uptime_pct: number | null;
  checks: number; avg_ms: number | null; history?: { at: string; ok: number; bad: number; ms: number | null }[];
};

export type OpsSignup = {
  id: string;
  name: string;
  email: string;
  phone: string;
  country: string;
  language: string;
  approval_status: string;
  approval_note: string;
  approval_decided_at: string | null;
  created_at: string | null;
  signup_alert_delivery: Record<string, unknown>;
  owner: { id: string; name: string; email: string; phone: string } | null;
  vertical: string;
  modules: string[];
  duplicate_hints: string[];
};

export type Today = Stamp & {
  pending_signups?: OpsSignup[];
  pending_signup_count?: number;
  alerts: OpsAlert[];
  billing_todo: { id: string; title: string; created_at: string; restaurant_id: string | null; restaurant_name?: string }[];
  billing_todo_count: number;
  money: Revenue;
  customers: {
    tenants: number; switched_off: number; used_7d: number;
    attention: { id: string; name: string; health: Health; use?: Use; reasons: string[]; last_used_at: string | null }[];
    people: {
      total: number; owners: number; managers: number; staff: number; disabled: number; without_business: number;
      operators: number;
    };
    used: Record<"1" | "7" | "30", Used>;
  };
  growth: { month: string; people: number; people_new: number; tenants: number; tenants_new: number }[];
  messages: { "24h": MessageCounts; "7d": MessageCounts; by_day: MessageDay[] };
  miya: { "24h": MiyaSummary; "7d": MiyaSummary; usd_today: number; usd_30d: number };
  system: {
    services: Service[]; jobs: { total: number; failed: number; late: number }; errors_open: number;
    requests_24h: number; failed_24h: number; avg_ms_24h: number | null; recording_since: string | null;
  };
};

export type OpsTenant = {
  id: string; name: string; email: string; phone: string; country: string; created_at: string; is_active: boolean;
  onboarding_done: boolean; owner: { id: string; name: string; email: string; phone: string } | null; people: number;
  people_used_7d: number; last_used_at: string | null;
  locations: { id: string; name: string; is_primary: boolean; is_active: boolean }[];
  miya_turns_7d: number; miya_failed_7d: number; messages_7d: number; messages_failed_7d: number; ai_usd_30d: number;
  money: TenantMoney; health: Health; use: Use; reasons: string[];
};
export type OpsTenantDetail = OpsTenant & Stamp & {
  used: Record<"1" | "7" | "30", Used>; messages_30d: MessageCounts; miya_30d: MiyaSummary; alerts: OpsAlert[];
  actions: AdminAction[];
};

export type OpsMessage = {
  id: string; created_at: string; restaurant_id: string; restaurant_name: string;
  recipient: { id: string; name: string; role: string }; sender: { id: string; name: string; role: string } | null;
  subject: string; status: "queued" | "sent" | "delivered" | "read" | "failed"; will_retry: boolean; reason: string;
  delivered_at: string | null; read_at: string | null; body?: string;
};

type Split = { name: string; turns: number; failed: number; worked_pct: number | null; last_at: string };
export type MiyaPerformance = Stamp & MiyaSummary & {
  since: string; days: number;
  by_day: { day: string; turns: number; failed: number; p50_ms: number | null; p95_ms: number | null }[];
  by_channel: Split[]; by_language: Split[]; by_version: Split[];
  actions: { proposed: number; done: number; failed: number; refused: number; waiting: number; replaced: number };
};
export type MiyaErrorRow = {
  id: string; created_at: string; code: string; label: string; restaurant_id: string; restaurant_name: string;
  channel: string; user_name: string; input_text: string; response_text: string; conversation_id: string; total_ms: number;
};
export type MiyaErrors = Paged<MiyaErrorRow> & {
  since: string; days: number; failed: number; corrected: number; turns: number;
  groups: {
    code: string; label: string; meaning: string; count: number; last_at: string;
    tenants: { id: string; name: string; count: number; people: number }[];
  }[];
};
export type AiCost = Stamp & {
  since: string; days: number; usd: number; chat_usd: number; other_usd: number; turns: number; paid_turns: number;
  tokens_in: number; tokens_out: number; usd_per_paid_turn: number | null; other_recorded_since: string | null;
  by_day: { day: string; usd: number }[]; by_tenant: { id: string; name: string; turns: number; usd: number }[];
  by_model: { name: string; turns: number; usd: number }[];
  by_feature: { name: string; calls: number; failed: number; usd: number }[];
};

export type OpsHealth = Stamp & {
  services: Service[]; counts: Record<ServiceStatus, number>; days: number; version: string;
  traffic: { at: string; requests: number; errors: number; slow: number; avg_ms: number | null }[];
};
export type Job = {
  name: string; label: string; purpose: string; every_seconds: number | null;
  status: "ok" | "failed" | "late" | "waiting"; runs: number; failures: number; skipped: number; avg_ms: number | null;
  max_ms: number | null; last_finished_at: string | null; last_failed_at: string | null; last_error: string;
};
export type Jobs = Stamp & { days: number; results: Job[]; counts: Record<Job["status"], number> };
export type ServerError = {
  id: string; title: string; exception: string; location: string; trace: string; source: string; logger: string;
  count: number; days: Record<string, number>; first_seen: string; last_seen: string; resolved_at: string | null;
  resolved_by: string;
};
export type AlertList = Paged<OpsAlert> & {
  sent_to: { whatsapp_numbers: string[]; emails: string[]; email_ready: boolean };
};
export type AdminAction = {
  id: string; created_at: string; actor_email: string; label: string; target: string; target_id: string;
  restaurant_id: string | null; restaurant_name: string; detail: Record<string, unknown>; ok: boolean;
  status_code: number; ip: string;
};
export type Activity = Paged<AdminAction> & { actors: string[]; recording_since: string | null };

export function opsGet<T>(path: string, params: Record<string, string | number | undefined> = {}): Promise<T> {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") query.set(key, String(value));
  }
  const text = query.toString();
  return platformFetch<T>(`/ops/${path}/${text ? `?${text}` : ""}`);
}

export function opsPost<T>(path: string): Promise<T> {
  return platformFetch<T>(`/ops/${path}/`, { method: "POST", body: "{}" });
}

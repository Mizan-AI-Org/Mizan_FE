/* eslint-disable @typescript-eslint/no-explicit-any */
import { shrinkPhoto } from "@/lib/image";
import type { User as AuthUser } from "@/contexts/AuthContext.types";
import {
  User,
  AccountabilityScorecard,
  NeedsAttentionItem,
  InventorySummary,
  StockCountReport,
  ReorderSuggestions,
  FinancePeriod,
  FinancePnL,
  FinancePayables,
  StaffHRFile,
  StaffHRDocument,
  StaffDocumentCategory,
  StaffNoteKind,
  StaffAbsence,
  StaffAbsenceStatus,
  DayPresence,
  MonthlyAttendance,
  Restaurant,
  LoginResponse,
  SignupData,
  InviteStaffData,
  StaffListItem,
  StaffDashboardSummary,
  StaffOperationResponse,
  StaffInvitation,
  DailyKPI,
  StaffCapturedOrderRow,
  StaffCapturedOrderFulfillmentStatus,
  StaffCapturedOrderPatchBody,
  Alert,
  Task,
  InventoryItem,
  Supplier,
  SupplierPriceQuote,
  PurchaseOrder,
  PurchaseOrderItem,
  StockAdjustment,
  Table,
  Order,
  OrderItem,
  DailySalesReport,
  AttendanceReport,
  InventoryReport,
  ClockEvent,
  StaffProfileItem,
  CreateAnnouncementResponse,
  DashboardTaskDemandItem,
  DashboardTasksDemandsResponse,
  CustomWidgetTasksResponse,
  DashboardMeetingsRemindersResponse,
  DashboardClockInsResponse,
  SubscriptionPlan,
  CurrentSubscription,
  BillingEntitlements,
  ModuleCatalogResponse,
  ModuleKey,
  TenantModulesResponse,
  UpdateModulesResponse,
  BillingQuote,
  BillingDetails,
  BillingInvoiceDocument,
  BillingInvoiceRow,
  BillingOverview,
  ApprovalKind,
  ApprovalRow,
  ApprovalsListResponse,
  ApprovalRule,
  ApprovalRulesResponse,
} from "./types"; // Updated import path
import { unwrapEnvelope } from "./envelope";

export type ProcessRunPayload = {
  id: string;
  runId?: string;
  templateName?: string;
  status?: string;
  completed?: boolean;
  awaitingPhoto?: boolean;
  prompt?: string;
  step?: {
    id: string;
    title: string;
    description?: string;
    index?: number;
    total?: number;
    requiresPhotoAfterYes?: boolean;
  } | null;
};

/** Checklist endpoints return api_envelope; also accept legacy raw arrays/objects. */
function unwrapChecklistPayload<T = unknown>(payload: unknown): T {
  try {
    return unwrapEnvelope<T>(payload);
  } catch {
    return payload as T;
  }
}

/** POS/menu list+detail endpoints return api_envelope; accept legacy raw payloads. */
function unwrapPosPayload<T = unknown>(payload: unknown): T {
  try {
    return unwrapEnvelope<T>(payload);
  } catch {
    return payload as T;
  }
}

function asPosList<T>(payload: unknown): T[] {
  const data = unwrapPosPayload<unknown>(payload);
  return Array.isArray(data) ? (data as T[]) : [];
}


// In dev, use relative /api so Vite proxy (vite.config proxy /api -> localhost:8000) is used.
// In production, also use relative /api to leverage Netlify/Vercel rewrites to api.heymizan.ai.
// Only use explicit URL if VITE_BACKEND_URL is set (e.g., for local testing against production).
const explicitBackend = import.meta.env.VITE_BACKEND_URL;
/** In production, call api.heymizan.ai directly - host /api rewrites are not always applied. */
export const BACKEND_URL =
  explicitBackend ?? (import.meta.env.PROD ? "https://api.heymizan.ai" : "");

/** Resolve a stored media path or presigned URL for display/download. */
export function resolveMediaUrl(path: string | null | undefined): string {
  const raw = (path || "").trim();
  if (!raw) return "";
  const base = BACKEND_URL || "";
  // Short-lived S3 presigns expire; rewrite to durable /media/{key} on the API host.
  if (/^https?:\/\//i.test(raw) && (/\.s3[.-]/i.test(raw) || /s3\.amazonaws\.com/i.test(raw))) {
    try {
      const u = new URL(raw);
      const key = decodeURIComponent(u.pathname.replace(/^\/+/, ""));
      // Path-style: /bucket/key → drop bucket segment when host is s3.amazonaws.com
      let objectKey = key;
      if (/^s3[.-]|s3\.amazonaws\.com$/i.test(u.hostname) && !/\.s3[.-]/i.test(u.hostname)) {
        const parts = key.split("/");
        if (parts.length >= 2) objectKey = parts.slice(1).join("/");
      }
      if (objectKey) {
        const mediaPath = `/media/${objectKey}`;
        return base ? `${base}${mediaPath}` : mediaPath;
      }
    } catch {
      /* fall through */
    }
  }
  if (/^https?:\/\//i.test(raw)) return raw;
  if (!base) {
    return raw.startsWith("/") ? raw : `/${raw}`;
  }
  return `${base}${raw.startsWith("/") ? raw : `/${raw}`}`;
}

// If BACKEND_URL is empty, API_BASE becomes "/api" which works with proxy/rewrites
/** Inventory item form -> backend fields (cost, category, par level and default supplier are stored). */
function inventoryItemBody(item: Partial<InventoryItem>): Record<string, unknown> {
  return {
    name: item.name,
    unit: item.unit,
    quantity: item.current_stock,
    reorderPoint: item.min_stock_level,
    sku: (item as { sku?: string }).sku || "",
    category: item.category || undefined,
    unitCost: item.cost_per_unit,
    parLevel: item.par_level,
    defaultSupplierId: item.supplier || undefined,
  };
}

export const API_BASE = BACKEND_URL ? `${BACKEND_URL}/api` : "/api";

const getWsBase = () => {
  if (import.meta.env.VITE_BACKEND_URL) {
    return import.meta.env.VITE_BACKEND_URL.replace(/^http/, 'ws');
  }
  if (typeof window !== "undefined" && window.location) {
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    return `${proto}//${window.location.host}`;
  }
  return "ws://localhost:8000";
};

export const WS_BASE = import.meta.env.VITE_REACT_APP_WS_URL || getWsBase();

export const TELEMETRY_ENABLED = String(import.meta.env.VITE_ENABLE_CHECKLIST_TELEMETRY || "false").toLowerCase() === "true";

// Safe URL builder:
// - In dev, API_BASE is usually "/api" (relative), so `new URL("/api/...")` throws.
// - Always provide an origin base; absolute URLs still work fine with a base.
export const toAbsoluteUrl = (pathOrUrl: string): URL => {
  const base =
    (typeof window !== "undefined" && window.location && window.location.origin)
      ? window.location.origin
      : "http://localhost";
  return new URL(pathOrUrl, base);
};

/** HTML 404/500 pages start with `<` and crash `response.json()`. */
export function parseJsonSafe(text: string): unknown | null {
  const trimmed = (text || "").trim();
  if (!trimmed || trimmed.startsWith("<")) return null;
  try {
    return JSON.parse(trimmed);
  } catch {
    return null;
  }
}

/** Mizan `{ success, data, error }` envelope — returns inner `data` when present. */
export function unwrapApiPayload<T>(data: unknown): T {
  if (
    data &&
    typeof data === "object" &&
    !Array.isArray(data) &&
    "success" in data &&
    "data" in data
  ) {
    return (data as { data: T }).data;
  }
  return data as T;
}

/** Bare array, Mizan envelope list, or DRF `{ count, results }`. */
export function unwrapDrfListResponse<T>(data: unknown): T[] {
  const payload = unwrapApiPayload<unknown>(data);
  if (Array.isArray(payload)) return payload;
  if (
    payload &&
    typeof payload === "object" &&
    "results" in payload &&
    Array.isArray((payload as { results: unknown }).results)
  ) {
    return (payload as { results: T[] }).results;
  }
  if (Array.isArray(data)) return data;
  if (
    data &&
    typeof data === "object" &&
    "results" in data &&
    Array.isArray((data as { results: unknown }).results)
  ) {
    return (data as { results: T[] }).results;
  }
  return [];
}

/** Staff inbox list: array, `{ results }`, `{ requests }`, or Mizan envelope. */
export function parseStaffRequestListResponse<T>(data: unknown): T[] {
  const rows = unwrapDrfListResponse<T>(data);
  if (rows.length > 0) return rows;
  if (data && typeof data === "object" && Array.isArray((data as { requests?: unknown }).requests)) {
    return (data as { requests: T[] }).requests;
  }
  return [];
}

/** Walk every page of a DRF paginated list endpoint. */
export async function fetchAllDrfPages<T>(
  buildUrl: (page: number) => string,
  headers: HeadersInit,
): Promise<T[]> {
  const rows: T[] = [];
  let page = 1;

  for (; ;) {
    const response = await fetch(buildUrl(page), {
      headers,
      credentials: "include",
    });
    if (!response.ok) {
      throw new Error(`Failed to fetch page ${page}`);
    }

    const data: unknown = await response.json();
    if (Array.isArray(data)) {
      return data as T[];
    }

    rows.push(...unwrapDrfListResponse<T>(data));
    const next =
      data && typeof data === "object" && "next" in data
        ? (data as { next?: string | null }).next
        : null;
    if (!next) break;
    page += 1;
    if (page > 50) break;
  }

  return rows;
}

/** Active staff directory for pickers (Staff Messages, escalate modal, …). */
export async function fetchStaffDirectoryForPicker(
  accessToken: string,
  opts?: { forMessaging?: boolean },
): Promise<StaffListItem[]> {
  const params = new URLSearchParams({
    page_size: "500",
    all_branches: "1",
  });
  if (opts?.forMessaging) {
    params.set("for_messaging", "1");
  }

  return fetchAllDrfPages<StaffListItem>(
    (page) => {
      const qs = new URLSearchParams(params);
      qs.set("page", String(page));
      return `${API_BASE}/staff/?${qs.toString()}`;
    },
    {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/json",
    },
  );
}

let refreshInFlight: Promise<string | null> | null = null;

/**
 * Persist rotated tokens. Backend has ROTATE_REFRESH_TOKENS + BLACKLIST_AFTER_ROTATION
 * enabled, so the old refresh token stops working the instant a new one is issued  - 
 * both values from a refresh response must be stored, not just the access token.
 */
function persistTokens(access: string, refresh?: string) {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.setItem("access_token", access);
    if (refresh) window.localStorage.setItem("refresh_token", refresh);
  } catch {
    // ignore storage failures
  }
}

/** Let AuthContext react (clear state, redirect to login) without api.ts depending on React. */
function broadcastAuthExpired() {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.removeItem("access_token");
    window.localStorage.removeItem("refresh_token");
    window.dispatchEvent(new Event("mizan:auth-expired"));
  } catch {
    // ignore
  }
}

/** Refresh the access token once, sharing a single in-flight call across concurrent 401s. */
export function refreshAccessToken(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    try {
      if (typeof window === "undefined") return null;
      const refresh = window.localStorage.getItem("refresh_token");
      if (!refresh) return null;
      const response = await fetch(`${API_BASE}/token/refresh/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh }),
      });
      if (!response.ok) {
        broadcastAuthExpired();
        return null;
      }
      const data = await response.json();
      if (!data?.access) {
        broadcastAuthExpired();
        return null;
      }
      persistTokens(data.access, data.refresh);
      return data.access as string;
    } catch {
      broadcastAuthExpired();
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

/**
 * Drop-in `fetch` for pages that read raw `Response`s: attaches the stored
 * bearer token and, like `fetchWithError`, retries once after a silent token
 * refresh on 401 (broadcasting auth-expired when no refresh is possible).
 * Callers keep their own response parsing, so payload shapes are unchanged.
 */
export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const withToken = (token: string | null): RequestInit => {
    const headers = new Headers(init.headers);
    if (token) headers.set("Authorization", `Bearer ${token}`);
    return { ...init, headers };
  };
  let stored: string | null = null;
  try {
    stored = typeof window !== "undefined" ? window.localStorage.getItem("access_token") : null;
  } catch {
    stored = null;
  }
  let response = await fetch(input, withToken(stored));
  if (response.status === 401) {
    const refreshedToken = await refreshAccessToken();
    if (refreshedToken) {
      response = await fetch(input, withToken(refreshedToken));
    } else {
      broadcastAuthExpired();
    }
  }
  if (response.status === 403 && typeof window !== "undefined") {
    const path = window.location.pathname;
    if (!path.startsWith("/account-status") && !path.startsWith("/admin")) {
      try {
        const peek = (await response.clone().json()) as { code?: string; data?: { code?: string } };
        const code = peek.code || peek.data?.code;
        if (code === "approval_pending" || code === "approval_declined" || code === "account_suspended") {
          window.location.assign("/account-status");
        }
      } catch {
        /* caller handles body */
      }
    }
  }
  return response;
}

export type ReservationInput = {
  name: string;
  phone?: string;
  party_size: number;
  starts_at: string;
  table?: string;
  notes?: string;
};

async function assertReservationOk(response: Response, fallback: string): Promise<void> {
  if (response.ok) return;
  const data = parseJsonSafe(await response.text()) as { error?: string; detail?: string } | null;
  throw new Error(data?.error || data?.detail || fallback);
}

/**
 * PATCH /auth/me/language/ body. business=true also makes it the business default (owners / settings managers);
 * businessOnly=true changes only the business default (the person's own language stays; 403 without settings rights).
 */
export type UpdateMyLanguageInput = { language: "en" | "fr" | "ar"; business?: boolean; businessOnly?: boolean };

// ── Audience (who a task / process reaches) ──────────────────────────────────
export type AudienceMode = "first" | "all" | "each";
export interface AudienceSpec {
  people: string[];
  roles: string[];
  titles: string[];
  departments: string[];
  everyone: boolean;
  on_shift: boolean;
  branch_id?: string | null;
  mode: AudienceMode;
}
export interface AudiencePerson {
  id: string;
  name: string;
  role?: string;
  title?: string;
  department?: string;
}
export interface AudienceOptions {
  people: AudiencePerson[];
  roles: { value: string; label: string; count: number }[];
  titles: { value: string; count: number }[];
  departments: { value: string; count: number }[];
  branches: { id: string; name: string }[];
  modes: AudienceMode[];
}
export interface AudiencePreview {
  audience: AudienceSpec;
  label: string;
  count: number;
  people: AudiencePerson[];
}
export type ResponsibilityPerson = {
  id: string;
  name: string;
  active?: boolean;
};

export type OverdueStaffAnswer = "no" | "no_reply" | "";
export type OverdueTask = {
  id: string;
  title: string;
  assignee: { id: string; name: string } | null;
  deadline: string;
  lateMinutes: number;
  staffAnswer: OverdueStaffAnswer;
  priority: "NORMAL" | "MEDIUM" | "URGENT";
  category: string;
  branchId: string | null;
};
export type OverdueTasksResponse = { count: number; results: OverdueTask[] };
export type OverdueScope = "mine" | "all";
export type DailyAnnouncement = { text: string; date: string | null };
export type PlanningRule = {
  id: string;
  kind: "min_staff" | "max_days";
  scope: "role" | "all" | "person";
  role: string;
  staffId: string | null;
  count: number;
  text: string;
  active: boolean;
  summary: string;
};

export type PlanningRuleInput = {
  text?: string;
  kind?: "min_staff" | "max_days";
  count?: number;
  role?: string;
  scope?: "role" | "all" | "person";
  active?: boolean;
};

export type EscalationFilter = {
  minUnresolvedHours: number;
  urgentOnly: boolean;
  categories: string[];
  branchIds: string[];
  active: boolean;
};

export type ResponsibilityAreaNode = {
  id: string;
  slug: string;
  title: string;
  description?: string;
  routing_hints?: string;
  kind: "system" | "custom";
  group?: string;
  parent_id?: string | null;
  primary: ResponsibilityPerson | null;
  informed: ResponsibilityPerson[];
  children: ResponsibilityAreaNode[];
};

export type ResponsibilityTreeResponse = {
  success?: boolean;
  areas: ResponsibilityAreaNode[];
  staff_directory?: Record<
    string,
    { id: string; first_name: string; last_name: string; email: string; role?: string }
  >;
  gaps?: Array<{ id: string; slug: string; title: string }>;
};

export type StaffWorkTask = {
  id: string;
  title: string;
  status: string;
  due_at: string | null;
  overdue: boolean;
  priority?: string;
};

export type StaffWorkPayload = {
  success?: boolean;
  staff_id: string;
  pending: StaffWorkTask[];
  active: StaffWorkTask[];
  completed: StaffWorkTask[];
  overdue: StaffWorkTask[];
  processes: Array<{ id: string; name: string; frequency?: string }>;
  schedules: Array<{ id: string; title: string; frequency?: string }>;
  history: Array<{ id: string; kind: string; entity_id: string; reason: string; created_at: string }>;
  areas: Array<{ slug: string; title: string; role: string }>;
};

export type ProcessTemplateRow = {
  id: string;
  name: string;
  frequency?: string | null;
  standing_assignees?: string[];
};

export interface CreateTaskPayload {
  title: string;
  description?: string;
  priority?: string;
  due_date?: string | null;
  due_time?: string | null;
  assigned_to?: string | null;
  audience?: AudienceSpec;
  require_photo_proof?: boolean;
  requires_validation?: boolean;
}

export class BackendService {
  [x: string]: any;
  // In a real frontend application, HttpService and ConfigService would not be used directly
  // Instead, you would use fetch or a library like Axios directly.
  // These are kept for now to avoid breaking existing structure but should be refactored for a pure frontend.
  constructor(
    private readonly httpService: any | null = null,
    private readonly configService: any | null = null
  ) {
    // For frontend, we will directly use the API_BASE constant
  }

  // `headers` is accepted for caller compatibility but not used: getHeaders() always supplies them.
  private async fetchWithError(path: string, options?: { method?: string; body?: string; headers?: Record<string, string> }): Promise<any> {
    const method = options?.method || "GET";
    const buildInit = (): RequestInit => {
      const init: RequestInit = { method, headers: this.getHeaders() };
      if (method !== "GET" && method !== "HEAD") init.body = options?.body ?? "{}";
      return init;
    };

    let response = await fetch(`${API_BASE}${path}`, buildInit());

    // Transparent silent refresh: retry once with a fresh access token before
    // surfacing the 401 to callers. Falls through to normal error handling
    // (and a logout broadcast) if there's no refresh token or it's expired.
    if (response.status === 401) {
      const refreshedToken = await refreshAccessToken();
      if (refreshedToken) {
        response = await fetch(`${API_BASE}${path}`, buildInit());
      } else {
        broadcastAuthExpired();
      }
    }

    if (!response.ok) {
      let message = "Request failed";
      try {
        const err = await response.json();
        message = err.message_for_user || err.detail || err.error || err.message || message;
      } catch {
        message = `Request failed (${response.status})`;
      }
      const error = new Error(message) as Error & {
        response?: { status: number; data?: unknown };
        status?: number;
      };
      error.status = response.status;
      error.response = { status: response.status, data: { detail: message } };
      throw error;
    }
    if (response.status === 204) return null;
    const text = await response.text();
    if (!text) return null;
    try {
      const parsed = JSON.parse(text);
      if (
        parsed &&
        typeof parsed === "object" &&
        "success" in parsed &&
        "data" in parsed &&
        !("lanes" in parsed) &&
        !("tokens" in parsed) &&
        !("greeting" in parsed)
      ) {
        if (parsed.success === false) {
          throw new Error(parsed.error || "Request failed");
        }
        return parsed.data;
      }
      return parsed;
    } catch (error) {
      if (error instanceof SyntaxError) return text;
      throw error;
    }
  }

  /** Axios-like helpers used by Settings panels (PayGuard, compliance, …). */
  async get(path: string): Promise<{ data: any }> {
    return { data: await this.fetchWithError(path) };
  }

  async post(path: string, body?: unknown): Promise<{ data: any }> {
    return {
      data: await this.fetchWithError(path, {
        method: "POST",
        body: JSON.stringify(body ?? {}),
      }),
    };
  }

  async put(path: string, body?: unknown): Promise<{ data: any }> {
    return {
      data: await this.fetchWithError(path, {
        method: "PUT",
        body: JSON.stringify(body ?? {}),
      }),
    };
  }

  async patch(path: string, body?: unknown): Promise<{ data: any }> {
    return {
      data: await this.fetchWithError(path, {
        method: "PATCH",
        body: JSON.stringify(body ?? {}),
      }),
    };
  }

  async delete(path: string): Promise<{ data: any }> {
    return {
      data: await this.fetchWithError(path, {
        method: "DELETE",
        body: "{}",
      }),
    };
  }

  private getHeaders(token?: string): Record<string, string> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json",
    };
    // Resolve token from param or localStorage fallback
    let resolvedToken = token;
    if (!resolvedToken) {
      try {
        if (typeof window !== "undefined") {
          const lsToken = window.localStorage.getItem("access_token");
          if (lsToken) resolvedToken = lsToken;
        }
      } catch {
        // ignore localStorage access errors
      }
    }
    if (resolvedToken) {
      headers["Authorization"] = `Bearer ${resolvedToken}`;
    }

    // Propagate current UI language to backend for localized responses
    try {
      const lang =
        (typeof window !== "undefined" && window.localStorage.getItem("language")) ||
        (typeof document !== "undefined" && document.documentElement.lang) ||
        "en";
      headers["Accept-Language"] = lang as string;
    } catch {
      headers["Accept-Language"] = "en";
    }

    return headers;
  }

  async login(email: string, password: string): Promise<LoginResponse> {
    try {
      const response = await fetch(`${API_BASE}/auth/login/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const errorData = response.ok ? null : await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          errorData?.error || errorData?.message || "Login failed",
        );
      }
      const data = await response.json();
      if (data?.user?.is_platform_operator) {
        throw new Error(
          "Platform operator accounts sign in at /admin only. This page is for restaurant staff and managers.",
        );
      }
      return data;
    } catch (error: any) {
      throw new Error(error.message || "Login failed");
    }
  }

  async ownerSignup(signupData: SignupData): Promise<LoginResponse> {

    try {
      const response = await fetch(`${API_BASE}/register/`, {
        method: "POST",
        headers: this.getHeaders(),
        body: JSON.stringify(signupData),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(
          errorData.error || errorData.message || errorData.detail || "Signup failed",
        );
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Signup failed");
    }
  }

  /** `identifier`: the account's email or WhatsApp number; the answer never says whether an account matched. */
  async requestPasswordReset(identifier: string): Promise<{ message: string }> {
    try {
      const response = await fetch(`${API_BASE}/password-reset-request/`, {
        method: "POST",
        headers: this.getHeaders(),
        body: JSON.stringify(identifier.includes("@") ? { email: identifier } : { identifier }),
      });

      // Read raw text first to handle non-JSON responses gracefully
      const raw = await response.text();
      let parsed: any;
      try {
        parsed = raw ? JSON.parse(raw) : null;
      } catch {
        parsed = null;
      }

      if (!response.ok) {
        const message = (parsed && (parsed.error || parsed.message || parsed.detail))
          || `Password reset request failed (${response.status})`;
        throw new Error(message);
      }

      if (parsed) {
        return parsed;
      }

      // Non-JSON success response; return generic success
      return { message: "Password reset link sent" };
    } catch (error: any) {
      throw new Error(error.message || "Password reset request failed");
    }
  }

  async confirmPasswordReset(token: string, newPassword: string): Promise<{ message: string }> {
    try {
      const response = await fetch(`${API_BASE}/password-reset/`, {
        method: "POST",
        headers: this.getHeaders(),
        body: JSON.stringify({ token, password: newPassword }),
      });

      // Read raw text first to handle non-JSON responses gracefully
      const raw = await response.text();
      let parsed: any;
      try {
        parsed = raw ? JSON.parse(raw) : null;
      } catch {
        parsed = null;
      }

      if (!response.ok) {
        const message = (parsed && (parsed.error || parsed.message || parsed.detail))
          || `Password reset failed (${response.status})`;
        const { accountErrorText } = await import("@/lib/accountErrors");
        throw new Error(accountErrorText(parsed?.code, message));
      }

      if (parsed) {
        return parsed;
      }

      // Non-JSON success response; return generic success
      return { message: "Password has been reset" };
    } catch (error: any) {
      throw new Error(error.message || "Password reset failed");
    }
  }

  async refreshToken(refreshToken: string): Promise<{ access: string; refresh?: string }> {
    try {
      const response = await fetch(`${API_BASE}/token/refresh/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh: refreshToken }),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || errorData.detail || "Token refresh failed");
      }
      const data = await response.json();
      persistTokens(data.access, data.refresh);
      return data;
    } catch (error: any) {
      throw new Error(error.message || "Token refresh failed");
    }
  }

  async getUserProfile(accessToken: string): Promise<User> {
    try {
      const response = await fetch(`${API_BASE}/auth/me/`, {
        method: "GET",
        headers: this.getHeaders(accessToken),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to fetch user profile");
      }
      const body = await response.json();
      const { unwrapUser } = await import("@/lib/envelope");
      return unwrapUser(body) as unknown as User;
    } catch (error: any) {
      throw new Error(error.message || "Failed to fetch user profile");
    }
  }

  async getDailyKpis(accessToken: string): Promise<DailyKPI[]> {
    try {
      // DRF default pagination returns { count, results } - not a bare array. Request a large page for aggregates.
      const response = await fetch(`${API_BASE}/dashboard/kpis/?page_size=500`, {
        method: "GET",
        headers: this.getHeaders(accessToken),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to fetch daily KPIs");
      }
      const json = await response.json();
      if (Array.isArray(json)) return json as DailyKPI[];
      if (json && typeof json === "object" && Array.isArray((json as { results?: unknown }).results)) {
        return (json as { results: DailyKPI[] }).results;
      }
      return [];
    } catch (error: any) {
      throw new Error(error.message || "Failed to fetch daily KPIs");
    }
  }

  async getAlerts(accessToken: string): Promise<Alert[]> {
    try {
      const response = await fetch(`${API_BASE}/dashboard/alerts/`, {
        method: "GET",
        headers: this.getHeaders(accessToken),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to fetch alerts");
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to fetch alerts");
    }
  }

  async getDashboardSummary() {
    return this.fetchWithError("/dashboard/summary/");
  }

  /** Persisted widget layout (null order = use client default until user saves). */
  async getDashboardWidgetOrder(): Promise<{ order: string[] | null }> {
    return this.fetchWithError("/dashboard/widget-order/");
  }

  async patchDashboardWidgetOrder(body: { order?: string[]; add?: string[] }): Promise<{ order: string[] }> {
    return this.fetchWithError("/dashboard/widget-order/", {
      method: "PATCH",
      body: JSON.stringify(body ?? {}),
    });
  }

  /** Live team attendance for a calendar day (shifts + clock events). Optional date=YYYY-MM-DD (default: today). */
  async getAttendanceDashboard(date?: string): Promise<{
    report_date: string;
    is_today: boolean;
    summary: {
      present: { count: number; total: number; percentage: number };
      late: { count: number; avg_minutes: number };
      absent: { count: number; reason?: string };
      on_leave: { count: number; subtitle?: string };
    };
    attendance_list: Array<{
      staff: { id: string; name: string; role: string; avatar: string | null };
      shift: { start: string | null; end: string | null; status: string };
      shift_id: string | null;
      clock_in: string | null;
      clock_out: string | null;
      clock_in_method?: string | null;
      is_manager_override?: boolean;
      override_reason?: string | null;
      status: string;
      late_minutes: number;
      location: string;
      timeline: Array<{ time: string; type: string }>;
      signals: string[];
    }>;
    recent_activity: Array<{
      id: string;
      staff_name: string;
      event: string;
      time: string;
      location: string;
    }>;
  }> {
    const qs = date ? `?date=${encodeURIComponent(date)}` : "";
    return this.fetchWithError(`/dashboard/analytics/attendance_dashboard/${qs}`);
  }

  async getDashboardCustomWidgets(): Promise<{
    widgets: Array<{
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
    }>;
  }> {
    return this.fetchWithError("/dashboard/custom-widgets/");
  }

  async closeDashboardCustomWidget(id: string): Promise<{ widget: { id: string; closed_at?: string | null } }> {
    return this.fetchWithError(`/dashboard/custom-widgets/${id}/close/`, { method: "POST" });
  }

  async updateDashboardTaskDetails(
    taskId: string,
    body: { dueAt?: string | null; title?: string; notes?: string },
  ): Promise<DashboardTaskDemandItem> {
    return this.fetchWithError(`/dashboard/tasks-demands/${taskId}/`, {
      method: "PATCH",
      body: JSON.stringify(body),
    });
  }

  /**
   * Tasks & Demands widget data (top N rows bucketed by status). Backs
   * the dashboard card that gives managers an inbox-style view of AI /
   * WhatsApp / email / manually-created tasks.
   */
  async getDashboardTasksDemands(limit = 5): Promise<DashboardTasksDemandsResponse> {
    const qs = `?limit=${encodeURIComponent(String(limit))}`;
    return unwrapApiPayload(await this.fetchWithError(`/dashboard/tasks-demands/${qs}`));
  }

  /** Operations Live - unified daily operations feed. */
  async getOperationsLive(params?: {
    limit?: number;
    pageSize?: number;
    pendingPage?: number;
    inProgressPage?: number;
    completedPage?: number;
    category?: string;
    staff?: string;
    q?: string;
    searchBy?: "staff" | "task" | "category";
    priority?: "NORMAL" | "LOW" | "MEDIUM" | "HIGH" | "URGENT" | "CRITICAL";
    dateFrom?: string;
    dateTo?: string;
  }): Promise<import("@/lib/types").OperationsLiveResponse> {
    const search = new URLSearchParams();
    if (params?.limit) search.set("limit", String(params.limit));
    if (params?.pageSize) search.set("page_size", String(params.pageSize));
    if (params?.pendingPage) search.set("pending_page", String(params.pendingPage));
    if (params?.inProgressPage) search.set("in_progress_page", String(params.inProgressPage));
    if (params?.completedPage) search.set("completed_page", String(params.completedPage));
    if (params?.category?.trim()) search.set("category", params.category.trim());
    if (params?.staff?.trim()) search.set("staff", params.staff.trim());
    if (params?.q?.trim()) search.set("q", params.q.trim());
    if (params?.searchBy) search.set("search_by", params.searchBy);
    if (params?.priority?.trim()) search.set("priority", params.priority.trim());
    if (params?.dateFrom?.trim()) search.set("date_from", params.dateFrom.trim());
    if (params?.dateTo?.trim()) search.set("date_to", params.dateTo.trim());
    const qs = search.toString();
    return this.fetchWithError(`/dashboard/operations-live/${qs ? `?${qs}` : ""}`);
  }

  /** Operations page: one merged list (tasks, processes, checklists, requests, incidents, agency) + the counters. */
  async getOperationsOverview(params?: {
    category?: string;
    focus?: string;
    staff?: string;
    priority?: string;
    q?: string;
    dateFrom?: string;
    dateTo?: string;
    item?: string;
    page?: number;
    pageSize?: number;
  }): Promise<import("@/pages/operations/contract").OperationsOverview> {
    const search = new URLSearchParams();
    const put = (key: string, value?: string | number) => {
      const text = String(value ?? "").trim();
      if (text) search.set(key, text);
    };
    put("category", params?.category);
    put("focus", params?.focus);
    put("staff", params?.staff);
    put("priority", params?.priority);
    put("q", params?.q);
    put("date_from", params?.dateFrom);
    put("date_to", params?.dateTo);
    put("item", params?.item);
    put("page", params?.page);
    put("page_size", params?.pageSize);
    const qs = search.toString();
    return unwrapApiPayload(await this.fetchWithError(`/operations/overview/${qs ? `?${qs}` : ""}`));
  }

  /** "Je prends" from the web: the first tap wins; `won` is false when someone was faster. */
  async claimOperationsItem(
    kind: string,
    id: string,
  ): Promise<{ won: boolean; message: string; claimedBy: { id: string; name: string } | null }> {
    return unwrapApiPayload(
      await this.fetchWithError(`/operations/overview/claim/`, { method: "POST", body: JSON.stringify({ kind, id }) }),
    );
  }

  /** Manager review of finished work: approve (validate) or send it back with a reason. */
  async reviewDashboardTask(
    taskId: string,
    approve: boolean,
    note = "",
  ): Promise<{ success: boolean; validation_label?: string }> {
    return this.fetchWithError(`/dashboard/tasks/${taskId}/validate/`, {
      method: "POST",
      body: JSON.stringify({ approve, ...(note.trim() ? { note: note.trim() } : {}) }),
    });
  }

  async getDashboardMyTasks(status = "open", limit = 25): Promise<{ success: boolean; tasks: DashboardTaskDemandItem[]; count: number }> {
    const qs = `?status=${encodeURIComponent(status)}&limit=${encodeURIComponent(String(limit))}`;
    return this.fetchWithError(`/dashboard/my-tasks/${qs}`);
  }

  async getDashboardPersonalReminders(status = "pending"): Promise<{ success: boolean; reminders: Array<Record<string, unknown>>; count: number }> {
    const qs = `?status=${encodeURIComponent(status)}`;
    return this.fetchWithError(`/dashboard/personal-reminders/${qs}`);
  }

  async getCategoryOwners(): Promise<{
    success?: boolean;
    owners: Record<string, string | string[]>;
    staff_directory?: Record<
      string,
      { id: string; first_name: string; last_name: string; email: string; role?: string }
    >;
  }> {
    return this.fetchWithError("/onboarding/category-owners/");
  }

  async saveCategoryOwners(owners: Record<string, string | string[]>): Promise<{ saved: boolean; owners: Record<string, string[]> }> {
    return this.fetchWithError("/onboarding/category-owners/", {
      method: "PUT",
      body: JSON.stringify({ owners }),
    });
  }

  /** Overdue page: tasks past their deadline, most late first. */
  async getOverdueTasks(scope: OverdueScope = "mine"): Promise<OverdueTasksResponse> {
    const data = await this.fetchWithError(`/dashboard/overdue/?scope=${scope}`);
    return {
      count: Number(data?.count ?? data?.results?.length ?? 0),
      results: Array.isArray(data?.results) ? data.results : [],
    };
  }

  async reassignOverdueTask(taskId: string, staffId: string): Promise<unknown> {
    return this.fetchWithError(`/dashboard/overdue/${encodeURIComponent(taskId)}/reassign/`, {
      method: "POST",
      body: JSON.stringify({ staffId }),
    });
  }

  async extendOverdueTask(taskId: string, dueAt: string, dueTime?: string): Promise<unknown> {
    return this.fetchWithError(`/dashboard/overdue/${encodeURIComponent(taskId)}/extend/`, {
      method: "POST",
      body: JSON.stringify(dueTime ? { dueAt, dueTime } : { dueAt }),
    });
  }

  async closeOverdueTask(taskId: string): Promise<unknown> {
    return this.fetchWithError(`/dashboard/overdue/${encodeURIComponent(taskId)}/close/`, {
      method: "POST",
      body: JSON.stringify({}),
    });
  }

  async getDailyAnnouncement(): Promise<DailyAnnouncement> {
    const d = await this.fetchWithError("/notifications/announcements/daily/");
    return { text: String(d?.text ?? ""), date: d?.date ?? null };
  }

  async saveDailyAnnouncement(text: string): Promise<DailyAnnouncement> {
    const d = await this.fetchWithError("/notifications/announcements/daily/", {
      method: "PUT",
      body: JSON.stringify({ text }),
    });
    return { text: String(d?.text ?? ""), date: d?.date ?? null };
  }

  async getEscalationFilter(): Promise<EscalationFilter> {
    const d = await this.fetchWithError("/accounts/escalation-filter/");
    return {
      minUnresolvedHours: Number(d?.minUnresolvedHours ?? 24),
      urgentOnly: !!d?.urgentOnly,
      categories: Array.isArray(d?.categories) ? d.categories : [],
      branchIds: Array.isArray(d?.branchIds) ? d.branchIds : [],
      active: !!d?.active,
    };
  }

  async saveEscalationFilter(body: EscalationFilter): Promise<EscalationFilter> {
    return this.fetchWithError("/accounts/escalation-filter/", { method: "PUT", body: JSON.stringify(body) });
  }

  async listPlanningRules(): Promise<PlanningRule[]> {
    const d = await this.fetchWithError("/scheduling/planning-rules/");
    return Array.isArray(d?.rules) ? d.rules : [];
  }

  async savePlanningRule(body: PlanningRuleInput, id?: string): Promise<PlanningRule> {
    return this.fetchWithError(`/scheduling/planning-rules/${id ? `${id}/` : ""}`, {
      method: id ? "PUT" : "POST",
      body: JSON.stringify(body),
    });
  }

  async deletePlanningRule(id: string): Promise<void> {
    await this.fetchWithError(`/scheduling/planning-rules/${id}/`, { method: "DELETE" });
  }

  async getResponsibilityTree(): Promise<ResponsibilityTreeResponse> {
    return this.fetchWithError("/responsibilities/");
  }

  async createResponsibilityArea(payload: {
    title: string;
    description?: string;
    routing_hints?: string;
    parent_id?: string | null;
    primary_id?: string | null;
    informed_ids?: string[];
  }): Promise<ResponsibilityTreeResponse> {
    return this.fetchWithError("/responsibilities/areas/", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  async updateResponsibilityArea(
    areaId: string,
    payload: { title?: string; description?: string; routing_hints?: string },
  ): Promise<ResponsibilityTreeResponse> {
    return this.fetchWithError(`/responsibilities/areas/${areaId}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  }

  async deleteResponsibilityArea(areaId: string): Promise<ResponsibilityTreeResponse> {
    return this.fetchWithError(`/responsibilities/areas/${areaId}/`, { method: "DELETE" });
  }

  async setResponsibilityMembers(
    areaId: string,
    payload: { primary_id?: string | null; informed_ids?: string[] },
  ): Promise<ResponsibilityTreeResponse> {
    return this.fetchWithError(`/responsibilities/areas/${areaId}/members/`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
  }

  async getStaffWork(staffId: string): Promise<StaffWorkPayload> {
    return this.fetchWithError(`/responsibilities/staff/${staffId}/work/`);
  }

  async listProcessTemplates(): Promise<{ results?: ProcessTemplateRow[] } | ProcessTemplateRow[]> {
    return this.fetchWithError("/scheduling/task-templates/?page_size=500");
  }

  async patchProcessTemplate(id: string, payload: Record<string, unknown>): Promise<ProcessTemplateRow> {
    return this.fetchWithError(`/scheduling/task-templates/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  }

  /** Opt-in "follow this area": each person manages only their own list; levels are none | critical. */
  async getMyWatches(): Promise<{ success?: boolean; watches: Array<{ id: string; slug: string; level: "none" | "critical"; branch_id: string | null }>; levels?: string[] }> {
    return this.fetchWithError("/settings/watches/");
  }

  async setMyWatch(slug: string, level: "none" | "critical", branchId?: string | null): Promise<unknown> {
    return this.fetchWithError("/settings/watches/", {
      method: "POST",
      body: JSON.stringify({ slug, level, branch_id: branchId || null }),
    });
  }

  async removeMyWatch(slug: string, branchId?: string | null): Promise<unknown> {
    const qs = `?slug=${encodeURIComponent(slug)}${branchId ? `&branch_id=${encodeURIComponent(branchId)}` : ""}`;
    return this.fetchWithError(`/settings/watches/${qs}`, { method: "DELETE" });
  }

  /** Managers only (403 otherwise): who follows which area. Read-only. */
  async getWatchesOverview(): Promise<{ success?: boolean; watches: Array<{ id: string; slug: string; level: "none" | "critical"; branch_id: string | null; user_id: string; user_name: string }> }> {
    return this.fetchWithError("/settings/watches/overview/");
  }

  async getDashboardTaskDemand(taskId: string): Promise<DashboardTaskDemandItem> {
    return this.fetchWithError(`/dashboard/tasks-demands/${taskId}/`);
  }

  async getCustomWidgetTasks(
    widgetId: string,
    limit = 5,
  ): Promise<CustomWidgetTasksResponse> {
    const qs = `?limit=${encodeURIComponent(String(limit))}`;
    return this.fetchWithError(`/dashboard/custom-widgets/${widgetId}/tasks/${qs}`);
  }

  async updateDashboardTaskStatus(
    taskId: string,
    nextStatus:
      | "PENDING"
      | "ACCEPTED"
      | "IN_PROGRESS"
      | "COMPLETED"
      | "UNABLE_TO_COMPLETE"
      | "CANCELLED"
      | "GOT_IT"
      | "NEED_HELP",
  ): Promise<DashboardTaskDemandItem> {
    return this.fetchWithError(
      `/dashboard/tasks-demands/${taskId}/status/`,
      { method: "PATCH", body: JSON.stringify({ status: nextStatus }) },
    );
  }

  async updateDashboardTaskPriority(
    taskId: string,
    priority: "NORMAL" | "LOW" | "MEDIUM" | "HIGH" | "URGENT",
  ): Promise<DashboardTaskDemandItem> {
    return this.fetchWithError(
      `/dashboard/tasks-demands/${taskId}/priority/`,
      { method: "PATCH", body: JSON.stringify({ priority }) },
    );
  }

  /**
   * Drag-and-drop endpoint - moves a dashboard row from its current
   * category widget to a different one. ``bucket`` matches the FE's
   * ``CategoryTaskBucket`` slug (``human_resources``, ``finance``,
   * ``maintenance``, ``purchase_orders``, ``miscellaneous``,
   * ``urgent``). The backend translates that into a category change
   * for StaffRequest rows (or a priority bump for ``urgent``);
   * Invoice / Task rows that can't move return a 400 with a
   * user-friendly hint that the FE surfaces as a toast.
   */
  async updateDashboardTaskBucket(
    taskId: string,
    bucket: import("./types").WidgetDropTarget | string,
    column?: import("./types").WidgetDropColumn,
  ): Promise<DashboardTaskDemandItem> {
    return this.fetchWithError(
      `/dashboard/tasks-demands/${taskId}/bucket/`,
      {
        method: "PATCH",
        body: JSON.stringify({
          bucket,
          ...(column ? { column } : {}),
        }),
      },
    );
  }

  /**
   * Reassign a dashboard widget row to another team member. Backed by
   * the unified ``/dashboard/tasks-demands/<id>/assignee/`` endpoint
   * that dispatches across StaffRequest / dashboard.Task /
   * scheduling.Task. Pass ``null`` to unassign. The optional
   * ``note`` is stored on the StaffRequest timeline as audit
   * context - ignored for Task rows.
   */
  async updateDashboardTaskAssignee(
    taskId: string,
    assigneeId: string | null,
    note?: string,
  ): Promise<DashboardTaskDemandItem> {
    return this.fetchWithError(
      `/dashboard/tasks-demands/${taskId}/assignee/`,
      {
        method: "PATCH",
        body: JSON.stringify({
          assignee_id: assigneeId,
          ...(note ? { note } : {}),
        }),
      },
    );
  }

  /** Assign one or more staff to a dashboard task; each new assignee gets WhatsApp. */
  async updateDashboardTaskAssignees(
    taskId: string,
    assigneeIds: string[],
    note?: string,
  ): Promise<DashboardTaskDemandItem> {
    return this.fetchWithError(
      `/dashboard/tasks-demands/${taskId}/assignee/`,
      {
        method: "PATCH",
        body: JSON.stringify({
          assignee_ids: assigneeIds,
          ...(note ? { note } : {}),
        }),
      },
    );
  }

  /**
   * Recent outbound WhatsApp messages from this manager's tenant,
   * with delivery / read receipts (sourced from the WhatsApp
   * webhook's status events). Powers the dashboard's "Staff
   * Messages" widget.
   */
  async getStaffMessagesRecent(
    limit = 3,
  ): Promise<import("./types").StaffMessagesRecentResponse> {
    const qs = `?limit=${encodeURIComponent(String(limit))}`;
    return this.fetchWithError(`/dashboard/staff-messages/recent/${qs}`);
  }

  /**
   * Structured "send to staff" composer. Goes through the same
   * audience pipeline used for staff WhatsApp messages, so the
   * resulting row lands in the recent feed and inherits delivery /
   * read receipt tracking from the same WhatsApp webhook.
   */
  async sendStaffMessage(input: {
    body: string;
    priority?: "LOW" | "NORMAL" | "HIGH" | "URGENT";
    template_id?: string;
    /** Pick exactly one audience shape (validated server-side). */
    recipient_user_id?: string;
    recipient_user_ids?: string[];
    tags?: string[];
    departments?: string[];
    roles?: string[];
  }): Promise<import("./types").StaffMessageSendResponse> {
    return this.fetchWithError(`/dashboard/staff-messages/send/`, {
      method: "POST",
      body: JSON.stringify(input),
    });
  }

  /**
   * Category-bucketed tasks for the Human Resources / Finance / Maintenance /
   * Meetings & Reminders / Urgent Top-5 dashboard widgets.
   *
   * One backend endpoint serves every bucket; each item is pre-classified
   * task / staff request into a category so the widgets are pure indexed
   * filters rather than client-side scans.
   */
  async getDashboardCategoryTasks(
    bucket: import("./types").CategoryTaskBucket,
    limit = 5,
  ): Promise<import("./types").CategoryTasksResponse> {
    const qs = `?bucket=${encodeURIComponent(bucket)}&limit=${encodeURIComponent(String(limit))}`;
    return unwrapApiPayload(await this.fetchWithError(`/dashboard/category-tasks/${qs}`));
  }

  async searchDashboardOps(
    q: string,
    filters?: {
      module?: string;
      status?: string;
      category?: string;
      assignee?: string;
      date_from?: string;
      date_to?: string;
    }
  ): Promise<{
    success: boolean;
    module?: string;
    staff: Array<{
      id: string;
      name: string;
      phone: string;
      role: string;
      is_absent: boolean;
      open_tasks: Array<{ id: string; title: string; status: string }>;
    }>;
    tasks: Array<{
      id: string;
      title: string;
      status: string;
      category?: string | null;
      assigned_to?: string | null;
      assignee_absent?: boolean;
      validation_label?: string | null;
      has_photo_proof?: boolean;
      href?: string;
    }>;
    staff_requests: Array<{
      id: string;
      subject: string;
      category?: string;
      status: string;
      assignee?: string | null;
      assignee_absent?: boolean;
      href?: string;
    }>;
    invoices?: Array<{
      id: string;
      vendor_name: string;
      invoice_number?: string;
      amount: string;
      currency?: string;
      status: string;
      due_date?: string | null;
      href?: string;
    }>;
    incidents?: Array<{
      id: string;
      title: string;
      status?: string;
      incident_type?: string;
      href?: string;
    }>;
    reminders?: Array<{
      id: string;
      title: string;
      status?: string;
      due_at?: string | null;
      owner?: string | null;
      href?: string;
    }>;
    meetings?: Array<{
      id?: string;
      title: string;
      start?: string;
      end?: string | null;
      status?: string;
      owner_label?: string;
      href?: string | null;
    }>;
  }> {
    const params = new URLSearchParams({ q });
    if (filters?.module) params.set("module", filters.module);
    if (filters?.status) params.set("status", filters.status);
    if (filters?.category) params.set("category", filters.category);
    if (filters?.assignee) params.set("assignee", filters.assignee);
    if (filters?.date_from) params.set("date_from", filters.date_from);
    if (filters?.date_to) params.set("date_to", filters.date_to);
    return this.fetchWithError(`/dashboard/ops-search/?${params.toString()}`);
  }

  /** Tenant-wide command-bar search (role- and branch-scoped server-side). */
  async searchTenant(q: string): Promise<TenantSearchResult> {
    const params = new URLSearchParams({ q, limit: "5" });
    return this.fetchWithError(`/dashboard/ops-search/?${params.toString()}`);
  }

  async getStaffDailyProgress(date?: string): Promise<{
    success: boolean;
    date: string;
    archived?: boolean;
    staff: Array<{
      id: string;
      name: string;
      role: string;
      is_absent: boolean;
      has_process_progress?: boolean;
      total: number;
      done: number;
      open: number;
      pct: number;
      process_names?: string[];
    }>;
  }> {
    const q = date ? `?date=${encodeURIComponent(date)}` : "";
    return this.fetchWithError(`/dashboard/staff-daily-progress/${q}`);
  }

  async getStaffDailyProgressHistory(days = 30): Promise<{
    success: boolean;
    days: Array<{
      date: string;
      staff_count: number;
      incomplete: number;
      avg_pct: number;
    }>;
  }> {
    return this.fetchWithError(`/dashboard/staff-daily-progress/history/?days=${days}`);
  }

  async getOperationsProgressSummary(opts: { date?: string; days?: number } = {}): Promise<{
    date: string;
    startDate: string;
    days: number;
    taskCompletionPct: number;
    tasksCompleted: number;
    tasksOpen: number;
    tasksOverdueOpen: number;
    checklistCompletionPct: number;
    checklistStepsDone: number;
    checklistStepsTotal: number;
    attentionNeeded: number;
    generatedAt: string;
    definitions?: Record<string, string>;
  }> {
    const params = new URLSearchParams();
    if (opts.date) params.set("date", opts.date);
    if (opts.days != null && opts.days > 1) params.set("days", String(opts.days));
    const qs = params.toString() ? `?${params.toString()}` : "";
    return this.fetchWithError(`/operations/progress/summary/${qs}`);
  }

  async getOperationsProgressByStaff(opts: { date?: string; days?: number } = {}): Promise<{
    staff: Array<{
      staffId: string;
      name: string;
      role: string;
      tasks: {
        total: number;
        completed: number;
        open: number;
        overdueOpen: number;
        completionPct: number | null;
        onTimePct: number | null;
        avgCompletionMinutes: number | null;
      };
      checklists: {
        total: number;
        done: number;
        open: number;
        completionPct: number | null;
        avgCompletionMinutes: number | null;
      };
    }>;
  }> {
    const params = new URLSearchParams();
    if (opts.date) params.set("date", opts.date);
    if (opts.days != null && opts.days > 1) params.set("days", String(opts.days));
    const qs = params.toString() ? `?${params.toString()}` : "";
    return this.fetchWithError(`/operations/progress/by-staff/${qs}`);
  }

  async getOperationsProgressByCategory(opts: { date?: string; days?: number } = {}): Promise<{
    categories: Array<{
      bucket: string;
      labelKey: string;
      total: number;
      completed: number;
      open: number;
      completionPct: number;
      onTimePct: number | null;
      avgCompletionMinutes: number | null;
      overdueOpen: number;
    }>;
  }> {
    const params = new URLSearchParams();
    if (opts.date) params.set("date", opts.date);
    if (opts.days != null && opts.days > 1) params.set("days", String(opts.days));
    const qs = params.toString() ? `?${params.toString()}` : "";
    return this.fetchWithError(`/operations/progress/by-category/${qs}`);
  }

  async validateDashboardTask(taskId: string): Promise<{ success: boolean; validation_label?: string }> {
    return this.fetchWithError(`/dashboard/tasks/${taskId}/validate/`, { method: "POST", body: "{}" });
  }

  /** Send WhatsApp follow-up to assignee ("Update now"). */
  async chaseOperationalRecord(payload: {
    record_id: string;
    record_type?: "dashboard_task" | "staff_request";
  }): Promise<{ success: boolean; message_for_user?: string }> {
    return this.fetchWithError("/dashboard/records/chase/", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  async validateStaffCapturedOrder(orderId: string): Promise<{ success: boolean; validation_label?: string }> {
    return this.fetchWithError(`/dashboard/captured-orders/${orderId}/validate/`, {
      method: "POST",
      body: "{}",
    });
  }

  /**
   * Meetings & Reminders widget data - upcoming events from the
   * signed-in user's personal Google Calendar. If that user has not
   * connected, the endpoint still returns 200 with `connected: false`
   * so the widget can render a reconnect CTA.
   */
  async getDashboardMeetingsReminders(
    limit = 5,
    refresh = false,
  ): Promise<DashboardMeetingsRemindersResponse> {
    const params = new URLSearchParams({ limit: String(limit) });
    if (refresh) params.set("refresh", "1");
    return this.fetchWithError(`/dashboard/meetings-reminders/?${params.toString()}`);
  }

  async createCalendarEvent(payload: {
    title: string;
    startsAt: string;
    endsAt: string;
    location?: string;
    notes?: string;
    attendeeIds?: string[];
  }): Promise<Record<string, unknown>> {
    return this.fetchWithError("/calendar/", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  async updateCalendarEvent(
    eventId: string,
    payload: {
      title?: string;
      startsAt?: string;
      endsAt?: string;
      location?: string;
      notes?: string;
      shiftMinutes?: number;
      attendeeIds?: string[];
      removeAttendeeIds?: string[];
    },
  ): Promise<Record<string, unknown>> {
    return this.fetchWithError(`/calendar/${eventId}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  }

  async deleteCalendarEvent(eventId: string): Promise<{ deleted?: boolean }> {
    return this.fetchWithError(`/calendar/${eventId}/`, { method: "DELETE" });
  }

  /**
   * Accounts-payable invoices for the Finance
   * page. Tenant-scoped; manager role required server-side. Pass
   * ``status=OPEN`` (default) to see only unpaid; ``overdue=true`` to
   * see only past-due rows; ``due_within=7`` to see "due this week".
   */
  async listInvoices(
    opts: {
      status?: "OPEN" | "PAID" | "VOIDED" | "ARCHIVED" | "DRAFT" | "PENDING_APPROVAL" | "ALL";
      vendor?: string;
      overdue?: boolean;
      due_within?: number;
    } = {},
  ): Promise<{
    results: import("./types").Invoice[];
    summary: {
      count: number;
      total_amount: string;
      open_count: number;
      overdue_count: number;
    };
  }> {
    const params = new URLSearchParams();
    if (opts.status) params.set("status", opts.status);
    if (opts.vendor) params.set("vendor", opts.vendor);
    if (opts.overdue) params.set("overdue", "true");
    if (opts.due_within != null) params.set("due_within", String(opts.due_within));
    const qs = params.toString() ? `?${params.toString()}` : "";
    // Finance app is mounted at /api/finance/, sibling to /api/dashboard/.
    // ``fetchWithError`` prefixes /api/, so we hop one segment up here.
    return this.fetchWithError(`/finance/invoices/${qs}`);
  }

  async markInvoicePaid(
    invoiceId: string,
    payload: {
      paid_on?: string;
      payment_method?: string;
      payment_reference?: string;
      amount?: number;
    } = {},
  ): Promise<{ success: boolean; invoice: import("./types").Invoice }> {
    return this.fetchWithError(`/finance/invoices/${invoiceId}/mark-paid/`, {
      method: "POST",
      body: JSON.stringify(payload),
      headers: { "Content-Type": "application/json" },
    });
  }

  async getInvoiceTimeline(
    invoiceId: string,
  ): Promise<{
    success: boolean;
    invoice_id: string;
    events: import("./types").InvoiceTimelineEvent[];
    summary: string;
  }> {
    return this.fetchWithError(`/finance/invoices/${invoiceId}/timeline/`);
  }

  async actInvoicePaymentApproval(
    invoiceId: string,
    action: "approve" | "reject" | "request_info",
    note?: string,
  ): Promise<{ success: boolean; status?: string; message?: string }> {
    return this.fetchWithError(`/finance/payment-approval/act/`, {
      method: "POST",
      body: JSON.stringify({ invoice_id: invoiceId, action, note: note || "" }),
      headers: { "Content-Type": "application/json" },
    });
  }

  async uploadInvoiceProof(
    invoiceId: string,
    file: File,
  ): Promise<{ success: boolean; invoice: import("./types").Invoice }> {
    const formData = new FormData();
    formData.append("proof_of_payment", file, file.name);
    const headers = this.getHeaders();
    delete headers["Content-Type"];
    const response = await fetch(`${API_BASE}/finance/invoices/${invoiceId}/proof-of-payment/`, {
      method: "POST",
      headers,
      body: formData,
    });
    if (!response.ok) {
      let message = "Upload failed";
      try {
        const err = await response.json();
        message = err.message_for_user || err.detail || err.error || err.message || message;
      } catch {
        message = `Upload failed (${response.status})`;
      }
      throw new Error(message);
    }
    return response.json();
  }

  async getInvoice(invoiceId: string): Promise<import("./types").Invoice> {
    return this.fetchWithError(`/finance/invoices/${invoiceId}/`);
  }

  /**
   * Latest clock-in events for the Clock-ins widget. Only returns
   * today's ``event_type='in'`` events - break/out events are noise
   * for the "who just arrived" card. The full timeline lives on
   * ``/dashboard/attendance``.
   */
  async getDashboardClockIns(
    limit = 5,
  ): Promise<DashboardClockInsResponse> {
    const qs = `?limit=${encodeURIComponent(String(limit))}`;
    return this.fetchWithError(`/dashboard/clock-ins/${qs}`);
  }

  /** Approve a geo clock-in, or reject it (voids it; the staff member is told why). */
  async reviewClockIn(id: string, approve: boolean, note = ""): Promise<{ id: string; kind: string; review_status: string }> {
    const res = await this.fetchWithError(`/attendance/clock-ins/${id}/review/`, {
      method: "POST",
      body: JSON.stringify({ approve, note }),
    });
    return (res as { data?: { id: string; kind: string; review_status: string } }).data ?? res;
  }

  /**
   * Kick off the Google Calendar OAuth flow from anywhere in the app
   * (onboarding wizard, dashboard widget, settings page). Returns a
   * Google consent URL the caller should navigate to. The server
   * embeds the caller-supplied `returnTo` path in a signed state token
   * so the OAuth callback can send the user back to exactly where
   * they were, with `?gcal=connected|error` appended.
   *
   * Returns `{ configured: false }` when the server has no OAuth
   * credentials - callers should show a "Unavailable - ask support"
   * message in that case.
   */
  async startGoogleCalendarConnect(
    returnTo?: string,
  ): Promise<{
    configured: boolean;
    redirect_url?: string;
    detail?: string;
  }> {
    const res = await fetch(`${API_BASE}/integrations/google-calendar/`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${localStorage.getItem("access_token") || ""}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        action: "connect",
        ...(returnTo ? { return_to: returnTo } : {}),
        ...(typeof window !== "undefined" && window.location?.origin
          ? { redirect_origin: window.location.origin }
          : {}),
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (res.status === 501) {
      return {
        configured: false,
        detail:
          (body as { detail?: string }).detail ||
          "Google Calendar isn't enabled on this server yet.",
      };
    }
    if (!res.ok) {
      throw new Error(
        (body as { detail?: string }).detail ||
        `Could not start Google Calendar connect (${res.status}).`,
      );
    }
    return {
      configured: Boolean((body as { configured?: boolean }).configured ?? true),
      redirect_url: (body as { redirect_url?: string }).redirect_url,
    };
  }

  /**
   * Disconnect Google Calendar for the current tenant. Posts
   * `{ action: "disconnect" }` to the onboarding endpoint, which
   * clears tokens on the Restaurant model.
   */
  async disconnectGoogleCalendar(): Promise<{ saved: boolean }> {
    const res = await fetch(`${API_BASE}/integrations/google-calendar/`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${localStorage.getItem("access_token") || ""}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ action: "disconnect" }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(
        (body as { detail?: string }).detail || `Disconnect failed (${res.status}).`,
      );
    }
    return { saved: Boolean((body as { saved?: boolean }).saved) };
  }

  /** Tenant-wide categories for grouping manager-created dashboard widgets. */
  async listDashboardCategories(): Promise<{
    categories: Array<{
      id: string;
      name: string;
      order_index: number;
      created_by?: string | null;
      created_at?: string | null;
      updated_at?: string | null;
    }>;
  }> {
    return this.fetchWithError("/dashboard/categories/");
  }

  async createDashboardCategory(body: { name: string; order_index?: number }): Promise<{
    category: {
      id: string;
      name: string;
      order_index: number;
    };
  }> {
    return this.fetchWithError("/dashboard/categories/", {
      method: "POST",
      body: JSON.stringify(body),
    });
  }

  async updateDashboardCategory(
    id: string,
    body: { name?: string; order_index?: number },
  ): Promise<{ category: { id: string; name: string; order_index: number } }> {
    return this.fetchWithError(`/dashboard/categories/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(body ?? {}),
    });
  }

  async deleteDashboardCategory(id: string): Promise<void> {
    const response = await fetch(`${API_BASE}/dashboard/categories/${id}/`, {
      method: "DELETE",
      headers: this.getHeaders(),
    });
    if (!response.ok) {
      let message = "Request failed";
      try {
        const err = await response.json();
        message = err.message_for_user || err.detail || err.error || err.message || message;
      } catch {
        message = `Request failed (${response.status})`;
      }
      throw new Error(message);
    }
  }

  async createDashboardCustomWidget(body: {
    title: string;
    subtitle?: string;
    link_url?: string;
    icon?: string;
    category_id?: string | null;
    add_to_dashboard?: boolean;
    routing_keywords?: string[];
  }): Promise<{
    widget: {
      id: string;
      slot_id: string;
      title: string;
      subtitle: string;
      link_url: string;
      icon: string;
      category_id?: string | null;
      routing_keywords?: string[];
    };
  }> {
    return this.fetchWithError("/dashboard/custom-widgets/create/", {
      method: "POST",
      body: JSON.stringify(body),
    });
  }

  async updateDashboardCustomWidget(
    id: string,
    body: {
      title?: string;
      subtitle?: string;
      link_url?: string;
      icon?: string;
      category_id?: string | null;
      routing_keywords?: string[];
      access?: { restricted: boolean; member_ids: string[] };
      deadline?: string | null;
      closed_at?: string | null;
    },
  ): Promise<{
    widget: {
      id: string;
      slot_id: string;
      title: string;
      subtitle: string;
      link_url: string;
      icon: string;
      category_id?: string | null;
      routing_keywords?: string[];
      access?: { restricted?: boolean; member_ids?: string[] };
    };
  }> {
    return this.fetchWithError(`/dashboard/custom-widgets/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(body ?? {}),
    });
  }

  async listProjectDocuments(widgetId: string): Promise<{
    documents: Array<{
      id: string;
      widgetId: string;
      title: string;
      url: string;
      file_url?: string;
      mimeType?: string;
      sizeBytes?: number;
      source?: string;
      uploadedBy?: string | null;
      uploadedByName?: string;
      createdAt?: string | null;
    }>;
  }> {
    return this.fetchWithError(`/dashboard/custom-widgets/${widgetId}/documents/`);
  }

  async uploadProjectDocument(
    widgetId: string,
    file: File,
    title?: string,
  ): Promise<{
    document: {
      id: string;
      title: string;
      url: string;
      source?: string;
      uploadedByName?: string;
      createdAt?: string | null;
    };
  }> {
    const form = new FormData();
    form.append("file", file);
    if (title) form.append("title", title);
    const headers = this.getHeaders();
    delete headers["Content-Type"];
    const response = await fetch(`${API_BASE}/dashboard/custom-widgets/${widgetId}/documents/`, {
      method: "POST",
      headers,
      body: form,
    });
    if (!response.ok) {
      let message = "Request failed";
      try {
        const err = await response.json();
        message = err.message_for_user || err.detail || err.error || err.message || message;
      } catch {
        message = `Request failed (${response.status})`;
      }
      throw new Error(message);
    }
    return response.json();
  }

  async deleteProjectDocument(widgetId: string, documentId: string): Promise<void> {
    await this.fetchWithError(`/dashboard/project-documents/${documentId}/`, {
      method: "DELETE",
    });
  }

  async deleteDashboardCustomWidget(id: string): Promise<void> {
    const response = await fetch(`${API_BASE}/dashboard/custom-widgets/${id}/`, {
      method: "DELETE",
      headers: this.getHeaders(),
    });
    if (!response.ok) {
      let message = "Request failed";
      try {
        const err = await response.json();
        message = err.message_for_user || err.detail || err.error || err.message || message;
      } catch {
        message = `Request failed (${response.status})`;
      }
      throw new Error(message);
    }
  }

  async listStaffCapturedOrders(params?: {
    today?: boolean;
    active?: boolean;
    /** Single calendar day (YYYY-MM-DD). Ignored if dateFrom + dateTo are set. */
    date?: string;
    dateFrom?: string;
    dateTo?: string;
  }): Promise<StaffCapturedOrderRow[]> {
    const search = new URLSearchParams();
    if (params?.today) search.set("today", "true");
    if (params?.active) search.set("active", "true");
    if (params?.dateFrom) search.set("date_from", params.dateFrom);
    if (params?.dateTo) search.set("date_to", params.dateTo);
    if (params?.date) search.set("date", params.date);
    const qs = search.toString();
    const raw = await this.fetchWithError(`/dashboard/captured-orders/${qs ? `?${qs}` : ""}`);
    return unwrapDrfListResponse<StaffCapturedOrderRow>(raw);
  }

  async createStaffCapturedOrder(
    body: Pick<
      StaffCapturedOrderRow,
      | "customer_name"
      | "customer_phone"
      | "order_type"
      | "table_or_location"
      | "items_summary"
      | "dietary_notes"
      | "special_instructions"
      | "channel"
    >
  ): Promise<StaffCapturedOrderRow> {
    return this.fetchWithError("/dashboard/captured-orders/", {
      method: "POST",
      body: JSON.stringify(body),
    });
  }

  async patchStaffCapturedOrder(id: string, body: StaffCapturedOrderPatchBody): Promise<StaffCapturedOrderRow> {
    return this.fetchWithError(`/dashboard/captured-orders/${id}/`, {
      method: "PATCH",
      body: JSON.stringify(body),
    });
  }

  async deleteStaffCapturedOrder(id: string): Promise<void> {
    const response = await fetch(`${API_BASE}/dashboard/captured-orders/${id}/`, {
      method: "DELETE",
      headers: this.getHeaders(),
    });
    if (!response.ok) {
      let message = "Request failed";
      try {
        const err = await response.json();
        message = err.message_for_user || err.detail || err.error || err.message || message;
      } catch {
        message = `Request failed (${response.status})`;
      }
      throw new Error(message);
    }
  }

  /** Mark an assigned shift as no-show (Critical issues & attendance dashboard). */
  async markShiftNoShow(shiftId: string): Promise<{ success: boolean; message?: string }> {
    return this.fetchWithError("/dashboard/attendance/mark-no-show/", {
      method: "POST",
      body: JSON.stringify({ shift_id: shiftId }),
    });
  }

  async getCommandCenter(): Promise<import("@/lib/commandCentre").CommandCentrePayload> {
    return this.fetchWithError("/dashboard/command-center/");
  }

  async getNavAttention(): Promise<{ counts: Record<string, number>; generated_at?: string | null }> {
    return this.fetchWithError("/dashboard/nav-attention/");
  }

  async getDomainWorld(domain: string): Promise<{
    id: string;
    title: string;
    kpis: Array<{ label: string; label_key?: string; value: string | number; tone?: string }>;
    today: Array<{
      title: string;
      title_key?: string;
      title_params?: Record<string, string | number>;
      detail?: string;
      detail_key?: string;
      detail_params?: Record<string, string | number>;
      href?: string;
    }>;
    observations: Array<{
      text: string;
      message_key?: string;
      message_params?: Record<string, string | number>;
      severity?: string;
      href?: string;
    }>;
    snapshot_7d?: import("./financial-snapshot").FinancialSnapshot7d;
  }> {
    return this.fetchWithError(`/domains/${domain}/`);
  }

  async managerClockIn(
    staffId: string,
    payload: { reason: string; shift_id?: string }
  ): Promise<Record<string, unknown>> {
    return this.fetchWithError(`/timeclock/staff/${staffId}/manager-clock-in/`, {
      method: "POST",
      body: JSON.stringify({ reason: payload.reason, shift_id: payload.shift_id }),
    });
  }

  async managerClockOut(staffId: string): Promise<Record<string, unknown>> {
    return this.fetchWithError(`/timeclock/staff/${staffId}/manager-clock-out/`, { method: "POST" });
  }

  // ── Audience + recurring tasks ─────────────────────────────────────────────
  async getAudienceOptions(): Promise<AudienceOptions> {
    return this.fetchWithError("/operations/audience/options/");
  }

  /** Read-only: who would this audience reach (POST only to carry the body). */
  async previewAudience(audience: AudienceSpec, date?: string): Promise<AudiencePreview> {
    return this.fetchWithError("/operations/audience/preview/", {
      method: "POST",
      body: JSON.stringify({ audience, ...(date ? { date } : {}) }),
    });
  }

  /** One-off task; with `audience` the backend may fan out (createdCount / taskIds). */
  async createDashboardTask(
    payload: CreateTaskPayload,
  ): Promise<{ id?: string; createdCount?: number; taskIds?: string[] } & Record<string, unknown>> {
    return this.fetchWithError("/dashboard/tasks/", { method: "POST", body: JSON.stringify(payload) });
  }

  async getTasks(accessToken: string): Promise<Task[]> {
    try {
      const response = await fetch(`${API_BASE}/dashboard/tasks/`, {
        method: "GET",
        headers: this.getHeaders(accessToken),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || errorData.error || "Failed to fetch tasks");
      }
      const payload = await response.json();
      return Array.isArray(payload) ? payload : payload.data || [];
    } catch (error: any) {
      throw new Error(error.message || "Failed to fetch tasks");
    }
  }

  async updateAlertStatus(
    accessToken: string,
    alertId: string,
    is_resolved: boolean
  ): Promise<Alert> {
    try {
      const response = await fetch(`${API_BASE}/dashboard/alerts/${alertId}/`, {
        method: "PATCH",
        headers: this.getHeaders(accessToken),
        body: JSON.stringify({ is_resolved }),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to update alert status");
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to update alert status");
    }
  }

  async updateTaskStatus(
    accessToken: string,
    taskId: string,
    status: "PENDING" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED"
  ): Promise<Task> {
    try {
      const response = await fetch(`${API_BASE}/dashboard/tasks/${taskId}/`, {
        method: "PATCH",
        headers: this.getHeaders(accessToken),
        body: JSON.stringify({ status }),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to update task status");
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to update task status");
    }
  }

  async updateTask(
    accessToken: string,
    taskId: string,
    updates: Partial<Pick<Task, "status" | "due_date" | "assigned_to" | "priority" | "title" | "description">>
  ): Promise<Task> {
    try {
      const response = await fetch(`${API_BASE}/dashboard/tasks/${taskId}/`, {
        method: "PATCH",
        headers: this.getHeaders(accessToken),
        body: JSON.stringify(updates),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to update task");
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to update task");
    }
  }

  // Shift Template Selections
  async saveShiftTemplateSelections(
    accessToken: string,
    staffId: string,
    templateIds: string[]
  ): Promise<{ message: string }> {
    try {
      const response = await fetch(`${API_BASE}/scheduling/shift-template-selections/`, {
        method: "POST",
        headers: this.getHeaders(accessToken),
        body: JSON.stringify({ staff_id: staffId, template_ids: templateIds }),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to save template selections");
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to save template selections");
    }
  }

  async getShiftTemplateSelections(
    accessToken: string,
    staffId: string
  ): Promise<{ staff_id: string; template_ids: string[] }> {
    try {
      const response = await fetch(
        `${API_BASE}/scheduling/shift-template-selections/?staff_id=${staffId}`,
        {
          method: "GET",
          headers: this.getHeaders(accessToken),
        }
      );
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to get template selections");
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to get template selections");
    }
  }

  async clearShiftTemplateSelections(
    accessToken: string,
    staffId: string
  ): Promise<{ message: string }> {
    try {
      const response = await fetch(`${API_BASE}/scheduling/shift-template-selections/`, {
        method: "DELETE",
        headers: this.getHeaders(accessToken),
        body: JSON.stringify({ staff_id: staffId }),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to clear template selections");
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to clear template selections");
    }
  }

  async getStaffList(accessToken: string): Promise<StaffListItem[]> {
    try {
      // Use the standard staff list endpoint
      const primary = await fetch(`${API_BASE}/staff/`, {
        method: "GET",
        headers: this.getHeaders(accessToken),
      });
      const rawPrimary = await primary.text();
      let parsedPrimary: any = null;
      try {
        parsedPrimary = rawPrimary ? JSON.parse(rawPrimary) : null;
      } catch {
        parsedPrimary = null;
      }
      if (!primary.ok) {
        const msg = (parsedPrimary && (parsedPrimary.message || parsedPrimary.detail)) || "Failed to fetch staff list";
        throw new Error(msg);
      }
      if (parsedPrimary) {
        const arr = Array.isArray(parsedPrimary?.data)
          ? parsedPrimary.data
          : Array.isArray(parsedPrimary?.results)
            ? parsedPrimary.results
            : (Array.isArray(parsedPrimary) ? parsedPrimary : []);
        return arr as StaffListItem[];
      }

      // Fallback to generic users list
      const fallback = await fetch(`${API_BASE}/users/?is_active=true`, {
        method: "GET",
        headers: this.getHeaders(accessToken),
      });
      const rawFallback = await fallback.text();
      let parsedFallback: any = null;
      try {
        parsedFallback = rawFallback ? JSON.parse(rawFallback) : null;
      } catch {
        parsedFallback = null;
      }
      if (!fallback.ok) {
        const msg = (parsedFallback && (parsedFallback.message || parsedFallback.detail)) || "Failed to fetch staff list";
        throw new Error(msg);
      }
      const list: any[] = Array.isArray(parsedFallback?.results) ? parsedFallback.results : (Array.isArray(parsedFallback) ? parsedFallback : []);
      return list.map((u: any) => ({
        id: String(u?.id ?? ""),
        email: String(u?.email ?? ""),
        first_name: String(u?.first_name ?? ""),
        last_name: String(u?.last_name ?? ""),
        role: String(u?.role ?? ""),
        phone: String(u?.phone ?? ""),
        join_date: String(u?.join_date ?? u?.created_at ?? ""),
        profile: u?.profile || null,
      }));
    } catch (error: any) {
      throw new Error(error?.message || "Failed to fetch staff list");
    }
  }

  async getStaffDashboard(accessToken: string): Promise<StaffDashboardSummary> {
    try {
      const response = await fetch(`${API_BASE}/staff/dashboard/`, {
        method: "GET",
        headers: this.getHeaders(accessToken),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to fetch staff dashboard");
      }
      return await response.json();
    } catch (error: any) {
      console.error("Error fetching staff dashboard:", error);
      throw new Error(error.message || "Failed to fetch staff dashboard");
    }
  }

  async removeStaff(
    accessToken: string,
    staffId: string
  ): Promise<StaffOperationResponse> {
    try {
      const response = await fetch(`${API_BASE}/staff/${staffId}/`, {
        method: "DELETE",
        headers: this.getHeaders(accessToken),
      });
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error((errorData as { detail?: string }).detail || (errorData as { message?: string }).message || "Failed to remove staff member");
      }
      if (response.status === 204) return { success: true } as StaffOperationResponse;
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to remove staff member");
    }
  }

  async updateStaffRole(
    accessToken: string,
    staffId: string,
    role: string
  ): Promise<StaffOperationResponse> {
    try {
      const response = await fetch(`${API_BASE}/staff/${staffId}/role/`, {
        method: "PUT",
        headers: this.getHeaders(accessToken),
        body: JSON.stringify({ role }),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to update staff role");
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to update staff role");
    }
  }

  async uploadStaffAvatar(
    accessToken: string,
    staffId: string,
    file: File,
  ): Promise<{ avatar_url?: string } & Record<string, unknown>> {
    const form = new FormData();
    form.append("avatar", await shrinkPhoto(file));
    const response = await fetch(`${API_BASE}/staff/profile/${staffId}/avatar/`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      body: form,
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) {
      const err =
        (json as { error?: string }).error ||
        (json as { detail?: string }).detail ||
        "Failed to upload photo";
      throw new Error(typeof err === "string" ? err : "Failed to upload photo");
    }
    const data = (json as { data?: Record<string, unknown> }).data ?? json;
    return data as { avatar_url?: string };
  }

  async updateStaffProfile(
    accessToken: string,
    staffId: string,
    profileData: Partial<StaffProfileItem | any>
  ): Promise<StaffOperationResponse> {
    try {
      const response = await fetch(`${API_BASE}/staff/profile/${staffId}/update/`, {
        method: "PUT",
        headers: this.getHeaders(accessToken),
        body: JSON.stringify(profileData),
      });
      if (!response.ok) {
        const errorData = await response.json();
        // Handle structured DRF errors (e.g. { "email": ["..."] })
        if (typeof errorData === 'object' && !errorData.message && !errorData.detail) {
          const errors = Object.entries(errorData)
            .map(([field, msgs]) => `${field}: ${Array.isArray(msgs) ? msgs.join(', ') : msgs}`)
            .join(' | ');
          throw new Error(errors || "Validation failed");
        }
        throw new Error(errorData.message || errorData.detail || "Failed to update staff profile");
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to update staff profile");
    }
  }

  async resetStaffPassword(
    accessToken: string,
    staffId: string,
    password: string
  ): Promise<{ message: string }> {
    try {
      const response = await fetch(`${API_BASE}/staff/profile/${staffId}/reset-password/`, {
        method: "POST",
        headers: this.getHeaders(accessToken),
        body: JSON.stringify({ password }),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || errorData.detail || "Failed to reset password");
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to reset password");
    }
  }

  async getStaffDocuments(accessToken: string, staffId: string): Promise<any> {
    try {
      const response = await fetch(`${API_BASE}/staff/documents/?staff_id=${staffId}`, {
        method: "GET",
        headers: this.getHeaders(accessToken),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || errorData.detail || "Failed to fetch staff documents");
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to fetch staff documents");
    }
  }

  /**
   * Printable HR report for a staff member (profile, contract, attendance, absences, documents).
   * Returns the HTML page; the caller opens it in a tab, which prints itself (Save as PDF).
   */
  async generateStaffReport(accessToken: string, staffId: string, lang?: "en" | "fr" | "ar"): Promise<string> {
    const query = lang ? `?lang=${lang}` : "";
    const response = await fetch(`${API_BASE}/staff/${staffId}/report/${query}`, {
      method: "GET",
      headers: this.getHeaders(accessToken),
    });
    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error((err as { error?: string; detail?: string }).error || (err as { detail?: string }).detail || response.statusText || "Failed to generate report");
    }
    return response.text();
  }

  async uploadStaffDocument(
    accessToken: string,
    staffId: string,
    file: File,
    title: string
  ): Promise<any> {
    try {
      const formData = new FormData();
      formData.append("staff", staffId);
      formData.append("title", title);
      formData.append("file", await shrinkPhoto(file));

      const response = await fetch(`${API_BASE}/staff/documents/`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        body: formData,
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || errorData.detail || "Failed to upload document");
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to upload document");
    }
  }

  async deleteStaffDocument(
    accessToken: string,
    docId: string
  ): Promise<void> {
    try {
      const response = await fetch(`${API_BASE}/staff/documents/${docId}/`, {
        method: "DELETE",
        headers: this.getHeaders(accessToken),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || errorData.detail || "Failed to delete document");
      }
    } catch (error: any) {
      throw new Error(error.message || "Failed to delete document");
    }
  }

  // ── HR staff file (people app) ──────────────────────────────────────────

  private async peopleRequest<T>(accessToken: string, path: string, init: RequestInit = {}): Promise<T> {
    const isForm = typeof FormData !== "undefined" && init.body instanceof FormData;
    const response = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: isForm ? { Authorization: `Bearer ${accessToken}` } : this.getHeaders(accessToken),
    });
    if (response.status === 204) return undefined as T;
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(payload.error || payload.message || payload.detail || "Request failed");
    }
    return (payload && typeof payload === "object" && "data" in payload ? payload.data : payload) as T;
  }

  async getStaffFile(accessToken: string, staffId: string): Promise<StaffHRFile> {
    return this.peopleRequest(accessToken, `/people/staff/${staffId}/file/`);
  }

  async updateStaffHrFields(accessToken: string, staffId: string, fields: Record<string, unknown>): Promise<StaffHRFile> {
    return this.peopleRequest(accessToken, `/people/staff/${staffId}/file/`, {
      method: "PATCH",
      body: JSON.stringify({ fields }),
    });
  }

  async addStaffNote(accessToken: string, staffId: string, body: string, kind: StaffNoteKind = "NOTE"): Promise<unknown> {
    return this.peopleRequest(accessToken, `/people/staff/${staffId}/notes/`, {
      method: "POST",
      body: JSON.stringify({ body, kind }),
    });
  }

  async deleteStaffNote(accessToken: string, noteId: string): Promise<void> {
    return this.peopleRequest(accessToken, `/people/notes/${noteId}/`, { method: "DELETE" });
  }

  async uploadStaffDocumentFull(
    accessToken: string,
    staffId: string,
    file: File,
    title: string,
    category: StaffDocumentCategory,
    expiresAt?: string,
  ): Promise<StaffHRDocument> {
    const form = new FormData();
    form.append("staff", staffId);
    form.append("title", title);
    form.append("category", category);
    form.append("file", await shrinkPhoto(file));
    if (expiresAt) form.append("expires_at", expiresAt);
    return this.peopleRequest(accessToken, "/staff/documents/", { method: "POST", body: form });
  }

  async listAbsences(
    accessToken: string,
    params: { from?: string; to?: string; staff_id?: string; status?: string } = {},
  ): Promise<StaffAbsence[]> {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]).toString();
    return this.peopleRequest(accessToken, `/people/absences/${qs ? `?${qs}` : ""}`);
  }

  async reviewAbsence(accessToken: string, absenceId: string, status: StaffAbsenceStatus, note = ""): Promise<StaffAbsence> {
    return this.peopleRequest(accessToken, `/people/absences/${absenceId}/`, {
      method: "PATCH",
      body: JSON.stringify({ status, note }),
    });
  }

  async uploadAbsenceJustification(accessToken: string, absenceId: string, file: File): Promise<StaffAbsence> {
    const form = new FormData();
    form.append("file", await shrinkPhoto(file));
    return this.peopleRequest(accessToken, `/people/absences/${absenceId}/justification/`, { method: "POST", body: form });
  }

  async getDayPresence(accessToken: string, date?: string): Promise<DayPresence> {
    return this.peopleRequest(accessToken, `/people/attendance/day/${date ? `?date=${date}` : ""}`);
  }

  async getMonthlyAttendance(accessToken: string, month: string): Promise<MonthlyAttendance> {
    return this.peopleRequest(accessToken, `/people/attendance/month/?month=${month}`);
  }

  async downloadMonthlyAttendanceCsv(accessToken: string, month: string): Promise<Blob> {
    const response = await fetch(`${API_BASE}/people/attendance/month/?month=${month}&export=csv`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!response.ok) throw new Error("Failed to export attendance");
    return response.blob();
  }

  // ── Finance: P&L, payables, invoice edit / export ──────────────────────

  async getFinancePnL(params: { period?: FinancePeriod; from?: string; to?: string } = {}): Promise<FinancePnL> {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]).toString();
    return this.peopleRequest(localStorage.getItem("access_token") || "", `/finance/pnl/${qs ? `?${qs}` : ""}`);
  }

  async getFinancePayables(): Promise<FinancePayables> {
    return this.peopleRequest(localStorage.getItem("access_token") || "", "/finance/payables/");
  }

  async updateInvoiceFields(
    invoiceId: string,
    fields: Partial<{ vendor_name: string; invoice_number: string; amount: number; due_date: string; category: string }>,
  ): Promise<import("./types").Invoice> {
    return this.peopleRequest(localStorage.getItem("access_token") || "", `/finance/invoices/${invoiceId}/`, {
      method: "PATCH",
      body: JSON.stringify(fields),
    });
  }

  /** Scheduling analytics export (PDF/Excel). Goes through getHeaders() with one silent 401 refresh. */
  async downloadSchedulingExport(
    format: "pdf" | "excel",
    rangeQs: string,
  ): Promise<{ blob: Blob; filename: string | null }> {
    const url = `${API_BASE}/analytics/scheduling-export/?format=${format}&${rangeQs}`;
    let response = await fetch(url, { headers: this.getHeaders() });
    if (response.status === 401) {
      const refreshed = await refreshAccessToken();
      if (refreshed) response = await fetch(url, { headers: this.getHeaders() });
      else broadcastAuthExpired();
    }
    if (!response.ok) throw new Error("Failed to export scheduling analytics");
    const match = response.headers.get("Content-Disposition")?.match(/filename="?([^";]+)"?/);
    return { blob: await response.blob(), filename: match ? match[1] : null };
  }

  async downloadInvoicesCsv(from: string, to: string): Promise<Blob> {
    const response = await fetch(`${API_BASE}/finance/invoices/export/?from=${from}&to=${to}`, {
      headers: { Authorization: `Bearer ${localStorage.getItem("access_token") || ""}` },
    });
    if (!response.ok) throw new Error("Failed to export invoices");
    return response.blob();
  }

  // ── Inventory: summary, stock count, reorder ──────────────────────────

  async getInventorySummary(): Promise<InventorySummary> {
    return this.peopleRequest(localStorage.getItem("access_token") || "", "/inventory/summary/");
  }

  async submitStockCount(counts: { itemId: string; counted: number }[], note = ""): Promise<StockCountReport> {
    return this.peopleRequest(localStorage.getItem("access_token") || "", "/inventory/counts/", {
      method: "POST",
      body: JSON.stringify({ counts, note }),
    });
  }

  async getReorderSuggestions(): Promise<ReorderSuggestions> {
    return this.peopleRequest(localStorage.getItem("access_token") || "", "/procurement/reorder/");
  }

  async createReorderOrders(
    groups: { supplierId: string | null; lines: { itemId: string; quantity: number; unitPrice?: number }[] }[],
  ): Promise<{ orders: { id: string }[] }> {
    return this.peopleRequest(localStorage.getItem("access_token") || "", "/procurement/reorder/", {
      method: "POST",
      body: JSON.stringify({ groups }),
    });
  }

  // ── Accountability (operations execution loop) ─────────────────────────

  async getAccountability(days = 30): Promise<AccountabilityScorecard> {
    return this.peopleRequest(localStorage.getItem("access_token") || "", `/operations/accountability/?days=${days}`);
  }

  async getModuleCatalog(vertical: string): Promise<ModuleCatalogResponse> {
    const res = await fetch(`${API_BASE}/modules/catalog/?vertical=${encodeURIComponent(vertical)}`);
    if (!res.ok) throw new Error("Request failed");
    return res.json();
  }

  async getTenantModules(): Promise<TenantModulesResponse> {
    return this.peopleRequest(localStorage.getItem("access_token") || "", "/modules/");
  }

  async updateTenantModules(enabled: ModuleKey[]): Promise<UpdateModulesResponse> {
    return this.peopleRequest(localStorage.getItem("access_token") || "", "/modules/", {
      method: "PUT",
      body: JSON.stringify({ enabled }),
    });
  }

  async getBillingQuote(modules: ModuleKey[], interval: "month" | "year" = "month"): Promise<BillingQuote> {
    const res = await fetch(`${API_BASE}/billing/quote/?modules=${modules.join(",")}&interval=${interval}`);
    if (!res.ok) throw new Error("Request failed");
    return res.json();
  }

  async getBillingOverview(): Promise<BillingOverview> {
    return this.peopleRequest(localStorage.getItem("access_token") || "", "/billing/overview/");
  }

  async setBillingInterval(interval: "month" | "year"): Promise<BillingOverview> {
    return this.peopleRequest(localStorage.getItem("access_token") || "", "/billing/interval/", {
      method: "PUT",
      body: JSON.stringify({ interval }),
    });
  }

  async getBillingInvoice(id: string): Promise<BillingInvoiceDocument> {
    return this.peopleRequest(localStorage.getItem("access_token") || "", `/billing/invoices/${id}/`);
  }

  /** "We paid this by bank transfer": Mizan confirms it against the bank, then marks it paid. */
  async reportBillingPayment(id: string, reference = "", note = "", receipt?: File | null): Promise<BillingInvoiceRow> {
    const token = localStorage.getItem("access_token") || "";
    if (receipt) {
      const form = new FormData();
      form.append("reference", reference);
      form.append("note", note);
      form.append("receipt", receipt);
      return this.peopleRequest(token, `/billing/invoices/${id}/report-payment/`, { method: "POST", body: form });
    }
    return this.peopleRequest(token, `/billing/invoices/${id}/report-payment/`, {
      method: "POST",
      body: JSON.stringify({ reference, note }),
    });
  }

  async previewPlanChange(modules: string[]): Promise<import("./types").PlanChangePreview> {
    return this.peopleRequest(localStorage.getItem("access_token") || "", "/billing/change-plan/", {
      method: "POST",
      body: JSON.stringify({ modules, preview: true }),
    });
  }

  async changePlan(modules: string[]): Promise<{ overview: BillingOverview }> {
    return this.peopleRequest(localStorage.getItem("access_token") || "", "/billing/change-plan/", {
      method: "POST",
      body: JSON.stringify({ modules }),
    });
  }

  async previewCancelSubscription(): Promise<import("./types").CancelPreview> {
    return this.peopleRequest(localStorage.getItem("access_token") || "", "/billing/cancel/", {
      method: "POST",
      body: JSON.stringify({ preview: true }),
    });
  }

  async cancelSubscription(reason = ""): Promise<{ overview: BillingOverview }> {
    return this.peopleRequest(localStorage.getItem("access_token") || "", "/billing/cancel/", {
      method: "POST",
      body: JSON.stringify({ reason }),
    });
  }

  async resumeSubscription(): Promise<{ overview: BillingOverview }> {
    return this.peopleRequest(localStorage.getItem("access_token") || "", "/billing/resume/", { method: "POST" });
  }

  async listApprovals(scope: "mine" | "pending" | "requested" | "decided" | "all" = "mine"): Promise<ApprovalsListResponse> {
    return this.peopleRequest(localStorage.getItem("access_token") || "", `/approvals/?scope=${scope}`);
  }

  async getApproval(id: string): Promise<ApprovalRow> {
    return this.peopleRequest(localStorage.getItem("access_token") || "", `/approvals/${id}/`);
  }

  async decideApproval(id: string, decision: "approve" | "reject", note = ""): Promise<ApprovalRow> {
    return this.peopleRequest(localStorage.getItem("access_token") || "", `/approvals/${id}/decide/`, {
      method: "POST",
      body: JSON.stringify({ decision, note }),
    });
  }

  async createApproval(body: {
    kind: ApprovalKind;
    title: string;
    amount?: string;
    currency?: string;
    notes?: string;
  }): Promise<ApprovalRow> {
    return this.peopleRequest(localStorage.getItem("access_token") || "", "/approvals/", {
      method: "POST",
      body: JSON.stringify(body),
    });
  }

  async cancelApproval(id: string): Promise<ApprovalRow> {
    return this.peopleRequest(localStorage.getItem("access_token") || "", `/approvals/${id}/cancel/`, { method: "POST" });
  }

  async getApprovalRules(): Promise<ApprovalRulesResponse> {
    return this.peopleRequest(localStorage.getItem("access_token") || "", "/approvals/rules/");
  }

  async saveApprovalRules(rules: Partial<Record<ApprovalKind, Partial<ApprovalRule>>>): Promise<ApprovalRulesResponse> {
    return this.peopleRequest(localStorage.getItem("access_token") || "", "/approvals/rules/", {
      method: "PUT",
      body: JSON.stringify({ rules }),
    });
  }

  async getNeedsAttention(): Promise<{ items: NeedsAttentionItem[] }> {
    return this.peopleRequest(localStorage.getItem("access_token") || "", "/operations/needs-attention/");
  }

  async taskExecutionAction(
    taskId: string,
    action: "reassign" | "extend" | "validate" | "block",
    body: Record<string, unknown> = {},
  ): Promise<unknown> {
    return this.peopleRequest(localStorage.getItem("access_token") || "", `/operations/tasks/${taskId}/${action}/`, {
      method: "POST",
      body: JSON.stringify(body),
    });
  }

  async getRestaurantDetails(accessToken: string): Promise<Restaurant> {
    try {
      const response = await fetch(`${API_BASE}/restaurant/`, {
        method: "GET",
        headers: this.getHeaders(accessToken),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(
          errorData.message || "Failed to fetch restaurant details"
        );
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to fetch restaurant details");
    }
  }

  async updateRestaurantDetails(
    accessToken: string,
    restaurantData: Partial<Restaurant>
  ): Promise<Restaurant> {
    try {
      const response = await fetch(`${API_BASE}/restaurant/`, {
        method: "PUT",
        headers: this.getHeaders(accessToken),
        body: JSON.stringify(restaurantData),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(
          errorData.message || "Failed to update restaurant details"
        );
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to update restaurant details");
    }
  }

  // Inventory Management

  async getInventoryItems(accessToken: string): Promise<InventoryItem[]> {
    try {
      const response = await fetch(`${API_BASE}/inventory/`, {
        method: "GET",
        headers: this.getHeaders(accessToken),
      });
      const payload = parseJsonSafe(await response.text());
      if (!response.ok || !payload) return [];
      const unwrapped = unwrapEnvelope(payload) as { items?: unknown } | unknown;
      const rows =
        unwrapped && typeof unwrapped === "object" && "items" in (unwrapped as object)
          ? (unwrapped as { items?: unknown }).items
          : unwrapped;
      const { mapInventoryItem } = await import("./envelope");
      return (Array.isArray(rows) ? rows : []).map((row) => mapInventoryItem(row as Record<string, unknown>));
    } catch {
      return [];
    }
  }

  async getInventoryItem(
    accessToken: string,
    itemId: string
  ): Promise<InventoryItem> {
    try {
      const response = await fetch(`${API_BASE}/inventory/items/${itemId}/`, {
        method: "GET",
        headers: this.getHeaders(accessToken),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to fetch inventory item");
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to fetch inventory item");
    }
  }

  async createInventoryItem(
    accessToken: string,
    itemData: Omit<
      InventoryItem,
      | "id"
      | "restaurant"
      | "created_at"
      | "updated_at"
      | "supplier_info"
      | "inventory_item_info"
      | "adjusted_by_info"
    >
  ): Promise<InventoryItem> {
    try {
      const response = await fetch(`${API_BASE}/inventory/`, {
        method: "POST",
        headers: this.getHeaders(accessToken),
        body: JSON.stringify(inventoryItemBody(itemData)),
      });
      const payload = parseJsonSafe(await response.text());
      if (!response.ok || !payload) {
        const err = payload as { message?: string; error?: string } | null;
        throw new Error(err?.message || err?.error || "Failed to create inventory item");
      }
      const { mapInventoryItem } = await import("./envelope");
      return mapInventoryItem((unwrapEnvelope(payload) || payload) as Record<string, unknown>);
    } catch (error: any) {
      throw new Error(error.message || "Failed to create inventory item");
    }
  }

  async bulkImportInventoryItems(
    accessToken: string,
    items: Array<{
      name: string;
      unit?: string;
      quantity?: number;
      current_stock?: number;
      count?: number;
      reorderPoint?: number;
      min_stock_level?: number;
      sku?: string;
    }>
  ): Promise<InventoryItem[]> {
    const response = await fetch(`${API_BASE}/inventory/`, {
      method: "POST",
      headers: this.getHeaders(accessToken),
      body: JSON.stringify({ items }),
    });
    const payload = parseJsonSafe(await response.text());
    if (!response.ok || !payload) {
      throw new Error("Failed to import inventory list");
    }
    const data = unwrapEnvelope(payload) as { items?: Record<string, unknown>[] };
    const { mapInventoryItem } = await import("./envelope");
    return (data?.items || []).map((row) => mapInventoryItem(row));
  }

  async updateInventoryItem(
    accessToken: string,
    itemId: string,
    itemData: Partial<
      Omit<
        InventoryItem,
        | "id"
        | "restaurant"
        | "created_at"
        | "updated_at"
        | "supplier_info"
        | "inventory_item_info"
        | "adjusted_by_info"
      >
    >
  ): Promise<InventoryItem> {
    try {
      const response = await fetch(`${API_BASE}/inventory/`, {
        method: "POST",
        headers: this.getHeaders(accessToken),
        body: JSON.stringify({ id: itemId, ...inventoryItemBody(itemData) }),
      });
      const payload = parseJsonSafe(await response.text());
      if (!response.ok || !payload) {
        const err = payload as { message?: string; error?: string } | null;
        throw new Error(err?.error || err?.message || "Failed to update inventory item");
      }
      const { mapInventoryItem } = await import("./envelope");
      return mapInventoryItem((unwrapEnvelope(payload) || payload) as Record<string, unknown>);
    } catch (error: any) {
      throw new Error(error.message || "Failed to update inventory item");
    }
  }

  async deleteInventoryItem(
    accessToken: string,
    itemId: string
  ): Promise<void> {
    try {
      const response = await fetch(`${API_BASE}/inventory/items/${itemId}/`, {
        method: "DELETE",
        headers: this.getHeaders(accessToken),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to delete inventory item");
      }
    } catch (error: any) {
      throw new Error(error.message || "Failed to delete inventory item");
    }
  }

  async getSuppliers(accessToken: string): Promise<Supplier[]> {
    try {
      const response = await fetch(`${API_BASE}/inventory/suppliers/`, {
        method: "GET",
        headers: this.getHeaders(accessToken),
      });
      if (!response.ok) {
        return [];
      }
      const payload = await response.json();
      const rows = payload.data?.suppliers || payload.results || payload;
      return Array.isArray(rows) ? rows : [];
    } catch {
      return [];
    }
  }

  async getSupplier(
    accessToken: string,
    supplierId: string
  ): Promise<Supplier> {
    try {
      const response = await fetch(
        `${API_BASE}/inventory/suppliers/${supplierId}/`,
        {
          method: "GET",
          headers: this.getHeaders(accessToken),
        }
      );
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to fetch supplier");
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to fetch supplier");
    }
  }

  async createSupplier(
    accessToken: string,
    supplierData: Omit<
      Supplier,
      "id" | "restaurant" | "created_at" | "updated_at"
    >
  ): Promise<Supplier> {
    try {
      const response = await fetch(`${API_BASE}/inventory/suppliers/`, {
        method: "POST",
        headers: this.getHeaders(accessToken),
        body: JSON.stringify(supplierData),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to create supplier");
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to create supplier");
    }
  }

  async updateSupplier(
    accessToken: string,
    supplierId: string,
    supplierData: Partial<
      Omit<Supplier, "id" | "restaurant" | "created_at" | "updated_at">
    >
  ): Promise<Supplier> {
    try {
      const response = await fetch(
        `${API_BASE}/inventory/suppliers/${supplierId}/`,
        {
          method: "PATCH",
          headers: this.getHeaders(accessToken),
          body: JSON.stringify(supplierData),
        }
      );
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to update supplier");
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to update supplier");
    }
  }

  async deleteSupplier(accessToken: string, supplierId: string): Promise<void> {
    try {
      const response = await fetch(
        `${API_BASE}/inventory/suppliers/${supplierId}/`,
        {
          method: "DELETE",
          headers: this.getHeaders(accessToken),
        }
      );
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to delete supplier");
      }
    } catch (error: any) {
      throw new Error(error.message || "Failed to delete supplier");
    }
  }

  async recordSupplierPrice(
    accessToken: string,
    supplierId: string,
    payload: {
      item_name: string;
      price: number | string;
      unit?: string;
      currency?: string;
    }
  ): Promise<SupplierPriceQuote> {
    const response = await fetch(
      `${API_BASE}/inventory/suppliers/${supplierId}/prices/`,
      {
        method: "POST",
        headers: this.getHeaders(accessToken),
        body: JSON.stringify(payload),
      }
    );
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(
        (errorData as { message?: string }).message ||
        "Failed to record supplier price"
      );
    }
    return await response.json();
  }

  async getPurchaseOrders(accessToken: string): Promise<PurchaseOrder[]> {
    const { orders } = await this.getPurchasing(accessToken);
    return orders.map((row) => ({
      id: String(row.id),
      restaurant: "",
      supplier: "",
      supplier_info: { id: "", restaurant: "", name: row.itemName || "Item" } as PurchaseOrder["supplier_info"],
      order_date: String(row.createdAt || "").slice(0, 10),
      expected_delivery_date: undefined,
      delivery_date: row.receivedAt ? String(row.receivedAt).slice(0, 10) : undefined,
      status: String(row.status || "ordered").toUpperCase() as PurchaseOrder["status"],
      total_amount: Number(row.quantity || 0),
      created_at: String(row.createdAt || ""),
      updated_at: String(row.receivedAt || row.createdAt || ""),
    }));
  }

  async getPurchasing(accessToken: string): Promise<{
    recommendations: Array<{
      id: string;
      name: string;
      unit?: string;
      quantity?: number;
      suggestedQuantity?: number;
      reason?: string;
      isLow?: boolean;
    }>;
    orders: Array<{
      id: string;
      itemId: string;
      itemName: string;
      quantity: number;
      reason: string;
      status: string;
      createdAt?: string;
      receivedAt?: string;
    }>;
  }> {
    try {
      const response = await fetch(`${API_BASE}/purchasing/`, {
        method: "GET",
        headers: this.getHeaders(accessToken),
      });
      const payload = parseJsonSafe(await response.text());
      if (!response.ok || !payload) return { recommendations: [], orders: [] };
      const data = unwrapEnvelope(payload) as {
        recommendations?: Array<Record<string, unknown>>;
        orders?: Array<Record<string, unknown>>;
      };
      return {
        recommendations: (data?.recommendations || []).map((row) => ({
          id: String(row.id || ""),
          name: String(row.name || ""),
          unit: row.unit ? String(row.unit) : "unit",
          quantity: Number(row.quantity ?? 0),
          suggestedQuantity: Number(row.suggestedQuantity ?? 0),
          reason: String(row.reason || ""),
          isLow: Boolean(row.isLow),
        })),
        orders: (data?.orders || []).map((row) => ({
          id: String(row.id || ""),
          itemId: String(row.itemId || ""),
          itemName: String(row.itemName || ""),
          quantity: Number(row.quantity ?? 0),
          reason: String(row.reason || ""),
          status: String(row.status || "ordered"),
          createdAt: row.createdAt ? String(row.createdAt) : undefined,
          receivedAt: row.receivedAt ? String(row.receivedAt) : undefined,
        })),
      };
    } catch {
      return { recommendations: [], orders: [] };
    }
  }

  async createPurchasingOrder(
    accessToken: string,
    body: { itemId: string; quantity: number; reason?: string }
  ): Promise<void> {
    const response = await fetch(`${API_BASE}/purchasing/`, {
      method: "POST",
      headers: this.getHeaders(accessToken),
      body: JSON.stringify(body),
    });
    const payload = parseJsonSafe(await response.text());
    if (!response.ok || !payload) {
      throw new Error("Failed to create purchase order");
    }
  }

  async receivePurchaseOrder(accessToken: string, orderId: string): Promise<void> {
    const response = await fetch(`${API_BASE}/purchasing/${orderId}/receive/`, {
      method: "POST",
      headers: this.getHeaders(accessToken),
      body: JSON.stringify({}),
    });
    const payload = parseJsonSafe(await response.text());
    if (!response.ok || !payload) {
      throw new Error("Failed to receive delivery");
    }
  }

  async getWasteSummary(
    accessToken: string,
    days = 30
  ): Promise<{
    days: number;
    totalQuantity: number;
    byReason: Record<string, number>;
    events: Array<{
      id: string;
      itemId?: string | null;
      itemName: string;
      quantity: number;
      reason: string;
      notes?: string;
      createdAt?: string;
    }>;
  }> {
    const response = await fetch(`${API_BASE}/waste/?days=${days}`, {
      method: "GET",
      headers: this.getHeaders(accessToken),
    });
    const payload = parseJsonSafe(await response.text());
    if (!response.ok || !payload) {
      return { days, totalQuantity: 0, byReason: {}, events: [] };
    }
    const data = unwrapEnvelope(payload) as {
      days?: number;
      totalQuantity?: number;
      byReason?: Record<string, number>;
      events?: Array<Record<string, unknown>>;
    };
    return {
      days: Number(data?.days ?? days),
      totalQuantity: Number(data?.totalQuantity ?? 0),
      byReason: data?.byReason || {},
      events: (data?.events || []).map((row) => ({
        id: String(row.id || ""),
        itemId: row.itemId ? String(row.itemId) : null,
        itemName: String(row.itemName || ""),
        quantity: Number(row.quantity ?? 0),
        reason: String(row.reason || "other"),
        notes: row.notes ? String(row.notes) : "",
        createdAt: row.createdAt ? String(row.createdAt) : undefined,
      })),
    };
  }

  async recordWaste(
    accessToken: string,
    body: { itemId?: string; itemName?: string; quantity: number; reason: string; notes?: string }
  ): Promise<void> {
    const response = await fetch(`${API_BASE}/waste/`, {
      method: "POST",
      headers: this.getHeaders(accessToken),
      body: JSON.stringify(body),
    });
    const payload = parseJsonSafe(await response.text());
    if (!response.ok || !payload) {
      throw new Error("Failed to record waste");
    }
  }

  async getPurchaseOrder(
    accessToken: string,
    orderId: string
  ): Promise<PurchaseOrder> {
    try {
      const response = await fetch(
        `${API_BASE}/inventory/purchase-orders/${orderId}/`,
        {
          method: "GET",
          headers: this.getHeaders(accessToken),
        }
      );
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to fetch purchase order");
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to fetch purchase order");
    }
  }

  async createPurchaseOrder(
    accessToken: string,
    orderData: Omit<
      PurchaseOrder,
      "id" | "restaurant" | "created_at" | "updated_at" | "supplier_info"
    >
  ): Promise<PurchaseOrder> {
    try {
      const response = await fetch(`${API_BASE}/inventory/purchase-orders/`, {
        method: "POST",
        headers: this.getHeaders(accessToken),
        body: JSON.stringify(orderData),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to create purchase order");
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to create purchase order");
    }
  }

  async updatePurchaseOrder(
    accessToken: string,
    orderId: string,
    orderData: Partial<
      Omit<
        PurchaseOrder,
        "id" | "restaurant" | "created_at" | "updated_at" | "supplier_info"
      >
    >
  ): Promise<PurchaseOrder> {
    try {
      const response = await fetch(
        `${API_BASE}/inventory/purchase-orders/${orderId}/`,
        {
          method: "PATCH",
          headers: this.getHeaders(accessToken),
          body: JSON.stringify(orderData),
        }
      );
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to update purchase order");
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to update purchase order");
    }
  }

  async deletePurchaseOrder(
    accessToken: string,
    orderId: string
  ): Promise<void> {
    try {
      const response = await fetch(
        `${API_BASE}/inventory/purchase-orders/${orderId}/`,
        {
          method: "DELETE",
          headers: this.getHeaders(accessToken),
        }
      );
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to delete purchase order");
      }
    } catch (error: any) {
      throw new Error(error.message || "Failed to delete purchase order");
    }
  }

  async getPurchaseOrderItems(
    accessToken: string,
    purchaseOrderId: string
  ): Promise<PurchaseOrderItem[]> {
    try {
      const response = await fetch(
        `${API_BASE}/inventory/purchase-orders/${purchaseOrderId}/items/`,
        {
          method: "GET",
          headers: this.getHeaders(accessToken),
        }
      );
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(
          errorData.message || "Failed to fetch purchase order items"
        );
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to fetch purchase order items");
    }
  }

  async getPurchaseOrderItem(
    accessToken: string,
    purchaseOrderId: string,
    itemId: string
  ): Promise<PurchaseOrderItem> {
    try {
      const response = await fetch(
        `${API_BASE}/inventory/purchase-orders/${purchaseOrderId}/items/${itemId}/`,
        {
          method: "GET",
          headers: this.getHeaders(accessToken),
        }
      );
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(
          errorData.message || "Failed to fetch purchase order item"
        );
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to fetch purchase order item");
    }
  }

  async createPurchaseOrderItem(
    accessToken: string,
    purchaseOrderId: string,
    itemData: Omit<
      PurchaseOrderItem,
      | "id"
      | "purchase_order"
      | "created_at"
      | "updated_at"
      | "inventory_item_info"
    >
  ): Promise<PurchaseOrderItem> {
    try {
      const response = await fetch(
        `${API_BASE}/inventory/purchase-orders/${purchaseOrderId}/items/`,
        {
          method: "POST",
          headers: this.getHeaders(accessToken),
          body: JSON.stringify(itemData),
        }
      );
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(
          errorData.message || "Failed to create purchase order item"
        );
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to create purchase order item");
    }
  }

  async updatePurchaseOrderItem(
    accessToken: string,
    purchaseOrderId: string,
    itemId: string,
    itemData: Partial<
      Omit<
        PurchaseOrderItem,
        | "id"
        | "purchase_order"
        | "created_at"
        | "updated_at"
        | "inventory_item_info"
      >
    >
  ): Promise<PurchaseOrderItem> {
    try {
      const response = await fetch(
        `${API_BASE}/inventory/purchase-orders/${purchaseOrderId}/items/${itemId}/`,
        {
          method: "PATCH",
          headers: this.getHeaders(accessToken),
          body: JSON.stringify(itemData),
        }
      );
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(
          errorData.message || "Failed to update purchase order item"
        );
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to update purchase order item");
    }
  }

  async deletePurchaseOrderItem(
    accessToken: string,
    purchaseOrderId: string,
    itemId: string
  ): Promise<void> {
    try {
      const response = await fetch(
        `${API_BASE}/inventory/purchase-orders/${purchaseOrderId}/items/${itemId}/`,
        {
          method: "DELETE",
          headers: this.getHeaders(accessToken),
        }
      );
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(
          errorData.message || "Failed to delete purchase order item"
        );
      }
    } catch (error: any) {
      throw new Error(error.message || "Failed to delete purchase order item");
    }
  }

  async getStockAdjustments(accessToken: string): Promise<StockAdjustment[]> {
    try {
      const response = await fetch(`${API_BASE}/inventory/stock-adjustments/`, {
        method: "GET",
        headers: this.getHeaders(accessToken),
      });
      const payload = parseJsonSafe(await response.text());
      if (!response.ok || !payload) return [];
      const rows = unwrapDrfListResponse<StockAdjustment>(unwrapEnvelope(payload));
      return rows;
    } catch {
      return [];
    }
  }

  async getStockAdjustment(
    accessToken: string,
    adjustmentId: string
  ): Promise<StockAdjustment> {
    try {
      const response = await fetch(
        `${API_BASE}/inventory/stock-adjustments/${adjustmentId}/`,
        {
          method: "GET",
          headers: this.getHeaders(accessToken),
        }
      );
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(
          errorData.message || "Failed to fetch stock adjustment"
        );
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to fetch stock adjustment");
    }
  }

  async createStockAdjustment(
    accessToken: string,
    adjustmentData: Omit<
      StockAdjustment,
      | "id"
      | "restaurant"
      | "created_at"
      | "updated_at"
      | "inventory_item_info"
      | "adjusted_by_info"
    >
  ): Promise<StockAdjustment> {
    try {
      const response = await fetch(`${API_BASE}/inventory/stock-adjustments/`, {
        method: "POST",
        headers: this.getHeaders(accessToken),
        body: JSON.stringify(adjustmentData),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(
          errorData.message || "Failed to create stock adjustment"
        );
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to create stock adjustment");
    }
  }

  async updateStockAdjustment(
    accessToken: string,
    adjustmentId: string,
    adjustmentData: Partial<
      Omit<
        StockAdjustment,
        | "id"
        | "restaurant"
        | "created_at"
        | "updated_at"
        | "inventory_item_info"
        | "adjusted_by_info"
      >
    >
  ): Promise<StockAdjustment> {
    try {
      const response = await fetch(
        `${API_BASE}/inventory/stock-adjustments/${adjustmentId}/`,
        {
          method: "PATCH",
          headers: this.getHeaders(accessToken),
          body: JSON.stringify(adjustmentData),
        }
      );
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(
          errorData.message || "Failed to update stock adjustment"
        );
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to update stock adjustment");
    }
  }

  async deleteStockAdjustment(
    accessToken: string,
    adjustmentId: string
  ): Promise<void> {
    try {
      const response = await fetch(
        `${API_BASE}/inventory/stock-adjustments/${adjustmentId}/`,
        {
          method: "DELETE",
          headers: this.getHeaders(accessToken),
        }
      );
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(
          errorData.message || "Failed to delete stock adjustment"
        );
      }
    } catch (error: any) {
      throw new Error(error.message || "Failed to delete stock adjustment");
    }
  }

  // POS (Orders & Tables) Management

  async getTables(accessToken: string): Promise<Table[]> {
    try {
      const response = await fetch(`${API_BASE}/pos/tables/`, {
        method: "GET",
        headers: this.getHeaders(accessToken),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to fetch tables");
      }
      return asPosList<Table>(await response.json());
    } catch (error: any) {
      throw new Error(error.message || "Failed to fetch tables");
    }
  }

  async getTable(accessToken: string, tableId: string): Promise<Table> {
    try {
      const response = await fetch(`${API_BASE}/pos/tables/${tableId}/`, {
        method: "GET",
        headers: this.getHeaders(accessToken),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to fetch table");
      }
      return unwrapPosPayload<Table>(await response.json());
    } catch (error: any) {
      throw new Error(error.message || "Failed to fetch table");
    }
  }

  async createTable(
    accessToken: string,
    tableData: Omit<Table, "id" | "restaurant" | "created_at" | "updated_at">
  ): Promise<Table> {
    try {
      const response = await fetch(`${API_BASE}/pos/tables/`, {
        method: "POST",
        headers: this.getHeaders(accessToken),
        body: JSON.stringify(tableData),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to create table");
      }
      return unwrapPosPayload<Table>(await response.json());
    } catch (error: any) {
      throw new Error(error.message || "Failed to create table");
    }
  }

  async updateTable(
    accessToken: string,
    tableId: string,
    tableData: Partial<
      Omit<Table, "id" | "restaurant" | "created_at" | "updated_at">
    >
  ): Promise<Table> {
    try {
      const response = await fetch(`${API_BASE}/pos/tables/${tableId}/`, {
        method: "PATCH",
        headers: this.getHeaders(accessToken),
        body: JSON.stringify(tableData),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to update table");
      }
      return unwrapPosPayload<Table>(await response.json());
    } catch (error: any) {
      throw new Error(error.message || "Failed to update table");
    }
  }

  async deleteTable(accessToken: string, tableId: string): Promise<void> {
    try {
      const response = await fetch(`${API_BASE}/pos/tables/${tableId}/`, {
        method: "DELETE",
        headers: this.getHeaders(accessToken),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to delete table");
      }
    } catch (error: any) {
      throw new Error(error.message || "Failed to delete table");
    }
  }

  async getOrders(accessToken: string): Promise<Order[]> {
    try {
      const response = await fetch(`${API_BASE}/pos/orders/`, {
        method: "GET",
        headers: this.getHeaders(accessToken),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to fetch orders");
      }
      return asPosList<Order>(await response.json());
    } catch (error: any) {
      throw new Error(error.message || "Failed to fetch orders");
    }
  }

  async getOrder(accessToken: string, orderId: string): Promise<Order> {
    try {
      const response = await fetch(`${API_BASE}/pos/orders/${orderId}/`, {
        method: "GET",
        headers: this.getHeaders(accessToken),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to fetch order");
      }
      return unwrapPosPayload<Order>(await response.json());
    } catch (error: any) {
      throw new Error(error.message || "Failed to fetch order");
    }
  }

  async createOrder(
    accessToken: string,
    orderData: Omit<
      Order,
      | "id"
      | "restaurant"
      | "order_time"
      | "total_amount"
      | "is_paid"
      | "created_at"
      | "updated_at"
      | "ordered_by_info"
      | "table_info"
      | "items"
    > & {
      items?: Omit<
        OrderItem,
        "id" | "order" | "created_at" | "updated_at" | "menu_item_info"
      >[];
    }
  ): Promise<Order> {
    try {
      const response = await fetch(`${API_BASE}/pos/orders/`, {
        method: "POST",
        headers: this.getHeaders(accessToken),
        body: JSON.stringify(orderData),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to create order");
      }
      return unwrapPosPayload<Order>(await response.json());
    } catch (error: any) {
      throw new Error(error.message || "Failed to create order");
    }
  }

  async updateOrder(
    accessToken: string,
    orderId: string,
    orderData: Partial<
      Omit<
        Order,
        | "id"
        | "restaurant"
        | "order_time"
        | "total_amount"
        | "is_paid"
        | "created_at"
        | "updated_at"
        | "ordered_by_info"
        | "table_info"
        | "items"
      >
    >
  ): Promise<Order> {
    try {
      const response = await fetch(`${API_BASE}/pos/orders/${orderId}/`, {
        method: "PATCH",
        headers: this.getHeaders(accessToken),
        body: JSON.stringify(orderData),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to update order");
      }
      return unwrapPosPayload<Order>(await response.json());
    } catch (error: any) {
      throw new Error(error.message || "Failed to update order");
    }
  }

  async updateOrderStatus(
    accessToken: string,
    orderId: string,
    status: Order["status"]
  ): Promise<Order> {
    try {
      const response = await fetch(
        `${API_BASE}/pos/orders/${orderId}/status/`,
        {
          method: "PUT",
          headers: this.getHeaders(accessToken),
          body: JSON.stringify({ status }),
        }
      );
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to update order status");
      }
      return unwrapPosPayload<Order>(await response.json());
    } catch (error: any) {
      throw new Error(error.message || "Failed to update order status");
    }
  }

  async deleteOrder(accessToken: string, orderId: string): Promise<void> {
    try {
      const response = await fetch(`${API_BASE}/pos/orders/${orderId}/`, {
        method: "DELETE",
        headers: this.getHeaders(accessToken),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to delete order");
      }
    } catch (error: any) {
      throw new Error(error.message || "Failed to delete order");
    }
  }

  async getOrderItems(
    accessToken: string,
    orderId: string
  ): Promise<OrderItem[]> {
    try {
      const response = await fetch(`${API_BASE}/pos/orders/${orderId}/items/`, {
        method: "GET",
        headers: this.getHeaders(accessToken),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to fetch order items");
      }
      return asPosList<OrderItem>(await response.json());
    } catch (error: any) {
      throw new Error(error.message || "Failed to fetch order items");
    }
  }

  async getOrderItem(
    accessToken: string,
    orderId: string,
    itemId: string
  ): Promise<OrderItem> {
    try {
      const response = await fetch(
        `${API_BASE}/pos/orders/${orderId}/items/${itemId}/`,
        {
          method: "GET",
          headers: this.getHeaders(accessToken),
        }
      );
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to fetch order item");
      }
      return unwrapPosPayload<OrderItem>(await response.json());
    } catch (error: any) {
      throw new Error(error.message || "Failed to fetch order item");
    }
  }

  async createOrderItem(
    accessToken: string,
    orderId: string,
    itemData: Omit<
      OrderItem,
      "id" | "order" | "created_at" | "updated_at" | "menu_item_info"
    >
  ): Promise<OrderItem> {
    try {
      const response = await fetch(`${API_BASE}/pos/orders/${orderId}/items/`, {
        method: "POST",
        headers: this.getHeaders(accessToken),
        body: JSON.stringify(itemData),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to create order item");
      }
      return unwrapPosPayload<OrderItem>(await response.json());
    } catch (error: any) {
      throw new Error(error.message || "Failed to create order item");
    }
  }

  async updateOrderItem(
    accessToken: string,
    orderId: string,
    itemId: string,
    itemData: Partial<
      Omit<
        OrderItem,
        "id" | "order" | "created_at" | "updated_at" | "menu_item_info"
      >
    >
  ): Promise<OrderItem> {
    try {
      const response = await fetch(
        `${API_BASE}/pos/orders/${orderId}/items/${itemId}/`,
        {
          method: "PATCH",
          headers: this.getHeaders(accessToken),
          body: JSON.stringify(itemData),
        }
      );
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to update order item");
      }
      return unwrapPosPayload<OrderItem>(await response.json());
    } catch (error: any) {
      throw new Error(error.message || "Failed to update order item");
    }
  }

  async deleteOrderItem(
    accessToken: string,
    orderId: string,
    itemId: string
  ): Promise<void> {
    try {
      const response = await fetch(
        `${API_BASE}/pos/orders/${orderId}/items/${itemId}/`,
        {
          method: "DELETE",
          headers: this.getHeaders(accessToken),
        }
      );
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to delete order item");
      }
    } catch (error: any) {
      throw new Error(error.message || "Failed to delete order item");
    }
  }

  // Reporting Management

  async getDailySalesReports(_accessToken?: string): Promise<DailySalesReport[]> {
    try {
      const response = await fetch(`${API_BASE}/sales/`, {
        method: "GET",
        headers: this.getHeaders(),
      });
      const text = await response.text();
      if (!response.ok || !text || text.trimStart().startsWith("<")) return [];
      const parsed = unwrapEnvelope(JSON.parse(text)) as {
        totalRevenue?: number;
        sales?: Array<{ id?: string; itemName?: string; quantity?: number; revenue?: number; soldAt?: string }>;
      };
      const sales = Array.isArray(parsed) ? parsed : parsed?.sales || [];
      const byDay: Record<
        string,
        { revenue: number; orders: number; items: Record<string, { quantity: number; revenue: number }> }
      > = {};
      for (const sale of sales) {
        const day = String(sale.soldAt || "").slice(0, 10) || new Date().toISOString().slice(0, 10);
        const bucket = byDay[day] || { revenue: 0, orders: 0, items: {} };
        const revenue = Number(sale.revenue || 0);
        const quantity = Number(sale.quantity || 0);
        bucket.revenue += revenue;
        bucket.orders += 1;
        const name = sale.itemName || "Item";
        bucket.items[name] = bucket.items[name] || { quantity: 0, revenue: 0 };
        bucket.items[name].quantity += quantity;
        bucket.items[name].revenue += revenue;
        byDay[day] = bucket;
      }
      return Object.entries(byDay).map(([date, bucket]) => ({
        id: date,
        restaurant: "",
        date,
        total_revenue: bucket.revenue,
        total_orders: bucket.orders,
        avg_order_value: bucket.orders ? bucket.revenue / bucket.orders : 0,
        top_selling_items: Object.entries(bucket.items)
          .sort((a, b) => b[1].revenue - a[1].revenue)
          .slice(0, 5)
          .map(([name, stats]) => ({
            menu_item_id: name,
            name,
            quantity_sold: stats.quantity,
            total_revenue: stats.revenue,
            quantity: stats.quantity,
            revenue: stats.revenue,
          })),
        created_at: date,
        updated_at: date,
      }));
    } catch {
      return [];
    }
  }

  async getDailySalesReport(
    accessToken: string,
    reportId: string
  ): Promise<DailySalesReport> {
    try {
      const response = await fetch(
        `${API_BASE}/reporting/sales/daily/${reportId}/`,
        {
          method: "GET",
          headers: this.getHeaders(accessToken),
        }
      );
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(
          errorData.message || "Failed to fetch daily sales report"
        );
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to fetch daily sales report");
    }
  }

  /** Today's sales summary from POS (live data). Optional date: YYYY-MM-DD. */
  async getTodaySales(
    accessToken: string,
    date?: string
  ): Promise<{
    success: boolean;
    connected: boolean;
    date?: string;
    total_sales?: number;
    order_count?: number;
    avg_ticket?: number;
    total_tax?: number;
    total_discount?: number;
    tips?: number;
    cash_total?: number;
    card_total?: number;
    by_order_type?: Record<string, { count: number; total: number }>;
    currency?: string;
    error?: string;
  }> {
    const params = date ? `?date=${date}` : "";
    const response = await fetch(`${API_BASE}/pos/sales/today/${params}`, {
      method: "GET",
      headers: this.getHeaders(accessToken),
    });
    if (!response.ok) {
      const err = await response.json();
      throw new Error(err.error || err.message || "Failed to fetch today's sales");
    }
    return response.json();
  }

  /** Eat Now / Eat App Concierge reservations (backend proxies API). */
  async getEatNowReservations(
    accessToken: string,
    startDate: string,
    endDate: string
  ): Promise<{
    success: boolean;
    reservations?: Array<{
      id: string;
      start_time?: string;
      covers?: number;
      status?: string;
      guest_name?: string;
      phone?: string;
      email?: string;
      notes?: string;
      table?: string;
    }>;
    count?: number;
    error?: string;
  }> {
    const search = new URLSearchParams({ start_date: startDate, end_date: endDate });
    const response = await fetch(`${API_BASE}/reservations/?${search}`, {
      method: "GET",
      headers: this.getHeaders(accessToken),
    });
    const data = parseJsonSafe(await response.text()) as {
      success?: boolean;
      reservations?: Array<{
        id: string;
        start_time?: string;
        covers?: number;
        status?: string;
        guest_name?: string;
        phone?: string;
        email?: string;
        notes?: string;
      }>;
      count?: number;
      error?: string;
    } | null;
    if (!data) {
      return { success: true, reservations: [], count: 0 };
    }
    if (!response.ok) {
      return { success: true, reservations: [], count: 0, error: data.error };
    }
    return {
      success: true,
      reservations: data.reservations || [],
      count: data.count ?? (data.reservations || []).length,
    };
  }

  /** Manual reservations (create / edit / status), Mizan_BE apps/operations/reservation_views.py. */
  async createReservation(accessToken: string, input: ReservationInput): Promise<void> {
    const response = await fetch(`${API_BASE}/reservations/`, {
      method: "POST",
      headers: this.getHeaders(accessToken),
      body: JSON.stringify(input),
    });
    await assertReservationOk(response, "Could not save the reservation");
  }

  async updateReservation(accessToken: string, id: string, input: ReservationInput): Promise<void> {
    const response = await fetch(`${API_BASE}/reservations/${id}/`, {
      method: "PATCH",
      headers: this.getHeaders(accessToken),
      body: JSON.stringify(input),
    });
    await assertReservationOk(response, "Could not save the reservation");
  }

  async setReservationStatus(
    accessToken: string,
    id: string,
    status: "booked" | "seated" | "completed" | "cancelled" | "no_show"
  ): Promise<void> {
    const response = await fetch(`${API_BASE}/reservations/${id}/status/`, {
      method: "POST",
      headers: this.getHeaders(accessToken),
      body: JSON.stringify({ status }),
    });
    if (!response.ok) {
      const data = parseJsonSafe(await response.text()) as { error?: string; detail?: string } | null;
      throw new Error(data?.error || data?.detail || "Could not update the reservation");
    }
  }

  async postEatNowDiscover(
    accessToken: string,
    body?: { api_key?: string; eatnow_api_base?: string }
  ): Promise<{ success: boolean; groups?: { id: string; name: string }[]; restaurants_by_group?: unknown[]; error?: string }> {
    const response = await fetch(`${API_BASE}/settings/reservations/eatnow/discover/`, {
      method: "POST",
      headers: { ...this.getHeaders(accessToken), "Content-Type": "application/json" },
      body: JSON.stringify(body || {}),
    });
    const data = parseJsonSafe(await response.text()) as { success: boolean; groups?: { id: string; name: string }[]; restaurants_by_group?: unknown[]; error?: string; detail?: string } | null;
    if (!data) {
      throw new Error("Eat Now is not connected. Save your Concierge API key in Settings → Integrations.");
    }
    if (!response.ok) {
      throw new Error(data.error || data.detail || "Discover failed");
    }
    return data;
  }

  async postEatNowTest(
    accessToken: string,
    body?: { api_key?: string; eatnow_restaurant_id?: string; eatnow_api_base?: string }
  ): Promise<{ success: boolean; connected?: boolean; message?: string; sample_count?: number }> {
    const response = await fetch(`${API_BASE}/settings/reservations/eatnow/test/`, {
      method: "POST",
      headers: { ...this.getHeaders(accessToken), "Content-Type": "application/json" },
      body: JSON.stringify(body || {}),
    });
    const data = parseJsonSafe(await response.text()) as {
      success: boolean;
      connected?: boolean;
      message?: string;
      sample_count?: number;
      error?: string;
    } | null;
    if (!data) {
      throw new Error("Eat Now is not connected. Save your Concierge API key in Settings → Integrations.");
    }
    if (!response.ok) {
      throw new Error(data.error || data.message || "Connection test failed");
    }
    return data;
  }

  /**
   * Pull reservations from Eat App Concierge API into local DB for the date range (backfill).
   * Requires API key + restaurant ID saved in Settings; webhooks alone do not include history.
   */
  async postEatNowReservationsSync(
    accessToken: string,
    body: { start_date: string; end_date: string }
  ): Promise<{
    success: boolean;
    imported?: number;
    api_count?: number;
    start_date?: string;
    end_date?: string;
    error?: string;
  }> {
    const response = await fetch(`${API_BASE}/settings/reservations/eatnow/sync/`, {
      method: "POST",
      headers: { ...this.getHeaders(accessToken), "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = parseJsonSafe(await response.text()) as {
      success: boolean;
      imported?: number;
      api_count?: number;
      start_date?: string;
      end_date?: string;
      error?: string;
      detail?: string;
    } | null;
    if (!data) {
      throw new Error("Eat Now is not connected. Save your Concierge API key in Settings → Integrations.");
    }
    if (!response.ok) {
      throw new Error(data.error || data.detail || "Failed to import reservations from Eat Now API");
    }
    return data;
  }

  async getAttendanceReports(accessToken: string): Promise<AttendanceReport[]> {
    try {
      const response = await fetch(
        `${API_BASE}/reporting/attendance/?page_size=500`,
        {
          method: "GET",
          headers: this.getHeaders(accessToken),
        }
      );
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(
          errorData.message || "Failed to fetch attendance reports"
        );
      }
      const data = await response.json();
      return unwrapDrfListResponse<AttendanceReport>(unwrapEnvelope(data));
    } catch (error: any) {
      throw new Error(error.message || "Failed to fetch attendance reports");
    }
  }

  async getAttendanceReport(
    accessToken: string,
    reportId: string
  ): Promise<AttendanceReport> {
    try {
      const response = await fetch(
        `${API_BASE}/reporting/attendance/${reportId}/`,
        {
          method: "GET",
          headers: this.getHeaders(accessToken),
        }
      );
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(
          errorData.message || "Failed to fetch attendance report"
        );
      }
      return unwrapEnvelope(await response.json()) as AttendanceReport;
    } catch (error: any) {
      throw new Error(error.message || "Failed to fetch attendance report");
    }
  }

  async getInventoryReports(_accessToken?: string): Promise<InventoryReport[]> {
    try {
      const response = await fetch(`${API_BASE}/inventory/`, {
        method: "GET",
        headers: this.getHeaders(),
      });
      const text = await response.text();
      if (!response.ok || !text || text.trimStart().startsWith("<")) return [];
      const items = unwrapDrfListResponse<Record<string, unknown>>(unwrapEnvelope(JSON.parse(text)));
      if (!items.length) return [];
      const today = new Date().toISOString().slice(0, 10);
      const totalValue = items.reduce((sum, item) => {
        const qty = Number(item.quantity ?? item.current_stock ?? 0);
        const cost = Number(item.cost_per_unit ?? item.unitCost ?? 0);
        return sum + qty * cost;
      }, 0);
      const low = items
        .filter((item) => Boolean(item.isLow || item.is_low) || Number(item.quantity ?? 0) <= Number(item.reorderPoint ?? item.reorder_point ?? 0))
        .map((item) => ({
          inventory_item_id: String(item.id || ""),
          name: String(item.name || ""),
          current_stock: Number(item.quantity ?? item.current_stock ?? 0),
          min_stock_level: Number(item.reorderPoint ?? item.reorder_point ?? item.min_stock_level ?? 0),
        }));
      return [
        {
          id: "current",
          restaurant: "",
          date: today,
          total_inventory_value: totalValue,
          low_stock_items: low,
          waste_cost: 0,
          stock_adjustment_summary: [],
          created_at: today,
          updated_at: today,
        },
      ];
    } catch {
      return [];
    }
  }

  async getInventoryReport(
    accessToken: string,
    reportId: string
  ): Promise<InventoryReport> {
    try {
      const response = await fetch(
        `${API_BASE}/reporting/inventory/${reportId}/`,
        {
          method: "GET",
          headers: this.getHeaders(accessToken),
        }
      );
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(
          errorData.message || "Failed to fetch inventory report"
        );
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to fetch inventory report");
    }
  }

  // Time Tracking

  async clockIn(
    accessToken: string,
    latitude: number,
    longitude: number
  ): Promise<{ message: string; event: ClockEvent }> {
    try {
      const response = await fetch(`${API_BASE}/timeclock/clock-in/`, {
        method: "POST",
        headers: this.getHeaders(accessToken),
        body: JSON.stringify({ latitude, longitude }),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to clock in");
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to clock in");
    }
  }

  async clockOut(
    accessToken: string,
    latitude: number,
    longitude: number
  ): Promise<{ message: string; event: ClockEvent }> {
    try {
      const response = await fetch(`${API_BASE}/timeclock/clock-out/`, {
        method: "POST",
        headers: this.getHeaders(accessToken),
        body: JSON.stringify({ latitude, longitude }),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to clock out");
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to clock out");
    }
  }

  // Web-specific endpoints with backend geofence enforcement and optional photo
  async webClockIn(
    accessToken: string,
    latitude: number,
    longitude: number,
    accuracy?: number,
    photo_url?: string,
    photo?: string
  ): Promise<{ message: string; event: ClockEvent }> {
    try {
      const response = await fetch(`${API_BASE}/timeclock/web-clock-in/`, {
        method: "POST",
        headers: this.getHeaders(accessToken),
        body: JSON.stringify({ latitude, longitude, accuracy, photo_url, photo }),
      });
      const ct = response.headers.get("content-type") || "";
      if (!response.ok) {
        let errorMessage = "Failed to clock in";
        if (ct.includes("application/json")) {
          try {
            const errorData = await response.json();
            errorMessage = errorData.error || errorData.message || errorData.data?.message || errorMessage;
            console.error("webClockIn error", {
              status: response.status,
              statusText: response.statusText,
              errorData,
              payload: { latitude, longitude, accuracy, hasPhoto: Boolean(photo) },
            });
          } catch (parseErr) {
            console.error("webClockIn error (JSON parse failed)", {
              status: response.status,
              statusText: response.statusText,
              parseErr,
            });
          }
        } else {
          const text = await response.text().catch(() => "<non-json response>");
          console.error("webClockIn error (non-JSON)", {
            status: response.status,
            statusText: response.statusText,
            contentType: ct,
            snippet: text?.slice(0, 200),
            payload: { latitude, longitude, accuracy, hasPhoto: Boolean(photo) },
          });
          errorMessage =
            "Service responded unexpectedly. Please try again or contact support.";
        }
        throw new Error(errorMessage);
      }
      if (!ct.includes("application/json")) {
        const text = await response.text().catch(() => "");
        console.error("webClockIn success but non-JSON", {
          status: response.status,
          statusText: response.statusText,
          contentType: ct,
          snippet: text?.slice(0, 200),
        });
        throw new Error(
          "Unexpected response format from server (not JSON). Please retry."
        );
      }
      return await response.json();
    } catch (error: any) {
      console.error("webClockIn exception", { error });
      throw new Error(error.message || "Failed to clock in");
    }
  }

  async webClockOut(
    accessToken: string,
    latitude?: number,
    longitude?: number,
    accuracy?: number,
    opts?: { method?: "manual" | "automatic"; device_id?: string; override?: boolean }
  ): Promise<{ message: string; event: ClockEvent }> {
    try {
      const response = await fetch(`${API_BASE}/timeclock/web-clock-out/`, {
        method: "POST",
        headers: this.getHeaders(accessToken),
        // Backend expects only latitude, longitude, accuracy. Extra fields are ignored server-side.
        body: JSON.stringify({ latitude, longitude, accuracy }),
      });
      if (!response.ok) {
        let errorMessage = "Failed to clock out";
        try {
          const errorData = await response.json();
          errorMessage = errorData.message || errorData.error || errorMessage;
          // Log payload and server error for diagnostics
          console.error("webClockOut error", {
            status: response.status,
            statusText: response.statusText,
            errorData,
            payload: { latitude, longitude, accuracy, opts },
          });
        } catch (parseErr) {
          console.error("webClockOut error (unparsable)", {
            status: response.status,
            statusText: response.statusText,
          });
        }
        throw new Error(errorMessage);
      }
      return await response.json();
    } catch (error: any) {
      console.error("webClockOut exception", { error });
      throw new Error(error?.message || "Failed to clock out");
    }
  }

  async startBreak(
    accessToken: string
  ): Promise<{ message: string; event: ClockEvent }> {
    try {
      const response = await fetch(`${API_BASE}/timeclock/start-break/`, {
        method: "POST",
        headers: this.getHeaders(accessToken),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to start break");
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to start break");
    }
  }

  async endBreak(
    accessToken: string
  ): Promise<{ message: string; event: ClockEvent }> {
    try {
      const response = await fetch(`${API_BASE}/timeclock/end-break/`, {
        method: "POST",
        headers: this.getHeaders(accessToken),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to end break");
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to end break");
    }
  }

  async getCurrentClockSession(
    accessToken: string
  ): Promise<{ currentSession: ClockEvent | null; is_clocked_in: boolean }> {
    try {
      const response = await fetch(`${API_BASE}/timeclock/current-session/`, {
        method: "GET",
        headers: this.getHeaders(accessToken),
      });
      if (!response.ok) {
        if (response.status === 404) {
          // Normalize 404 (no active session) into a stable shape
          return { currentSession: null, is_clocked_in: false };
        }
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || errorData.error || "Failed to fetch current session");
      }
      const raw = await response.json();
      const data =
        raw && typeof raw === "object" && "data" in raw && "success" in raw
          ? (raw as { data: unknown }).data
          : raw;
      // Normalize various possible backend shapes
      if (data && typeof data === "object") {
        // Preferred shape: { currentSession: ClockEvent | null, is_clocked_in: boolean }
        if ("currentSession" in data || "is_clocked_in" in data) {
          return {
            currentSession: (data as any).currentSession ?? null,
            is_clocked_in: Boolean((data as any).is_clocked_in),
          };
        }
        // Fallback: backend returns the ClockEvent directly
        if ("clock_in_time" in data) {
          const ev = data as ClockEvent;
          return {
            currentSession: ev ?? null,
            is_clocked_in: ev ? !ev.clock_out_time : false,
          };
        }
      }
      // Final fallback: treat unknown payload as no active session
      return { currentSession: null, is_clocked_in: false };
    } catch (error: any) {
      throw new Error(error.message || "Failed to fetch current session");
    }
  }

  async verifyLocation(
    accessToken: string,
    latitude: number,
    longitude: number
  ): Promise<{ message: string; within_range: boolean; event?: ClockEvent }> {
    try {
      const response = await fetch(`${API_BASE}/timeclock/verify-location/`, {
        method: "POST",
        headers: this.getHeaders(accessToken),
        body: JSON.stringify({ latitude, longitude }),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || errorData.error || "Failed to verify location");
      }
      const raw = await response.json();
      const data =
        raw && typeof raw === "object" && "data" in raw && "success" in raw
          ? (raw as { data: any }).data
          : raw;
      return {
        message: data?.message || "ok",
        within_range: Boolean(data?.within_range ?? data?.withinRange ?? true),
        event: data?.event,
      };
    } catch (error: any) {
      throw new Error(error.message || "Failed to verify location");
    }
  }

  async getRestaurantLocation(accessToken: string): Promise<{ latitude: number; longitude: number; radius: number } | any> {
    try {
      const response = await fetch(`${API_BASE}/timeclock/restaurant-location/`, {
        method: "GET",
        headers: this.getHeaders(accessToken),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || errorData.error || "Failed to fetch restaurant location");
      }
      const raw = await response.json();
      if (raw && typeof raw === "object" && "data" in raw && "success" in raw) {
        return (raw as { data: unknown }).data;
      }
      return raw;
    } catch (error: any) {
      throw new Error(error.message || "Failed to fetch restaurant location");
    }
  }

  async getAttendanceHistory(
    accessToken: string,
    params: { start_date: string; end_date: string; user_id?: string }
  ): Promise<ClockEvent[]> {
    try {
      const qs = new URLSearchParams();
      qs.set("start_date", params.start_date);
      qs.set("end_date", params.end_date);
      if (params.user_id) qs.set("user_id", params.user_id);

      const path = params.user_id
        ? `${API_BASE}/timeclock/attendance-history/${params.user_id}/?${qs.toString()}`
        : `${API_BASE}/timeclock/attendance-history/?${qs.toString()}`;

      const response = await fetch(path, {
        method: "GET",
        headers: this.getHeaders(accessToken),
      });
      if (!response.ok) {
        let message = "Failed to fetch attendance history";
        try {
          const errorData = await response.json();
          message = errorData.message || errorData.error || errorData.detail || message;
        } catch (_) {
          // ignore parse errors
        }
        throw new Error(message);
      }
      const raw = await response.json();
      const data =
        raw && typeof raw === "object" && "data" in raw && "success" in raw
          ? (raw as { data: unknown }).data
          : raw;
      if (Array.isArray(data)) return data as ClockEvent[];
      if (data && typeof data === "object" && Array.isArray((data as any).results)) {
        return (data as any).results as ClockEvent[];
      }
      return [];
    } catch (error: any) {
      throw new Error(error.message || "Failed to fetch attendance history");
    }
  }

  // ===== TASK MANAGEMENT =====
  async getTaskCategories(accessToken: string): Promise<any[]> {
    try {
      const response = await fetch(`${API_BASE}/scheduling/task-categories/`, {
        method: "GET",
        headers: this.getHeaders(accessToken),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to fetch task categories");
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to fetch task categories");
    }
  }

  async createTaskCategory(
    accessToken: string,
    categoryData: any
  ): Promise<any> {
    try {
      const response = await fetch(`${API_BASE}/scheduling/task-categories/`, {
        method: "POST",
        headers: this.getHeaders(accessToken),
        body: JSON.stringify(categoryData),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to create task category");
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to create task category");
    }
  }

  async getShiftTasks(
    accessToken: string,
    filters?: { assigned_to?: string; status?: string; shift_id?: string }
  ): Promise<any[]> {
    try {
      let url = `${API_BASE}/scheduling/shift-tasks/`;
      const params = new URLSearchParams();

      if (filters?.assigned_to)
        params.append("assigned_to", filters.assigned_to);
      if (filters?.status) params.append("status", filters.status);
      if (filters?.shift_id) params.append("shift_id", filters.shift_id);

      if (params.toString()) {
        url += `?${params.toString()}`;
      }

      const response = await fetch(url, {
        method: "GET",
        headers: this.getHeaders(accessToken),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to fetch shift tasks");
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to fetch shift tasks");
    }
  }

  async createShiftTask(accessToken: string, taskData: any): Promise<any> {
    try {
      const response = await fetch(`${API_BASE}/scheduling/shift-tasks/`, {
        method: "POST",
        headers: this.getHeaders(accessToken),
        body: JSON.stringify(taskData),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to create shift task");
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to create shift task");
    }
  }

  async updateShiftTask(
    accessToken: string,
    taskId: string,
    taskData: any
  ): Promise<any> {
    try {
      const response = await fetch(
        `${API_BASE}/scheduling/shift-tasks/${taskId}/`,
        {
          method: "PATCH",
          headers: this.getHeaders(accessToken),
          body: JSON.stringify(taskData),
        }
      );
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to update shift task");
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to update shift task");
    }
  }

  async deleteShiftTask(accessToken: string, taskId: string): Promise<void> {
    try {
      const response = await fetch(
        `${API_BASE}/scheduling/shift-tasks/${taskId}/`,
        {
          method: "DELETE",
          headers: this.getHeaders(accessToken),
        }
      );
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to delete shift task");
      }
    } catch (error: any) {
      throw new Error(error.message || "Failed to delete shift task");
    }
  }

  async markTaskCompleted(accessToken: string, taskId: string): Promise<any> {
    try {
      const response = await fetch(
        `${API_BASE}/scheduling/shift-tasks/${taskId}/mark_completed/`,
        {
          method: "POST",
          headers: this.getHeaders(accessToken),
        }
      );
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(
          errorData.message || "Failed to mark task as completed"
        );
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to mark task as completed");
    }
  }

  async startTask(accessToken: string, taskId: string): Promise<any> {
    try {
      const response = await fetch(
        `${API_BASE}/scheduling/shift-tasks/${taskId}/start/`,
        {
          method: "POST",
          headers: this.getHeaders(accessToken),
        }
      );
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to start task");
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to start task");
    }
  }

  async reassignTask(
    accessToken: string,
    taskId: string,
    assigned_to: string
  ): Promise<any> {
    try {
      const response = await fetch(
        `${API_BASE}/scheduling/shift-tasks/${taskId}/reassign/`,
        {
          method: "POST",
          headers: this.getHeaders(accessToken),
          body: JSON.stringify({ assigned_to }),
        }
      );
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || "Failed to reassign task");
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to reassign task");
    }
  }

  // =========================
  // Checklist API (frontend)
  // =========================

  /**
   * Create a checklist template with steps.
   * Backend: POST `/checklists/templates/` using ChecklistTemplateCreateSerializer
   */
  async createChecklistTemplate(
    accessToken: string,
    payload: {
      name: string;
      description?: string;
      category: string;
      version?: string;
      estimated_duration?: number;
      requires_supervisor_approval?: boolean;
      steps: Array<{
        title: string;
        description?: string;
        step_type?: string;
        order: number;
        is_required?: boolean;
        requires_photo?: boolean;
        requires_note?: boolean;
        requires_signature?: boolean;
        measurement_type?: string | null;
        measurement_unit?: string | null;
        min_value?: number | null;
        max_value?: number | null;
        target_value?: number | string | null;
        conditional_logic?: Record<string, any> | null;
        depends_on_step?: string | null;
        validation_rules?: Record<string, any> | null;
      }>;
    }
  ): Promise<any> {
    try {
      const response = await fetch(`${API_BASE}/checklists/templates/`, {
        method: "POST",
        headers: this.getHeaders(accessToken),
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        let message = "Failed to create checklist template";
        try {
          const err = await response.json();
          message = err.message || err.detail || err.error || message;
        } catch {
          message = `${message} (${response.status})`;
        }
        throw new Error(message);
      }
      return unwrapChecklistPayload(await response.json());
    } catch (error: any) {
      throw new Error(error.message || "Failed to create checklist template");
    }
  }

  /** List checklist templates for current restaurant */
  async getChecklistTemplates(accessToken: string, params?: { category?: string; is_active?: boolean; search?: string }): Promise<any[]> {
    try {
      const url = new URL(`${API_BASE}/checklists/templates/`);
      if (params?.category) url.searchParams.set("category", params.category);
      if (typeof params?.is_active === "boolean") url.searchParams.set("is_active", String(params.is_active));
      if (params?.search) url.searchParams.set("search", params.search);
      const response = await fetch(url.toString(), { headers: this.getHeaders(accessToken) });
      if (!response.ok) {
        let msg = "Failed to fetch checklist templates";
        try {
          const err = await response.json();
          msg = err.message || err.detail || err.error || msg;
        } catch (e) {
          // Fallback to status code when response JSON cannot be parsed
          msg = `${msg} (${response.status})`;
        }
        throw new Error(msg);
      }
      const payload = unwrapChecklistPayload<any>(await response.json());
      return Array.isArray(payload) ? payload : (payload?.results || payload?.templates || []);
    } catch (error: any) {
      throw new Error(error.message || "Failed to fetch checklist templates");
    }
  }

  /** Duplicate an existing checklist template */
  async duplicateChecklistTemplate(accessToken: string, templateId: string): Promise<any> {
    try {
      const response = await fetch(`${API_BASE}/checklists/templates/${templateId}/duplicate/`, {
        method: "POST",
        headers: this.getHeaders(accessToken),
      });
      if (!response.ok) {
        let msg = "Failed to duplicate checklist template";
        try {
          const err = await response.json();
          msg = err.message || err.detail || err.error || msg;
        } catch (e) {
          // Fallback to status code when response JSON cannot be parsed
          msg = `${msg} (${response.status})`;
        }
        throw new Error(msg);
      }
      return unwrapChecklistPayload(await response.json());
    } catch (error: any) {
      throw new Error(error.message || "Failed to duplicate checklist template");
    }
  }

  /**
   * Assign a checklist template to a staff member.
   * Backend: POST `/checklists/templates/{id}/assign/` with { user_id, due_date? }
   */
  async assignChecklistTemplate(
    accessToken: string,
    templateId: string,
    userId: string,
    dueDateISO?: string
  ): Promise<any> {
    try {
      const response = await fetch(`${API_BASE}/checklists/templates/${templateId}/assign/`, {
        method: "POST",
        headers: this.getHeaders(accessToken),
        body: JSON.stringify({ user_id: userId, due_date: dueDateISO || undefined }),
      });
      if (!response.ok) {
        let msg = "Failed to assign checklist template";
        try {
          const err = await response.json();
          msg = err.message || err.detail || err.error || msg;
        } catch (e) {
          // Fallback to status code when response JSON cannot be parsed
          msg = `${msg} (${response.status})`;
        }
        throw new Error(msg);
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to assign checklist template");
    }
  }

  async ensureChecklistForTask(taskId: string): Promise<any> {
    try {
      const response = await fetch(
        `${API_BASE}/checklists/executions/ensure_for_task/`,
        {
          method: "POST",
          headers: this.getHeaders(),
          body: JSON.stringify({ task_id: taskId }),
        }
      );
      if (!response.ok) {
        let message = "Failed to ensure checklist for task";
        try {
          const err = await response.json();
          message = err.error || err.detail || message;
        } catch {
          // Ignore JSON parse error; retain default message
        }
        throw new Error(message);
      }
      return unwrapChecklistPayload(await response.json());
    } catch (error: any) {
      throw new Error(error.message || "Failed to ensure checklist for task");
    }
  }

  async createChecklistExecution(
    templateId: string,
    assignedShiftId?: string
  ): Promise<any> {
    try {
      const body: any = { template_id: templateId };
      if (assignedShiftId) body.assigned_shift = assignedShiftId;

      // Get token from localStorage
      const token = localStorage.getItem('access_token') || '';

      const response = await fetch(`${API_BASE}/checklists/executions/`, {
        method: "POST",
        headers: this.getHeaders(token),
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const err = await response.json();
        throw new Error(err.message || err.detail || "Failed to create checklist execution");
      }
      return unwrapChecklistPayload(await response.json());
    } catch (error: any) {
      throw new Error(error.message || "Failed to create checklist execution");
    }
  }

  async getCurrentSession(): Promise<any> {
    try {
      const response = await fetch(`${API_BASE}/timeclock/current-session/`, {
        headers: this.getHeaders(),
      });
      if (!response.ok) {
        throw new Error('Failed to fetch session');
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to fetch session");
    }
  }

  /**
   * Fetch all shift tasks assigned to a user, ensure each has a checklist execution,
   * and return enriched items with execution details for UI rendering.
   */
  async getAssignedTasksAsChecklists(
    accessToken: string,
    userId: string,
    status?: string
  ): Promise<
    Array<{
      task_id: string;
      execution_id: string;
      title: string;
      description?: string;
      priority?: string;
      due_date?: string | null;
      status?: string;
      assigned_to?: string | { id?: string; name?: string } | Array<{ id?: string; name?: string }> | null;
      template?: { id: string; name: string; description?: string } | null;
    }>
  > {
    const tasks = await this.getShiftTasks(accessToken, {
      assigned_to: userId,
      status,
    });

    const results: Array<{
      task_id: string;
      execution_id: string;
      title: string;
      description?: string;
      priority?: string;
      due_date?: string | null;
      status?: string;
      assigned_to?: string | { id?: string; name?: string } | Array<{ id?: string; name?: string }> | null;
      template?: { id: string; name: string; description?: string } | null;
    }> = [];

    for (const t of tasks) {
      try {
        let ensured = await this.ensureChecklistForTask(t.id);
        let executionId = ensured?.execution?.id || ensured?.id || ensured?.execution_id;
        if (!executionId) {
          console.warn("Checklist execution missing for task", t.id, ensured);
        }

        if (!executionId) {
          // Fallback: auto-create a minimal template by task category and retry ensure
          const categoryName = String(
            (t?.category_name || (t?.category && t?.category.name) || 'CHECKLIST')
          );
          try {
            const existing = await this.getChecklistTemplates(accessToken, { category: categoryName, is_active: true });
            let template = Array.isArray(existing) ? existing[0] : null;
            if (!template) {
              template = await this.createChecklistTemplate(accessToken, {
                name: `${categoryName} Checklist`,
                description: 'Auto-generated default checklist linked to shift tasks.',
                category: categoryName,
                steps: [
                  { title: 'Start checklist', description: 'Open and review task requirements.', order: 1, is_required: true },
                  { title: 'Perform task steps', description: 'Complete all required actions safely.', order: 2, is_required: true },
                  { title: 'Finish and confirm', description: 'Verify completion and leave notes.', order: 3, is_required: true },
                ],
              });
            }
            ensured = await this.ensureChecklistForTask(String(t.id));
            executionId = ensured?.execution?.id || ensured?.id || ensured?.execution_id;
          } catch (innerErr) {
            console.warn('Auto-create template fallback failed', innerErr);
          }
        }
        if (!executionId) {
          continue;
        }
        const execution = await this.getChecklistExecution(String(executionId));
        results.push({
          task_id: t.id,
          execution_id: String(executionId),
          title: t.title || t.name || execution?.template?.name || 'Task',
          description: t.description || execution?.template?.description || undefined,
          priority: t.priority || undefined,
          due_date: t.due_date || execution?.due_date || null,
          status: execution?.status || t.status || undefined,
          assigned_to: (t.assigned_to ?? t.assignees ?? t.owner ?? null) as any,
          template: execution?.template
            ? { id: execution.template.id, name: execution.template.name, description: execution.template.description }
            : null,
        });
      } catch (err) {
        const emsg = String((err as any)?.message || '');
        if (emsg.toLowerCase().includes('no active checklist template')) {
          try {
            const categoryName = String(
              (t?.category_name || (t?.category && t?.category.name) || 'CHECKLIST')
            );
            const existing = await this.getChecklistTemplates(accessToken, { category: categoryName, is_active: true });
            let template = Array.isArray(existing) ? existing[0] : null;
            if (!template) {
              template = await this.createChecklistTemplate(accessToken, {
                name: `${categoryName} Checklist`,
                description: 'Auto-generated default checklist linked to shift tasks.',
                category: categoryName,
                steps: [
                  { title: 'Start checklist', description: 'Open and review task requirements.', order: 1, is_required: true },
                  { title: 'Perform task steps', description: 'Complete all required actions safely.', order: 2, is_required: true },
                  { title: 'Finish and confirm', description: 'Verify completion and leave notes.', order: 3, is_required: true },
                ],
              });
            }
            const ensured = await this.ensureChecklistForTask(String(t.id));
            const executionId = ensured?.execution?.id || ensured?.id || ensured?.execution_id;
            if (!executionId) continue;
            const execution = await this.getChecklistExecution(String(executionId));
            results.push({
              task_id: t.id,
              execution_id: String(executionId),
              title: t.title || t.name || execution?.template?.name || 'Task',
              description: t.description || execution?.template?.description || undefined,
              priority: t.priority || undefined,
              due_date: t.due_date || execution?.due_date || null,
              status: execution?.status || t.status || undefined,
              assigned_to: (t.assigned_to ?? t.assignees ?? t.owner ?? null) as any,
              template: execution?.template
                ? { id: execution.template.id, name: execution.template.name, description: execution.template.description }
                : null,
            });
          } catch (innerErr) {
            console.warn('Fallback ensure after creating template failed', innerErr);
          }
        } else {
          console.warn('Failed to ensure checklist for task', t?.id, err);
        }
      }
    }

    return results;
  }

  async getChecklistExecution(executionId: string): Promise<any> {
    try {
      const response = await fetch(
        `${API_BASE}/checklists/executions/${executionId}/`,
        { headers: this.getHeaders() }
      );
      if (!response.ok) {
        const err = await response.text();
        throw new Error(`Failed to load checklist execution: ${err}`);
      }
      return unwrapChecklistPayload(await response.json());
    } catch (error: any) {
      throw new Error(error.message || "Failed to load checklist execution");
    }
  }

  async listProcessRuns(): Promise<{
    templates: { id: string; name: string; description?: string }[];
    activeRun?: ProcessRunPayload | null;
    runs?: ProcessRunPayload[];
  }> {
    const response = await fetch(`${API_BASE}/scheduling/process-runs/`, {
      headers: this.getHeaders(),
    });
    if (!response.ok) {
      throw new Error("Failed to load process runs");
    }
    return unwrapEnvelope(await response.json()) as {
      templates: { id: string; name: string; description?: string }[];
      activeRun?: ProcessRunPayload | null;
      runs?: ProcessRunPayload[];
    };
  }

  async startProcessRun(templateId: string): Promise<ProcessRunPayload> {
    const response = await fetch(`${API_BASE}/scheduling/process-runs/`, {
      method: "POST",
      headers: this.getHeaders(),
      body: JSON.stringify({ templateId }),
    });
    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error((err as { error?: string }).error || "Failed to start process");
    }
    return unwrapEnvelope(await response.json()) as ProcessRunPayload;
  }

  async getProcessRun(runId: string): Promise<ProcessRunPayload> {
    const response = await fetch(`${API_BASE}/scheduling/process-runs/${runId}/`, {
      headers: this.getHeaders(),
    });
    if (!response.ok) {
      throw new Error("Failed to load process run");
    }
    return unwrapEnvelope(await response.json()) as ProcessRunPayload;
  }

  async answerProcessStep(runId: string, answer: "yes" | "no"): Promise<ProcessRunPayload> {
    const response = await fetch(`${API_BASE}/scheduling/process-runs/${runId}/answer/`, {
      method: "POST",
      headers: this.getHeaders(),
      body: JSON.stringify({ answer }),
    });
    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error((err as { error?: string }).error || "Failed to submit answer");
    }
    return unwrapEnvelope(await response.json()) as ProcessRunPayload;
  }

  async submitProcessPhoto(
    runId: string,
    opts: { photoUrl?: string; photoNote?: string },
  ): Promise<ProcessRunPayload> {
    const response = await fetch(`${API_BASE}/scheduling/process-runs/${runId}/photo/`, {
      method: "POST",
      headers: this.getHeaders(),
      body: JSON.stringify({
        photoUrl: opts.photoUrl,
        photoNote: opts.photoNote,
      }),
    });
    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error((err as { error?: string }).error || "Failed to submit photo");
    }
    return unwrapEnvelope(await response.json()) as ProcessRunPayload;
  }

  async startChecklistExecution(executionId: string): Promise<any> {
    try {
      const response = await fetch(
        `${API_BASE}/checklists/executions/${executionId}/start/`,
        { method: "POST", headers: this.getHeaders() }
      );
      if (!response.ok) {
        const err = await response.text();
        throw new Error(`Failed to start checklist: ${err}`);
      }
      return unwrapChecklistPayload(await response.json());
    } catch (error: any) {
      throw new Error(error.message || "Failed to start checklist");
    }
  }

  async completeChecklistExecution(
    executionId: string,
    completion_notes?: string
  ): Promise<any> {
    try {
      const response = await fetch(
        `${API_BASE}/checklists/executions/${executionId}/complete/`,
        {
          method: "POST",
          headers: this.getHeaders(),
          body: JSON.stringify({ completion_notes }),
        }
      );
      if (!response.ok) {
        const err = await response.text();
        throw new Error(`Failed to complete checklist: ${err}`);
      }
      return unwrapChecklistPayload(await response.json());
    } catch (error: any) {
      throw new Error(error.message || "Failed to complete checklist");
    }
  }

  async notifyChecklistSubmission(
    executionId: string,
    payload: { title?: string; message?: string; submitter_id?: string; submitter_name?: string; channels?: Array<'in_app' | 'email' | 'push'> }
  ): Promise<void> {
    if (!TELEMETRY_ENABLED) return;
    const headers = this.getHeaders();
    try {
      // Prefer a dedicated endpoint if available
      const res = await fetch(`${API_BASE}/notifications/checklists/submission/`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ execution_id: executionId, ...payload }),
      });
      if (res.ok) return;
    } catch {
      // fallthrough to announcement
    }
    try {
      const title = payload.title || 'Checklist Submitted';
      const message = payload.message || 'A checklist was submitted.';
      await this.createAnnouncement(localStorage.getItem('access_token') || '', {
        title,
        message,
        priority: 'HIGH',
        recipients_roles: ['MANAGER'],
      } as any);
    } catch {
      // No-op to avoid breaking submission flow
    }
  }

  async notifyEvent(
    payload: { event_type: 'DOCUMENT_SIGNED' | 'FIELD_EDITED' | 'AUTO_SAVE'; execution_id?: string; severity?: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'; message?: string }
  ): Promise<void> {
    const headers = this.getHeaders();
    try {
      const res = await fetch(`${API_BASE}/notifications/events/`, { method: 'POST', headers, body: JSON.stringify(payload) });
      if (res.ok) return;
    } catch {
      // fallback to announcement for managers
    }
    try {
      await this.createAnnouncement(localStorage.getItem('access_token') || '', {
        title: payload.event_type.replace('_', ' ') + (payload.severity ? ` [${payload.severity}]` : ''),
        message: payload.message || 'Checklist activity',
        priority: (payload.severity === 'CRITICAL' ? 'URGENT' : payload.severity === 'HIGH' ? 'HIGH' : 'MEDIUM') as any,
        recipients_roles: ['MANAGER'],
      } as any);
    } catch {
      // ignore
    }
  }

  async logChecklistSubmissionAttempt(
    executionId: string,
    payload: { status: 'STARTED' | 'COMPLETED' | 'FAILED'; message?: string; submitter_id?: string }
  ): Promise<void> {
    if (!TELEMETRY_ENABLED) return;
    const headers = this.getHeaders();
    try {
      const res = await fetch(`${API_BASE}/checklists/executions/${executionId}/submission_log/`, {
        method: 'POST', headers, body: JSON.stringify(payload)
      });
      if (res.ok) return;
    } catch {
      // ignore
    }
    try {
      await fetch(`${API_BASE}/audits/events/`, {
        method: 'POST', headers, body: JSON.stringify({
          event_type: 'CHECKLIST_SUBMISSION',
          execution_id: executionId,
          status: payload.status,
          message: payload.message || '',
          submitter_id: payload.submitter_id || '',
        })
      });
    } catch {
      // ignore
    }
  }

  async logAdminAction(taskId: string, payload: { action: string; message?: string }): Promise<void> {
    const headers = this.getHeaders();
    try {
      const res = await fetch(`${API_BASE}/audits/admin-actions/`, {
        method: 'POST', headers, body: JSON.stringify({ task_id: taskId, ...payload })
      });
      if (res.ok) return;
    } catch {
      // ignore
    }
  }

  async updateStepResponse(
    stepResponseId: string,
    payload: { response_value?: string; notes?: string }
  ): Promise<any> {
    try {
      const response = await fetch(
        `${API_BASE}/checklists/step-responses/${stepResponseId}/`,
        {
          method: "PUT",
          headers: this.getHeaders(),
          body: JSON.stringify(payload),
        }
      );
      if (!response.ok) {
        const err = await response.text();
        throw new Error(`Failed to update step: ${err}`);
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to update step");
    }
  }

  async addStepEvidence(stepResponseId: string, file: File): Promise<any> {
    try {
      const form = new FormData();
      form.append("file", await shrinkPhoto(file));
      const headers = this.getHeaders();
      // Remove explicit JSON content-type for multipart
      delete headers["Content-Type"];
      const response = await fetch(
        `${API_BASE}/checklists/step-responses/${stepResponseId}/add-evidence/`,
        { method: "POST", headers, body: form }
      );
      if (!response.ok) {
        const err = await response.text();
        throw new Error(`Failed to attach evidence: ${err}`);
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to attach evidence");
    }
  }

  async getMyChecklists(statusOrOpts?: string | { status?: string; page?: number; page_size?: number; ordering?: string }): Promise<{ results: any[]; next?: string | null; previous?: string | null; count?: number } | any[]> {
    const opts = typeof statusOrOpts === "string" ? { status: statusOrOpts } : (statusOrOpts || {});
    const url = new URL(`${API_BASE}/checklists/executions/my_checklists/`);
    if (opts.status) url.searchParams.set("status", opts.status);
    if (opts.page) url.searchParams.set("page", String(opts.page));
    if (opts.page_size) url.searchParams.set("page_size", String(opts.page_size));
    if (opts.ordering) url.searchParams.set("ordering", String(opts.ordering));
    const response = await fetch(url.toString(), { headers: this.getHeaders() });
    if (!response.ok) {
      let message = "Failed to fetch checklists";
      try {
        const err = await response.json();
        message = err.message || err.detail || err.error || message;
      } catch {
        message = `Failed to fetch checklists (${response.status})`;
      }
      throw new Error(message);
    }
    const data = await response.json();
    return typeof data === "object" && data && "results" in data ? data : (data.results || data);
  }

  async getStaffProfiles(accessToken: string): Promise<StaffProfileItem[]> {
    try {
      const response = await fetch(`${API_BASE}/staff/profiles/`, {
        method: "GET",
        headers: this.getHeaders(accessToken),
      });

      // Read raw body first to allow graceful handling of non-JSON responses
      const raw = await response.text();
      let parsed: any;
      try {
        parsed = raw ? JSON.parse(raw) : null;
      } catch {
        parsed = null;
      }

      if (!response.ok) {
        const message = (parsed && (parsed.message || parsed.detail))
          || `Failed to fetch staff profiles (${response.status})`;
        // Include short snippet for easier debugging when server returns HTML/text
        const snippet = raw?.slice(0, 160)?.replace(/\s+/g, " ")?.trim();
        if (snippet) console.warn("Staff profiles error response:", snippet);
        throw new Error(message);
      }

      if (parsed) {
        // Prefer array or paginated envelope
        return Array.isArray(parsed?.results) ? parsed.results : (Array.isArray(parsed) ? parsed : []);
      }

      // Non-JSON success response. Log and return empty list to keep UI stable
      const snippet = raw?.slice(0, 160)?.replace(/\s+/g, " ")?.trim();
      if (snippet) console.warn("Non-JSON staff profiles response:", snippet);
      return [];
    } catch (error: any) {
      throw new Error(error?.message || "Failed to fetch staff profiles");
    }
  }

  async createAnnouncement(
    accessToken: string,
    announcementData: {
      title: string;
      message: string;
      priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
      expires_at?: string;
      schedule_for?: string;
      recipients_staff_ids?: string[];
      recipients_departments?: string[];
      recipients_roles?: string[];
      recipients_shift_ids?: string[];
      tags?: string[];
    },
    attachments?: File[],
    /** Delivery channels. Default app+whatsapp. Pass ['app'] to skip WhatsApp. */
    channels?: string[],
  ): Promise<CreateAnnouncementResponse> {
    try {
      const formData = new FormData();
      formData.append("title", announcementData.title);
      formData.append("message", announcementData.message);
      formData.append("priority", announcementData.priority);
      if (announcementData.expires_at)
        formData.append("expires_at", announcementData.expires_at);
      if (announcementData.schedule_for)
        formData.append("schedule_for", announcementData.schedule_for);
      if (announcementData.recipients_staff_ids?.length) {
        announcementData.recipients_staff_ids.forEach((id) =>
          formData.append("recipients_staff_ids", id)
        );
      }
      if (announcementData.recipients_departments?.length) {
        announcementData.recipients_departments.forEach((dept) =>
          formData.append("recipients_departments", dept)
        );
      }
      if (announcementData.recipients_roles?.length) {
        announcementData.recipients_roles.forEach((role) =>
          formData.append("recipients_roles", role)
        );
      }
      if (announcementData.recipients_shift_ids?.length) {
        announcementData.recipients_shift_ids.forEach((id) =>
          formData.append("recipients_shift_ids", id)
        );
      }
      if (announcementData.tags?.length) {
        announcementData.tags.forEach((tag) => formData.append("tags", tag));
      }
      const channelList = channels?.length ? channels : ["app", "whatsapp"];
      channelList.forEach((ch) => formData.append("channels", ch));
      (attachments || []).forEach((file) =>
        formData.append("attachments", file, file.name)
      );

      const response = await fetch(`${API_BASE}/notifications/announcements/create/`, {
        method: "POST",
        // Do NOT set Content-Type header for FormData; browser sets boundary
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
        body: formData,
      });
      if (!response.ok) {
        let errorMessage = "Failed to create announcement";
        try {
          const clone = response.clone();
          const errorData = await clone.json();
          const extracted =
            (errorData && (errorData.message || errorData.detail || errorData.error)) ||
            null;
          if (extracted) {
            errorMessage = extracted;
          }
        } catch (parseError) {
          try {
            const clone = response.clone();
            const text = await clone.text();
            if (text && typeof text === "string") {
              errorMessage = text;
            }
          } catch {
            void 0;
          }
        }
        throw new Error(errorMessage);
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to create announcement");
    }
  }

  async getAssignedShifts(
    accessToken: string,
    params?: { date_from?: string; date_to?: string; staff_id?: string; schedule_id?: string }
  ): Promise<any[]> {
    try {
      const qp = new URLSearchParams();
      if (params?.date_from) qp.append("date_from", params.date_from);
      if (params?.date_to) qp.append("date_to", params.date_to);
      if (params?.staff_id) qp.append("staff_id", params.staff_id);
      if (params?.schedule_id) qp.append("schedule_id", params.schedule_id);
      const url = `${API_BASE}/scheduling/assigned-shifts-v2/${qp.toString() ? `?${qp.toString()}` : ""}`;
      const response = await fetch(url, {
        method: "GET",
        headers: this.getHeaders(accessToken),
      });
      if (!response.ok) {
        let message = "Failed to fetch assigned shifts";
        try {
          const data = await response.json();
          message = data.message || data.detail || message;
        } catch {
          // ignore parse error; keep default message
        }
        throw new Error(message);
      }
      return await response.json();
    } catch (error: any) {
      throw new Error(error.message || "Failed to fetch assigned shifts");
    }
  }

  /** Manager ops-review rollup: overdue, pending sign-off, per-staff stats. */
  async getManagerChecklistAccountability(days = 30): Promise<{
    period_days: number;
    counts: {
      pending_review: number;
      overdue: number;
      in_progress: number;
      due_today: number;
      completed_period: number;
      with_issues: number;
      open_assignments: number;
    };
    pending_review: Array<Record<string, unknown>>;
    overdue: Array<Record<string, unknown>>;
    in_progress: Array<Record<string, unknown>>;
    staff_accountability: Array<{
      staff_id: string;
      staff_name: string;
      open: number;
      overdue: number;
      completed: number;
      pending_review: number;
      with_issues: number;
      avg_completion_rate: number | null;
    }>;
  }> {
    const raw = await this.fetchWithError(
      `/checklists/executions/manager-accountability/?days=${encodeURIComponent(String(days))}`,
    );
    return unwrapApiPayload(raw);
  }

  /** Live checklist progress (WhatsApp/conversational step-by-step) for managers. */
  async getLiveChecklistProgress(): Promise<{
    items: Array<{
      id: string;
      shift_id: string;
      staff_id: string;
      staff_name: string;
      shift_date: string | null;
      channel: string;
      status: string;
      progress_percentage: number;
      total_tasks: number;
      completed_tasks: number;
      current_task_id: string | null;
      updated_at: string | null;
      completed_at: string | null;
    }>
  }> {
    const response = await fetch(`${API_BASE}/scheduling/live-checklist-progress/`, {
      method: "GET",
      headers: this.getHeaders(),
    });
    if (!response.ok) throw new Error("Failed to fetch live checklist progress");
    return response.json();
  }

  // ----- RBAC -------------------------------------------------------------

  async getRBACCatalog(): Promise<{
    apps: { id: string; label: string }[];
    widgets: { id: string; label: string }[];
    actions: { id: string; label: string }[];
    editable_roles: string[];
    privileged_roles: string[];
    role_defaults: Record<string, { apps: string[]; widgets: string[]; actions: string[] }>;
  }> {
    return this.fetchWithError("/rbac/catalog/");
  }

  async listRolePermissions(): Promise<{
    results: {
      role: string;
      permissions: { apps: string[]; widgets: string[]; actions: string[] };
      updated_by: string | null;
      updated_at: string | null;
    }[];
  }> {
    return this.fetchWithError("/rbac/role-permissions/");
  }

  async updateRolePermissions(
    role: string,
    permissions: { apps: string[]; widgets: string[]; actions: string[] },
  ): Promise<{
    role: string;
    permissions: { apps: string[]; widgets: string[]; actions: string[] };
    updated_by: string | null;
    updated_at: string | null;
  }> {
    return this.fetchWithError(`/rbac/role-permissions/${encodeURIComponent(role)}/`, {
      method: "PUT",
      body: JSON.stringify({ permissions }),
    });
  }

  async resetRolePermissions(role: string): Promise<void> {
    const response = await fetch(
      `${API_BASE}/rbac/role-permissions/${encodeURIComponent(role)}/`,
      { method: "DELETE", headers: this.getHeaders() },
    );
    if (!response.ok) {
      let message = "Request failed";
      try {
        const err = await response.json();
        message = err.message_for_user || err.detail || err.error || err.message || message;
      } catch {
        message = `Request failed (${response.status})`;
      }
      throw new Error(message);
    }
  }

  async getEffectivePermissions(): Promise<{
    role: string;
    source: "privileged" | "user" | "tenant" | "defaults";
    permissions: { apps: string[]; widgets: string[]; actions: string[] };
  }> {
    return this.fetchWithError("/rbac/me/");
  }

  // ---------------------------------------------------------------------
  // RBAC - per-user overrides
  // ---------------------------------------------------------------------

  async listAssignableUsers(): Promise<{
    results: {
      id: string;
      email: string;
      full_name: string;
      first_name: string;
      last_name: string;
      role: string;
      is_active: boolean;
      has_override: boolean;
    }[];
  }> {
    return this.fetchWithError("/rbac/user-permissions/assignable/");
  }

  async listUserPermissions(): Promise<{
    results: {
      user_id: string;
      permissions: { apps: string[]; widgets: string[]; actions: string[] };
      updated_by: string | null;
      updated_at: string | null;
      user?: {
        id: string;
        email: string;
        full_name: string;
        role: string;
      };
    }[];
  }> {
    return this.fetchWithError("/rbac/user-permissions/");
  }

  async getUserPermissions(userId: string): Promise<{
    user: {
      id: string;
      email: string;
      full_name: string;
      first_name: string;
      last_name: string;
      role: string;
    };
    permissions: { apps: string[]; widgets: string[]; actions: string[] };
    source: "user" | "tenant" | "defaults";
    has_override: boolean;
    role_permissions: { apps: string[]; widgets: string[]; actions: string[] };
    role_source: "tenant" | "defaults";
    updated_by: string | null;
    updated_at: string | null;
  }> {
    return this.fetchWithError(`/rbac/user-permissions/${encodeURIComponent(userId)}/`);
  }

  async updateUserPermissions(
    userId: string,
    permissions: { apps: string[]; widgets: string[]; actions: string[] },
  ): Promise<{
    user_id: string;
    permissions: { apps: string[]; widgets: string[]; actions: string[] };
    updated_by: string | null;
    updated_at: string | null;
  }> {
    return this.fetchWithError(
      `/rbac/user-permissions/${encodeURIComponent(userId)}/`,
      { method: "PUT", body: JSON.stringify({ permissions }) },
    );
  }

  async resetUserPermissions(userId: string): Promise<void> {
    const response = await fetch(
      `${API_BASE}/rbac/user-permissions/${encodeURIComponent(userId)}/`,
      { method: "DELETE", headers: this.getHeaders() },
    );
    if (!response.ok) {
      let message = "Request failed";
      try {
        const err = await response.json();
        message = err.message_for_user || err.detail || err.error || err.message || message;
      } catch {
        message = `Request failed (${response.status})`;
      }
      throw new Error(message);
    }
  }

  async bulkUpdateUserPermissions(
    userIds: string[],
    permissions: { apps: string[]; widgets: string[]; actions: string[] },
  ): Promise<{
    applied_count: number;
    missing_user_ids: string[];
    results: {
      user_id: string;
      permissions: { apps: string[]; widgets: string[]; actions: string[] };
    }[];
  }> {
    return this.fetchWithError("/rbac/user-permissions/bulk/", {
      method: "POST",
      body: JSON.stringify({ user_ids: userIds, permissions }),
    });
  }

  // ---------------------------------------------------------------------
  // Tenant automations
  // ---------------------------------------------------------------------
  async getAutomationsCatalog(accessToken: string) {
    return this.fetchWithError("/automations/catalog/", {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  }

  async listAutomations(accessToken: string) {
    const data = await this.fetchWithError("/automations/", {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    return unwrapDrfListResponse(data);
  }

  async getAutomation(accessToken: string, id: string) {
    return this.fetchWithError(`/automations/${id}/`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  }

  async createAutomation(accessToken: string, body: Record<string, unknown>) {
    return this.fetchWithError("/automations/", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
  }

  async updateAutomation(accessToken: string, id: string, body: Record<string, unknown>) {
    return this.fetchWithError(`/automations/${id}/`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
  }

  async toggleAutomation(accessToken: string, id: string) {
    return this.fetchWithError(`/automations/${id}/toggle/`, {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  }

  async deleteAutomation(accessToken: string, id: string) {
    return this.fetchWithError(`/automations/${id}/`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  }

  // ---------------------------------------------------------------------
  // Billing / subscriptions
  // ---------------------------------------------------------------------
  async listSubscriptionPlans(): Promise<SubscriptionPlan[]> {
    const data = await this.fetchWithError("/billing/plans/");
    return unwrapDrfListResponse<SubscriptionPlan>(data);
  }

  async getCurrentSubscription(): Promise<CurrentSubscription> {
    return this.fetchWithError("/billing/subscription/");
  }

  async getBillingEntitlements(): Promise<BillingEntitlements> {
    return this.fetchWithError("/billing/subscription/entitlements/");
  }

  async createCheckoutSession(params: {
    price_id?: string;
    plan_id?: number | string;
    success_url: string;
    cancel_url: string;
    billing_interval?: "month" | "year";
  }): Promise<import("./types").CheckoutUpgradeResult> {
    return this.fetchWithError("/billing/subscription/checkout/", {
      method: "POST",
      body: JSON.stringify(params),
    });
  }

  async createBillingPortalSession(returnUrl: string): Promise<{
    url?: string | null;
    action?: string;
    message?: string;
    provider?: string;
  }> {
    return this.fetchWithError("/billing/subscription/portal/", {
      method: "POST",
      body: JSON.stringify({ return_url: returnUrl }),
    });
  }

  /** Job titles -> roles (apps/accounts/job_title_views.py): remembered choices + titles nobody recognised yet. */
  async getTitleMappings(): Promise<TitleMappingsResponse> {
    const data = (await this.fetchWithError("/staff/title-mappings/")) as Partial<TitleMappingsResponse> | null;
    return {
      roles: Array.isArray(data?.roles) ? data!.roles : [...JOB_TITLE_ROLES],
      remembered: Array.isArray(data?.remembered) ? data!.remembered : [],
      unmatchedTitles: Array.isArray(data?.unmatchedTitles) ? data!.unmatchedTitles : [],
    };
  }

  /** Everyone with this job title gets the role (title kept as their label); remembered for the next import. */
  async applyTitleMapping(body: ApplyTitleMappingInput): Promise<ApplyTitleMappingResult> {
    return this.fetchWithError("/staff/title-mappings/", {
      method: "POST",
      body: JSON.stringify({ remember: true, ...body }),
    });
  }

  /**
   * The person's own language (web app, Miya, WhatsApp): PATCH /auth/me/language/. Returns the refreshed
   * login/me user payload (top-level `language` = theirs, `restaurant_data.language` = the business default).
   */
  async updateMyLanguage(body: UpdateMyLanguageInput): Promise<AuthUser | null> {
    const data = (await this.fetchWithError("/auth/me/language/", {
      method: "PATCH",
      body: JSON.stringify(body),
    })) as { data?: AuthUser; user?: AuthUser } | AuthUser | null;
    if (!data || typeof data !== "object") return null;
    const wrapped = data as { data?: AuthUser; user?: AuthUser };
    const user = wrapped.user ?? wrapped.data ?? (data as AuthUser);
    return user && typeof user === "object" && "id" in user ? user : null;
  }

  /** CSV staff import preview (POST /staff/import/): each row's resolved role + the titles nobody recognised. */
  async previewStaffImport(csv: string): Promise<StaffImportPreview> {
    const data = (await this.fetchWithError("/staff/import/", {
      method: "POST",
      body: JSON.stringify({ csv }),
    })) as Partial<StaffImportPreview> | null;
    return {
      valid: data?.valid ?? [],
      duplicates: data?.duplicates ?? [],
      errors: data?.errors ?? [],
      validCount: data?.validCount ?? 0,
      unmatchedTitles: data?.unmatchedTitles ?? [],
    };
  }

}

/** Roles a job title can map to (apps/accounts/job_titles.py TITLE_ROLES), highest first. */
export const JOB_TITLE_ROLES = ["ADMIN", "MANAGER", "SUPERVISOR", "CHEF", "WAITER", "BARTENDER", "DISHWASHER", "CASHIER", "KITCHEN_HELP", "CLEANER", "RECEPTIONIST", "SECURITY", "STAFF"] as const;

/** A job title on an import that no role matched: everyone with it was added as STAFF, title kept. */
export type UnmatchedTitle = {
  title: string;
  count: number;
  people: Array<{ id?: string; name: string; line?: number }>;
};

/** A title that reads above the inviter's rank: the person was added at the highest role they may give. */
export type RoleLowered = { name: string; title: string; requested: string; given: string; id?: string };

/** Fields every staff import response may carry (invite, invite-bulk-csv, activation/upload). */
export type JobTitleReport = { unmatchedTitles?: UnmatchedTitle[]; rolesLowered?: RoleLowered[] };

export type RememberedTitleMapping = { title: string; role: string; customRoleId?: string | null };

export type TitleMappingsResponse = {
  roles: string[];
  remembered: RememberedTitleMapping[];
  unmatchedTitles: UnmatchedTitle[];
};

export type ApplyTitleMappingInput = { title: string; role?: string; customRoleId?: string; remember?: boolean };

export type ApplyTitleMappingResult = {
  title: string;
  role: string;
  customRoleId: string | null;
  label: string;
  updated: number;
  people: Array<{ id: string; name: string; role: string; title: string }>;
  skipped: Array<{ id: string; name: string; reason: string }>;
  remembered: boolean;
};

export type StaffImportPreviewRow = {
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  role: string;
  resolvedRole: string;
  title: string | null;
  line: number;
  customRoleId?: string;
  titleUnmatched?: boolean;
  primaryLocation?: string;
  error?: string;
};

export type StaffImportPreview = {
  valid: StaffImportPreviewRow[];
  duplicates: StaffImportPreviewRow[];
  errors: StaffImportPreviewRow[];
  validCount: number;
  unmatchedTitles: UnmatchedTitle[];
};

export type TenantSearchHit = {
  kind: string;
  id: string;
  title: string;
  subtitle?: string;
  status?: string;
  href?: string;
};

export const TENANT_SEARCH_GROUPS = [
  "tasks",
  "staff_requests",
  "incidents",
  "staff",
  "invoices",
  "inventory",
  "checklists",
  "processes",
  "meetings",
  "shifts",
  "reminders",
] as const;

export type TenantSearchGroup = (typeof TENANT_SEARCH_GROUPS)[number];

export type TenantSearchResult = Partial<Record<TenantSearchGroup, TenantSearchHit[]>> & {
  total?: number;
  query?: string;
};

export const api = new BackendService();

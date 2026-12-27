import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useOutletContext, useParams } from "react-router-dom";
import { platformApi, type PlatformMe } from "@/lib/platformApi";
import { KeyRound, Loader2, Unlock } from "lucide-react";
import { when } from "@/lib/opsFormat";
import { channelName, personName, plainWord } from "@/lib/opsPeople";
import { OpsTable, Section } from "@/components/platform-admin/opsUi";
import { ConfirmDialog } from "@/components/platform-admin/OpsDialog";
import OpsBackNav from "@/components/platform-admin/OpsBackNav";
import UserBusinesses from "@/components/platform-admin/UserBusinesses";
import OpsPagination from "@/components/platform-admin/OpsPagination";
import OpsDateRangeFilter from "@/components/platform-admin/OpsDateRangeFilter";
import { dateRangeQueryParams } from "@/lib/opsDateRange";
import { opsBtnGhost, opsBtnPrimary, opsCard, opsInput, opsLink, opsPage, opsSubtitle, opsTitle } from "@/components/platform-admin/opsStyles";

export default function UserDetailPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const { me } = useOutletContext<{ me: PlatformMe }>();
  const qc = useQueryClient();
  const [asking, setAsking] = useState<"deactivate" | "admin" | null>(null);
  const [showReset, setShowReset] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<string | null>(null);

  const [activityPage, setActivityPage] = useState(1);
  const [activityDateFrom, setActivityDateFrom] = useState("");
  const [activityDateTo, setActivityDateTo] = useState("");
  const [turnsPage, setTurnsPage] = useState(1);
  const ACTIVITY_PAGE_SIZE = 10;
  const TURNS_PAGE_SIZE = 10;

  const { data, isLoading, error } = useQuery({
    queryKey: ["platform-user", id],
    queryFn: () => platformApi.user(id),
    enabled: !!id,
  });

  const { data: activity } = useQuery({
    queryKey: ["platform-user-activity", id, activityPage, activityDateFrom, activityDateTo],
    queryFn: () =>
      platformApi.userActivity(id, {
        ...dateRangeQueryParams(activityDateFrom, activityDateTo),
        page: String(activityPage),
        page_size: String(ACTIVITY_PAGE_SIZE),
      }),
    enabled: !!id && !!data && !data.is_platform_operator,
  });

  const { data: agentTurns } = useQuery({
    queryKey: ["platform-user-agent-turns", id, turnsPage, activityDateFrom, activityDateTo],
    queryFn: () =>
      platformApi.userAgentTurns(id, {
        ...dateRangeQueryParams(activityDateFrom, activityDateTo),
        page: String(turnsPage),
        page_size: String(TURNS_PAGE_SIZE),
      }),
    enabled: !!id && !!data && !data.is_platform_operator,
  });

  // Operators belong under /admin/operators - redirect legacy Manage → links.
  useEffect(() => {
    if (data?.is_platform_operator) {
      navigate(`/admin/operators/${id}`, { replace: true });
    }
  }, [data?.is_platform_operator, id, navigate]);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["platform-user", id] });
    qc.invalidateQueries({ queryKey: ["platform-users"] });
  };

  const patch = useMutation({
    mutationFn: (body: Record<string, unknown>) => platformApi.patchUser(id, body),
    onSuccess: () => {
      setActionErr(null);
      invalidate();
    },
    onError: (e: Error) => setActionErr(e.message),
  });

  const unlock = useMutation({
    mutationFn: () => platformApi.unlockUser(id),
    onSuccess: () => {
      setActionErr(null);
      setActionMsg("Account unlocked. The user can sign in again.");
      invalidate();
    },
    onError: (e: Error) => setActionErr(e.message),
  });

  const resetPassword = useMutation({
    mutationFn: (pwd: string) => platformApi.resetUserPassword(id, pwd),
    onSuccess: () => {
      setActionErr(null);
      setActionMsg("Password updated. Share it with the user securely.");
      setShowReset(false);
      setPassword("");
      setConfirm("");
      invalidate();
    },
    onError: (e: Error) => setActionErr(e.message),
  });

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[var(--ops-ink)]" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-8 text-rose-600">{(error as Error)?.message || "User not found"}</div>
    );
  }

  if (data.is_platform_operator) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[var(--ops-ink)]" />
      </div>
    );
  }

  const locked = !!data.is_locked;
  const busy = patch.isPending || unlock.isPending || resetPassword.isPending;

  return (
    <div className={opsPage}>
      <OpsBackNav to="/admin/users" label="People" />

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className={opsTitle}>
            {personName(data.first_name, data.last_name)}
          </h2>
          <p className={opsSubtitle}>{data.email}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={opsBtnGhost}
            disabled={busy}
            onClick={() => {
              setActionMsg(null);
              setActionErr(null);
              setShowReset((v) => !v);
            }}
          >
            <KeyRound className="h-4 w-4" />
            Reset password
          </button>
          <button
            type="button"
            className={opsBtnGhost}
            disabled={busy || !locked}
            title={locked ? "Clear lockout from failed logins" : "Account is not locked"}
            onClick={() => {
              setActionMsg(null);
              setActionErr(null);
              unlock.mutate();
            }}
          >
            {unlock.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Unlock className="h-4 w-4" />
            )}
            Unlock account
          </button>
          <button
            type="button"
            className={opsBtnGhost}
            disabled={busy}
            onClick={() => {
              if (!data.is_active) return patch.mutate({ is_active: true });
              patch.reset();
              setAsking("deactivate");
            }}
          >
            {data.is_active ? "Deactivate" : "Activate"}
          </button>
          {me.is_superuser ? (
            <button
              type="button"
              className={opsBtnGhost}
              disabled={busy}
              onClick={() => {
                patch.reset();
                setAsking("admin");
              }}
            >
              {data.is_platform_operator ? "Remove from this admin" : "Let them open this admin"}
            </button>
          ) : null}
        </div>
      </header>

      {actionMsg ? (
        <p className="text-sm text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-100 dark:border-emerald-900/50 rounded-lg px-3 py-2">
          {actionMsg}
        </p>
      ) : null}
      {actionErr ? (
        <p className="text-sm text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-100 dark:border-rose-900/50 rounded-lg px-3 py-2">
          {actionErr}
        </p>
      ) : null}

      {showReset ? (
        <section className={`${opsCard} p-5 space-y-4 max-w-lg`}>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Set new password</h3>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Min 8 characters with upper, lower, digit, and special character (for admin roles).
          </p>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
              New password
            </span>
            <input
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={`${opsInput} w-full`}
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
              Confirm
            </span>
            <input
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className={`${opsInput} w-full`}
            />
          </label>
          <div className="flex gap-2">
            <button
              type="button"
              className={opsBtnPrimary}
              disabled={busy}
              onClick={() => {
                setActionErr(null);
                if (password !== confirm) {
                  setActionErr("Passwords do not match");
                  return;
                }
                resetPassword.mutate(password);
              }}
            >
              {resetPassword.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : null}
              Save password
            </button>
            <button
              type="button"
              className={opsBtnGhost}
              onClick={() => {
                setShowReset(false);
                setPassword("");
                setConfirm("");
              }}
            >
              Cancel
            </button>
          </div>
        </section>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Info label="Business" value={data.restaurant_name || (data.is_platform_operator || data.is_staff ? "Mizan team" : "No business")}
          link={data.restaurant ? `/admin/tenants/${data.restaurant}` : undefined} />
        <Info label="Role" value={plainWord(data.role)} />
        <Info label="Phone" value={data.phone || "Not given"} />
        <Info label="Account" value={data.is_active ? "Active" : "Disabled"} />
        <Info label="Sign-in" value={locked ? "Locked for 15 minutes after too many wrong passwords" : "Not locked"} tone={locked ? "danger" : undefined} />
        <Info label="Wrong passwords, last 15 minutes" value={String(data.failed_login_attempts ?? 0)} />
        <Info label="Can open this admin" value={data.is_platform_operator ? (data.is_superuser ? "Yes, with full access" : "Yes") : "No"} />
        <Info label="Joined" value={when(data.created_at)} />
      </div>

      <UserBusinesses userId={id} />

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Activity</h3>
          <Link to="/admin/audit" className={`text-sm ${opsLink}`}>All admin activity</Link>
        </div>
        <OpsDateRangeFilter
          dateFrom={activityDateFrom}
          dateTo={activityDateTo}
          onChange={({ dateFrom, dateTo }) => {
            setActivityPage(1);
            setTurnsPage(1);
            setActivityDateFrom(dateFrom);
            setActivityDateTo(dateTo);
          }}
        />
        <Section title="What this person did">
          <OpsTable rows={activity?.results || []} rowKey={(row) => row.id} empty="Nothing in this period." columns={[
            { head: "What", className: "md:max-w-lg", cell: (row) => <span className="line-clamp-2">{row.description || "No details"}</span> },
            { head: "Action", cell: (row) => row.action_type === "agent_turn" ? "Asked Miya" : plainWord((row.action_type || "").replace(/[-.]/g, " ")) },
            { head: "When", cell: (row) => when(row.timestamp || row.created_at) },
          ]} />
          <OpsPagination page={activityPage} pageSize={ACTIVITY_PAGE_SIZE} total={activity?.count ?? 0} onPageChange={setActivityPage} />
        </Section>
      </section>

      <Section title="Chats with Miya" action={<Link to={`/admin/agent/turns?user_id=${id}`} className={opsLink}>All answers</Link>}>
        <OpsTable rows={agentTurns?.results || []} rowKey={(row) => row.id} empty="This person has not written to Miya." columns={[
          { head: "They wrote", className: "md:max-w-lg", cell: (row) => <span className="line-clamp-2">{row.input_text || "Nothing typed"}</span> },
          { head: "Where", cell: (row) => channelName(row.channel) },
          { head: "When", cell: (row) => when(row.created_at) },
          { head: "Answer", right: true, cell: (row) => <Link to={`/admin/agent/turns/${row.id}`} className={opsLink}>Details</Link> },
        ]} />
        <OpsPagination page={turnsPage} pageSize={TURNS_PAGE_SIZE} total={agentTurns?.count ?? 0} onPageChange={setTurnsPage} />
      </Section>
      {asking ? (
        <ConfirmDialog danger={asking === "deactivate" || !!data.is_platform_operator} busy={patch.isPending} error={patch.error} onClose={() => setAsking(null)}
          title={asking === "deactivate" ? "Stop this person from signing in?" : data.is_platform_operator ? "Remove this person from the admin?" : "Let this person open the admin?"}
          action={asking === "deactivate" ? "Deactivate" : data.is_platform_operator ? "Remove access" : "Give access"}
          onConfirm={() => patch.mutate(
            asking === "deactivate" ? { is_active: false } : { is_platform_operator: !data.is_platform_operator, is_staff: !data.is_platform_operator },
            { onSuccess: () => setAsking(null) },
          )}>
          <p>{asking === "deactivate" ? "They cannot use the app until you activate them again. Nothing they recorded is deleted."
            : data.is_platform_operator ? "They will no longer be able to open this admin."
            : "They will see every business, its people and its chats. Only do this for someone on the Mizan team."}</p>
        </ConfirmDialog>
      ) : null}
    </div>
  );
}

function Info({
  label,
  value,
  link,
  tone,
}: {
  label: string;
  value: string;
  link?: string;
  tone?: "danger";
}) {
  return (
    <div
      className={`${opsCard} px-4 py-3 ${
        tone === "danger"
          ? "border-rose-200 dark:border-rose-900/50 bg-rose-50/50 dark:bg-rose-950/30"
          : ""
      }`}
    >
      <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
        {label}
      </p>
      {link ? (
        <Link to={link} className={`mt-1 block text-sm ${opsLink}`}>
          {value}
        </Link>
      ) : (
        <p
          className={`mt-1 text-sm ${
            tone === "danger"
              ? "text-rose-700 dark:text-rose-400 font-semibold"
              : "text-slate-900 dark:text-slate-100"
          }`}
        >
          {value}
        </p>
      )}
    </div>
  );
}

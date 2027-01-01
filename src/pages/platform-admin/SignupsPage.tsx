import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { platformFetch } from "@/lib/platformApi";
import { personName } from "@/lib/opsPeople";
import { ConfirmDialog } from "@/components/platform-admin/OpsDialog";
import { Choice, PageHeader, PageState, Section, Status, opsWide } from "@/components/platform-admin/opsUi";
import { opsBtnGhost, opsBtnPrimary, opsLink, opsMuted } from "@/components/platform-admin/opsStyles";
import { when } from "@/lib/opsFormat";

export type SignupRow = {
  id: string;
  name: string;
  email: string;
  phone: string;
  country: string;
  approval_status: string;
  approval_note: string;
  created_at: string;
  signup_alert_delivery: { email?: number; recipients?: number };
  owner: { id: string; name: string; email: string; phone: string } | null;
  vertical: string;
  modules: string[];
  duplicate_hints: string[];
};

type SignupList = { count: number; pending_count: number; results: SignupRow[] };

async function listSignups(status: string, q: string) {
  const params = new URLSearchParams({ status });
  if (q) params.set("q", q);
  return platformFetch<SignupList>(`/signups/?${params}`);
}

export default function SignupsPage() {
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const status = params.get("status") || "pending";
  const highlight = params.get("highlight") || "";
  const [q, setQ] = useState("");
  const [acting, setActing] = useState<{ id: string; action: "approve" | "decline" } | null>(null);

  const { data, error, refetch, isFetching } = useQuery({
    queryKey: ["platform-signups", status, q],
    queryFn: () => listSignups(status, q),
  });

  const mutate = useMutation({
    mutationFn: async ({ id, action, note }: { id: string; action: "approve" | "decline"; note?: string }) => {
      await platformFetch(`/signups/${id}/${action}/`, {
        method: "POST",
        body: JSON.stringify({ note: note || "" }),
      });
    },
    onSuccess: () => {
      setActing(null);
      qc.invalidateQueries({ queryKey: ["platform-signups"] });
      qc.invalidateQueries({ queryKey: ["ops-today"] });
    },
  });

  const resend = useMutation({
    mutationFn: (id: string) => platformFetch(`/signups/${id}/resend-alert/`, { method: "POST" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["platform-signups"] }),
  });

  if (!data && !error) {
    return (
      <div className={opsWide}>
        <PageState />
      </div>
    );
  }
  if (error) {
    return (
      <div className={opsWide}>
        <PageState error={error} onRetry={refetch} />
      </div>
    );
  }

  return (
    <div className={opsWide}>
      <PageHeader title="Signups">
        Review new businesses before they can use Mizan. {data.pending_count} waiting.
      </PageHeader>

      <Section
        title={`${data.count} shown`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search"
              className="h-10 rounded-lg border border-slate-200 px-3 text-sm dark:border-slate-700 dark:bg-slate-900"
              aria-label="Search signups"
            />
            <Choice
              label="Status"
              value={status}
              onChange={(v) => setParams({ status: v })}
              options={[
                { value: "pending", label: "Waiting" },
                { value: "approved", label: "Approved" },
                { value: "declined", label: "Declined" },
                { value: "all", label: "All" },
              ]}
            />
          </div>
        }
      >
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {data.results.map((row) => (
            <li
              key={row.id}
              className={`flex flex-col gap-3 py-4 first:pt-0 md:flex-row md:items-start md:justify-between ${highlight === row.id ? "rounded-lg bg-[var(--ops-soft)] px-3" : ""}`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link to={`/admin/tenants/${row.id}`} className={`text-lg font-semibold ${opsLink}`}>
                    {row.name}
                  </Link>
                  <Status tone={row.approval_status === "pending" ? "warn" : row.approval_status === "declined" ? "bad" : "ok"}>
                    {row.approval_status === "pending" ? "Waiting" : row.approval_status === "declined" ? "Declined" : "Approved"}
                  </Status>
                </div>
                <p className={opsMuted}>
                  {row.owner ? personName(row.owner.name) : "No owner"} · {row.owner?.email || row.email} · +{row.phone}
                </p>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Joined {when(row.created_at)} · {row.country} · {row.vertical || "sector not set"}
                </p>
                {row.duplicate_hints.length ? (
                  <p className="mt-1 text-sm text-amber-800 dark:text-amber-200">
                    Possible duplicate: {row.duplicate_hints.join("; ")}
                  </p>
                ) : null}
                {row.signup_alert_delivery?.email ? (
                  <p className="mt-1 text-xs text-slate-500">Alert email sent</p>
                ) : (
                  <p className="mt-1 text-xs text-rose-600">Alert email not confirmed</p>
                )}
              </div>
              {row.approval_status === "pending" ? (
                <div className="flex shrink-0 flex-wrap gap-2">
                  <button type="button" className={opsBtnPrimary} onClick={() => setActing({ id: row.id, action: "approve" })}>
                    Approve
                  </button>
                  <button type="button" className={opsBtnGhost} onClick={() => setActing({ id: row.id, action: "decline" })}>
                    Decline
                  </button>
                  <button
                    type="button"
                    className={opsBtnGhost}
                    disabled={resend.isPending}
                    onClick={() => resend.mutate(row.id)}
                  >
                    Resend email
                  </button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
        {isFetching ? <p className="mt-2 text-sm text-slate-500">Refreshing…</p> : null}
      </Section>

      {acting ? (
        <ConfirmDialog
          title={acting.action === "approve" ? "Approve this signup?" : "Decline this signup?"}
          action={acting.action === "approve" ? "Approve" : "Decline"}
          danger={acting.action === "decline"}
          busy={mutate.isPending}
          error={mutate.error}
          onClose={() => setActing(null)}
          onConfirm={() => mutate.mutate({ id: acting.id, action: acting.action })}
        >
          <p>
            {acting.action === "approve"
              ? "The owner can use Mizan, their trial starts now, and they get a message."
              : "The account stays locked. The owner is told by email."}
          </p>
        </ConfirmDialog>
      ) : null}
    </div>
  );
}
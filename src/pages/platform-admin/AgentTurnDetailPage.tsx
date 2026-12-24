import React from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { duration, when } from "@/lib/opsFormat";
import { channelName, personName } from "@/lib/opsPeople";
import OpsBackNav from "@/components/platform-admin/OpsBackNav";
import { platformApi, type PlatformAgentTurnDetail } from "@/lib/platformApi";
import {
  opsBadgeDanger,
  opsBadgeOk,
  opsCard,
  opsLink,
  opsMuted,
  opsPage,
  opsSubtitle,
  opsTitle,
} from "@/components/platform-admin/opsStyles";

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export default function AgentTurnDetailPage() {
  const { id = "" } = useParams();

  const { data, isLoading, error } = useQuery({
    queryKey: ["platform-agent-turn", id],
    queryFn: () => platformApi.agentTurn(id),
    enabled: !!id,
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
      <div className="p-8 text-rose-600">{(error as Error)?.message || "Turn not found"}</div>
    );
  }

  const createdAt = when(data.created_at);
  const executions = Array.isArray(data.capability_executions) ? data.capability_executions : [];
  const runMeta = asRecord(data.run_metadata);
  const tenantId = data.restaurant || null;
  const userId = data.user || null;

  return (
    <div className={opsPage}>
      <OpsBackNav to="/admin/agent/turns" label="Answers" />

      <header>
        <h2 className={opsTitle}>One answer</h2>
        <p className={opsSubtitle}>
          {createdAt}, {channelName(data.channel)}, {data.total_ms ? `answered in ${duration(data.total_ms)}` : "answer time not measured"}
        </p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Info
          label="Person"
          value={userId ? personName(data.user_name) : "Unknown person"}
          link={userId ? `/admin/users/${userId}` : undefined}
        />
        <Info
          label="Business"
          value={data.restaurant_name || "No business"}
          link={tenantId ? `/admin/tenants/${tenantId}` : undefined}
        />
        <Info
          label="Chat"
          value={data.conversation_id ? "Open the whole chat" : "Not part of a chat"}
          link={
            data.conversation_id
              ? `/admin/agent/conversations/${encodeURIComponent(data.conversation_id)}`
              : undefined
          }
        />
        <Info label="What Miya understood" value={data.interpreted_intent || "Not recorded"} />
        <Info label="Tool used" value={data.primary_capability || "None"} />
        <Info label="Version" value={data.deploy_version || "Not recorded"} />
        <Info
          label="Result"
          value={
            data.execution_success === true
              ? "Worked"
              : data.execution_success === false
                ? "Failed"
                : "Unknown"
          }
        />
      </div>

      <section className={`${opsCard} p-5 space-y-3`}>
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">What they wrote</h3>
        <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap">
          {data.input_text || "Nothing typed"}
        </p>
      </section>

      <section className={`${opsCard} p-5 space-y-3`}>
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">What Miya answered</h3>
        <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap">
          {data.response_text || "No answer"}
        </p>
        {data.user_thumbs_up !== null && data.user_thumbs_up !== undefined ? (
          <p className={`text-xs ${opsMuted}`}>
            Their feedback: {data.user_thumbs_up ? "good answer" : "bad answer"}
            {data.user_feedback_text ? `. ${data.user_feedback_text}` : ""}
          </p>
        ) : null}
      </section>

      {executions.length > 0 ? (
        <section className={`${opsCard} p-5 space-y-4`}>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Tools Miya used ({executions.length})
          </h3>
          {executions.map((cap) => (
            <div
              key={cap.id}
              className="rounded-lg border border-slate-200 dark:border-slate-700 p-4 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-sm font-semibold">{cap.capability_name}</span>
                {cap.execution_success ? (
                  <span className={opsBadgeOk}>Worked</span>
                ) : cap.execution_success === false ? (
                  <span className={opsBadgeDanger}>Failed</span>
                ) : null}
              </div>
              <p className={`text-xs ${opsMuted}`}>
                Permission: {cap.authorization_result || "not recorded"}, {duration(cap.total_ms)}
                {cap.execution_error_code ? `, error ${cap.execution_error_code}` : ""}
              </p>
              {Object.keys(asRecord(cap.input_parameters)).length > 0 ? (
                <pre className="text-xs overflow-x-auto rounded bg-slate-50 dark:bg-slate-950 p-2 text-slate-600 dark:text-slate-400">
                  {JSON.stringify(cap.input_parameters, null, 2)}
                </pre>
              ) : null}
            </div>
          ))}
        </section>
      ) : null}

      {Object.keys(runMeta).length > 0 ? (
        <section className={`${opsCard} p-5 space-y-3`}>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Technical details</h3>
          <pre className="text-xs overflow-x-auto rounded bg-slate-50 dark:bg-slate-950 p-3 text-slate-600 dark:text-slate-400">
            {JSON.stringify(runMeta, null, 2)}
          </pre>
        </section>
      ) : null}
    </div>
  );
}

function Info({ label, value, link }: { label: string; value: string; link?: string }) {
  return (
    <div className={`${opsCard} px-4 py-3`}>
      <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
        {label}
      </p>
      {link ? (
        <Link to={link} className={`mt-1 block text-sm ${opsLink}`}>{value}</Link>
      ) : (
        <p className="mt-1 text-sm text-slate-900 dark:text-slate-100 break-all">{value}</p>
      )}
    </div>
  );
}

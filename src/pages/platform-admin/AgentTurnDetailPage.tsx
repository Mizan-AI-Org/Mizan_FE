import React from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { duration, when } from "@/lib/opsFormat";
import { opsUserMessagePlainText, plainMessage } from "@/lib/opsConversationMessage";
import { channelName, personName } from "@/lib/opsPeople";
import OpsBackNav from "@/components/platform-admin/OpsBackNav";
import { AnswerResult } from "@/pages/platform-admin/AgentTurnsPage";
import { PageState, Section, Status } from "@/components/platform-admin/opsUi";
import { platformApi } from "@/lib/platformApi";
import { opsBtnGhost, opsLink, opsMuted, opsPage, opsSubtitle, opsTitle } from "@/components/platform-admin/opsStyles";

const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

function Raw({ value }: { value: Record<string, unknown> }) {
  if (!Object.keys(value).length) return null;
  return <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-slate-50 p-3 text-xs text-slate-700 dark:bg-slate-950 dark:text-slate-300">{JSON.stringify(value, null, 2)}</pre>;
}

export default function AgentTurnDetailPage() {
  const { id = "" } = useParams();
  const { data: d, error, refetch } = useQuery({ queryKey: ["platform-agent-turn", id], queryFn: () => platformApi.agentTurn(id), enabled: !!id });
  if (!d || error) return <div className={opsPage}><PageState error={error} onRetry={refetch} /></div>;
  const tools = Array.isArray(d.capability_executions) ? d.capability_executions : [];
  const words = "whitespace-pre-wrap break-words text-base text-slate-800 dark:text-slate-100";
  return (
    <div className={opsPage}>
      <OpsBackNav to="/admin/agent/turns" label="Answers" />
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className={opsTitle}>One answer</h2>
          <p className={opsSubtitle}>
            {d.user ? <Link to={`/admin/users/${d.user}`} className={opsLink}>{personName(d.user_name)}</Link> : "Unknown person"}
            {d.restaurant ? <> at <Link to={`/admin/tenants/${d.restaurant}`} className={opsLink}>{d.restaurant_name || "a business without a name"}</Link></> : null}
            , {when(d.created_at)} on {channelName(d.channel)}
          </p>
          <div className="mt-2 flex flex-wrap gap-2"><AnswerResult ok={d.execution_success} />{d.corrected ? <Status tone="warn">Worth checking</Status> : null}</div>
        </div>
        {d.conversation_id ? <Link to={`/admin/agent/conversations/${encodeURIComponent(d.conversation_id)}`} className={opsBtnGhost}>Open the whole chat</Link> : null}
      </header>

      {d.problem || d.corrected ? (
        <Section title={d.problem ? "What went wrong" : "Why to check it"}>
          {d.problem ? (
            <>
              <p className="text-base font-semibold text-slate-900 dark:text-white">{d.problem}</p>
              {d.problem_meaning ? <p className="mt-1 max-w-prose text-slate-600 dark:text-slate-300">{d.problem_meaning}</p> : null}
            </>
          ) : (
            <p className="max-w-prose text-slate-700 dark:text-slate-200">The answer was sent, but Mizan added a correction to it, such as &quot;this is not done&quot;. Compare it with the question: sometimes the correction itself is the mistake.</p>
          )}
        </Section>
      ) : null}
      <Section title="What they wrote"><p className={words}>{opsUserMessagePlainText(d.input_text || "") || "Nothing typed"}</p></Section>
      <Section title="What Miya answered">
        <p className={words}>{plainMessage(d.response_text) || "No answer was recorded."}</p>
        <p className={`mt-4 ${opsMuted}`}>
          {d.total_ms ? `Answered in ${duration(d.total_ms)}.` : "The answer time was not measured."}
          {typeof d.user_thumbs_up === "boolean" ? ` They said it was a ${d.user_thumbs_up ? "good" : "bad"} answer${d.user_feedback_text ? `: ${d.user_feedback_text}` : "."}` : ""}
        </p>
      </Section>

      <details className="group">
        <summary className={`${opsBtnGhost} cursor-pointer list-none`}>Technical details, for a developer</summary>
        <div className="mt-4 space-y-6">
          <Section title="About this answer">
            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              {([["What Miya understood", d.interpreted_intent], ["Tool used", d.primary_capability], ["Error code", d.execution_error_code], ["Version", d.deploy_version], ["Answer number", d.id]] as const)
                .map(([label, value]) => <div key={label} className="min-w-0"><dt className={opsMuted}>{label}</dt><dd className="mt-0.5 break-all text-slate-900 dark:text-slate-100">{value || "None"}</dd></div>)}
            </dl>
          </Section>
          {tools.length ? (
            <Section title={`Tools Miya used: ${tools.length}`}>
              <ul className="space-y-5">
                {tools.map((t) => (
                  <li key={t.id} className="space-y-2">
                    <div className="flex flex-wrap items-center gap-3"><span className="break-all font-mono text-sm font-semibold">{t.capability_name}</span><AnswerResult ok={t.execution_success} /></div>
                    <p className={opsMuted}>Permission: {t.authorization_result || "not recorded"}, {duration(t.total_ms)}{t.execution_error_code ? `, error ${t.execution_error_code}` : ""}</p>
                    <Raw value={asRecord(t.input_parameters)} />
                  </li>
                ))}
              </ul>
            </Section>
          ) : null}
          {Object.keys(asRecord(d.run_metadata)).length ? <Section title="Everything recorded"><Raw value={asRecord(d.run_metadata)} /></Section> : null}
        </div>
      </details>
    </div>
  );
}

import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ChevronDown, Moon, Sunrise } from "lucide-react";
import OpsPagination from "@/components/platform-admin/OpsPagination";
import { dateRangeQueryParams, rangeForWindowPreset, type OpsWindowPreset } from "@/lib/opsDateRange";
import { dayLabel, plural } from "@/lib/opsFormat";
import { channelName, personName, plainWord } from "@/lib/opsPeople";
import { platformApi, type PlatformBriefing, type PlatformBriefingRecipient } from "@/lib/platformApi";
import { cn } from "@/lib/utils";
import { Choice, PageHeader, PageState, SearchBox, Section, Status, WINDOWS, opsWide } from "@/components/platform-admin/opsUi";
import { opsInput, opsLink, opsMuted } from "@/components/platform-admin/opsStyles";

const PAGE_SIZE = 25;

function SendStatus({ status }: { status: string }) {
  if (status === "sent") return <Status tone="ok">Sent</Status>;
  if (status === "no_recipients") return <Status tone="warn">Nobody to send it to</Status>;
  if (status === "generate_failed") return <Status tone="bad">Could not be written</Status>;
  return <Status tone="bad">{plainWord(status)}</Status>;
}

function audienceLine(row: PlatformBriefing) {
  const parts: string[] = [];
  if (row.super_admin_count) {
    parts.push(`${row.super_admin_count} super admin${row.super_admin_count === 1 ? "" : "s"}`);
  }
  if (row.admin_count) parts.push(`${row.admin_count} admin${row.admin_count === 1 ? "" : "s"}`);
  if (row.owner_count) parts.push(`${row.owner_count} owner${row.owner_count === 1 ? "" : "s"}`);
  if (row.manager_count) parts.push(`${row.manager_count} manager${row.manager_count === 1 ? "" : "s"}`);
  return parts.join(", ") || "Nobody received it";
}

function RecipientRow({ person }: { person: PlatformBriefingRecipient }) {
  const name = personName(person.name);
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 py-2 first:border-t-0 dark:border-slate-800">
      <div className="min-w-0">
        {person.user_id ? <Link to={`/admin/users/${person.user_id}`} className={opsLink}>{name}</Link> : name}
        <p className={opsMuted}>{plainWord(person.role)}</p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {Object.entries(person.channels || {}).map(([channel, outcome]) => (
          <Status key={channel} tone={outcome.toLowerCase() === "sent" ? "ok" : "bad"}>{channelName(channel)}: {outcome.toLowerCase().replace(/_/g, " ")}</Status>
        ))}
      </div>
    </li>
  );
}

function BriefingRow({ row }: { row: PlatformBriefing }) {
  const [open, setOpen] = useState(false);
  const Icon = row.kind === "evening" ? Moon : Sunrise;
  const preview = (row.body || row.error || "").replace(/\s+/g, " ").trim();
  return (
    <li className="border-t border-slate-100 py-4 first:border-t-0 dark:border-slate-800">
      <div className="flex items-start gap-3">
        <Icon className="mt-0.5 h-5 w-5 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Link to={`/admin/tenants/${row.restaurant_id}`} className={opsLink}>{row.restaurant_name || "Business without a name"}</Link>
            <SendStatus status={row.status} />
          </div>
          <p className={cn(opsMuted, "mt-1")}>{row.kind_label}, {row.local_date ? dayLabel(row.local_date) : "no date"}. {audienceLine(row)}.</p>
          {open ? null : <p className="mt-2 line-clamp-1 text-sm text-slate-600 dark:text-slate-300">{preview || "The text was not kept."}</p>}
        </div>
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}
          className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-sm font-semibold text-[var(--ops-ink)] hover:underline">
          {open ? "Close" : "Read"}<ChevronDown className={cn("h-4 w-4", open && "rotate-180")} aria-hidden />
        </button>
      </div>
      {open ? (
        <div className="mt-3 space-y-4 sm:pl-8">
          <p className="max-w-prose whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-800 dark:text-slate-100">
            {row.body || row.error || "The text of this briefing was not kept."}
          </p>
          <div>
            <h4 className="mb-1 text-sm font-semibold text-slate-900 dark:text-white">Sent to</h4>
            {row.recipients.length
              ? <ul>{row.recipients.map((person) => <RecipientRow key={`${person.user_id}-${person.role}`} person={person} />)}</ul>
              : <p className={opsMuted}>Nobody.</p>}
          </div>
        </div>
      ) : null}
    </li>
  );
}

export default function BriefingsPage() {
  const [kind, setKind] = useState("");
  const [role, setRole] = useState("");
  const [q, setQ] = useState("");
  const [span, setSpan] = useState<OpsWindowPreset>("");
  const [page, setPage] = useState(1);
  const { dateFrom, dateTo } = rangeForWindowPreset(span);
  const { data: d, error, isFetching, refetch } = useQuery({
    queryKey: ["platform-briefings", kind, role, q, span, page],
    queryFn: () => platformApi.briefings({
      ...(kind ? { kind } : {}), ...(role ? { role } : {}), ...(q ? { q } : {}), ...dateRangeQueryParams(dateFrom, dateTo),
      page: String(page), page_size: String(PAGE_SIZE),
    }),
    placeholderData: (old) => old,
  });
  if (!d || error) return <div className={opsWide}><PageState error={error} onRetry={refetch} /></div>;
  return (
    <div className={opsWide}>
      <PageHeader title="Briefings">The morning and evening summaries Mizan sends to owners and managers.</PageHeader>
      <Section title={plural(d.count, "briefing")} action={
        <div className="flex flex-wrap items-center gap-2">
          <SearchBox label="Search briefings" placeholder="Business or words in the text" onSearch={(words) => { setQ(words); setPage(1); }} />
          <Choice<OpsWindowPreset> label="Period" value={span} onChange={(v) => { setSpan(v); setPage(1); }} options={[...WINDOWS]} />
          <select value={kind} onChange={(e) => { setKind(e.target.value); setPage(1); }} className={opsInput} aria-label="Morning or evening">
            <option value="">Morning and evening</option><option value="morning">Morning</option><option value="evening">Evening</option>
          </select>
          <select value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }} className={opsInput} aria-label="Sent to">
            <option value="">Everyone</option><option value="SUPER_ADMIN">Super admins</option><option value="ADMIN">Admins</option>
            <option value="OWNER">Owners</option><option value="MANAGER">Managers</option>
          </select>
        </div>
      }>
        {d.results.length
          ? <ul className={cn(isFetching && "opacity-60")}>{d.results.map((row) => <BriefingRow key={row.id} row={row} />)}</ul>
          : <p className="px-1 py-6 text-center text-sm text-slate-500 dark:text-slate-400">No briefing matches.</p>}
        <OpsPagination page={page} pageSize={PAGE_SIZE} total={d.count} onPageChange={setPage} />
      </Section>
    </div>
  );
}

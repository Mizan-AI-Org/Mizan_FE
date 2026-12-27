import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, CheckCircle2, CircleDashed, HelpCircle, Loader2, XCircle, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Use } from "@/lib/opsApi";
import { ago, when } from "@/lib/opsFormat";
import { personName } from "@/lib/opsPeople";
import { opsBtnGhost, opsCard, opsInput, opsLink, opsMuted, opsSubtitle, opsTitle } from "@/components/platform-admin/opsStyles";

export const opsWide = "mx-auto max-w-7xl space-y-6 p-4 sm:p-8";

export function PageHeader({ title, children, updatedAt, actions }: {
  title: string; children?: React.ReactNode; updatedAt?: string; actions?: React.ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0 max-w-2xl">
        <h2 className={opsTitle}>{title}</h2>
        {children ? <p className={opsSubtitle}>{children}</p> : null}
        {updatedAt ? <p className={cn(opsMuted, "mt-1")}>Updated {when(updatedAt)}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

/** Loading and failure look the same on every page, and a failure never leaves old-looking numbers behind. */
export function PageState({ error, onRetry }: { error?: unknown; onRetry?: () => void }) {
  if (error) {
    return (
      <div role="alert" className={cn(opsCard, "space-y-3 p-6")}>
        <p className="font-semibold text-slate-900 dark:text-white">This page could not load its numbers.</p>
        <p className="text-sm text-slate-600 dark:text-slate-300">{(error as Error).message}</p>
        {onRetry ? <button type="button" className={opsBtnGhost} onClick={onRetry}>Try again</button> : null}
      </div>
    );
  }
  return (
    <div className="flex h-48 items-center justify-center" role="status" aria-label="Loading">
      <Loader2 className="h-6 w-6 animate-spin text-[var(--ops-ink)]" />
    </div>
  );
}

export function Section({ title, note, action, children, className }: {
  title: string; note?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string;
}) {
  return (
    <section className={cn(opsCard, "min-w-0 p-4 sm:p-6", className)}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <div className="min-w-0">
          <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{title}</h3>
          {note ? <p className="mt-0.5 max-w-prose text-sm text-slate-600 dark:text-slate-300">{note}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/** One number with what it means. The meaning is always on screen, never behind a hover. */
export function Stat({ label, value, meaning, to, tone }: {
  label: string; value: React.ReactNode; meaning: React.ReactNode; to?: string; tone?: "bad" | "warn";
}) {
  const body = (
    <>
      <p className="text-sm font-medium text-slate-600 dark:text-slate-300">{label}</p>
      <p
        className={cn(
          "mt-1 break-words text-2xl font-bold tabular-nums tracking-tight",
          tone === "bad" ? "text-rose-700 dark:text-rose-400"
          : tone === "warn" ? "text-amber-700 dark:text-amber-300"
          : "text-slate-900 dark:text-white",
        )}
      >
        {value}
      </p>
      <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{meaning}</p>
    </>
  );
  const shape = "block min-w-0 rounded-lg bg-slate-50 p-4 dark:bg-slate-800/50";
  if (!to) return <div className={shape}>{body}</div>;
  return (
    <Link
      to={to}
      className={cn(shape, "transition-colors hover:bg-[var(--ops-soft)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--ops-ink)] dark:hover:bg-slate-800")}
    >
      {body}
    </Link>
  );
}

export function Stats({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{children}</div>;
}

export type Tone = "ok" | "warn" | "bad" | "off" | "unknown";
const TONES: Record<Tone, { icon: LucideIcon; className: string }> = {
  ok: { icon: CheckCircle2, className: "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300" },
  warn: { icon: AlertTriangle, className: "bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200" },
  bad: { icon: XCircle, className: "bg-rose-50 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300" },
  off: { icon: CircleDashed, className: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300" },
  unknown: { icon: HelpCircle, className: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200" },
};

/** Status is always an icon and a word, so it never depends on seeing the colour. */
export function Status({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  const { icon: Icon, className } = TONES[tone];
  return (
    <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold", className)}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
      {children}
    </span>
  );
}

export type Column<T> = {
  head: string; cell: (row: T) => React.ReactNode; right?: boolean; className?: string;
};

/** A table on a computer, a stack of labelled cards on a phone: nothing scrolls sideways. */
export function OpsTable<T>({ columns, rows, rowKey, empty, busy }: {
  columns: Column<T>[]; rows: T[]; rowKey: (row: T) => string; empty: string; busy?: boolean;
}) {
  if (!rows.length) {
    return <p className="px-1 py-8 text-center text-base text-slate-500 dark:text-slate-400">{empty}</p>;
  }
  return (
    <table className={cn("block w-full text-left text-[15px] md:table", busy && "opacity-60")}>
      <thead className="hidden md:table-header-group">
        <tr>
          {columns.map((c) => (
            <th key={c.head} scope="col" className={cn("px-3 pb-2 text-sm font-semibold text-slate-500 dark:text-slate-400", c.right && "text-right")}>
              {c.head}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="block md:table-row-group">
        {rows.map((row) => (
          <tr key={rowKey(row)} className="block border-t border-slate-100 py-3 dark:border-slate-800 md:table-row md:py-0">
            {columns.map((c, i) => (
              <td
                key={c.head}
                className={cn(
                  "block px-1 py-1 text-slate-700 dark:text-slate-200 md:table-cell md:px-3 md:py-3 md:align-top",
                  i > 0 && "flex items-start justify-between gap-4 md:table-cell",
                  c.right && "tabular-nums md:text-right",
                  c.className,
                )}
              >
                {i > 0 ? <span className="shrink-0 text-sm text-slate-500 dark:text-slate-400 md:hidden">{c.head}</span> : null}
                <div className={cn("min-w-0 break-words", i > 0 && "text-right md:text-left", c.right && "md:text-right")}>{c.cell(row)}</div>
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Choice<T extends string | number>({ label, value, options, onChange }: {
  label: string; value: T; options: { value: NoInfer<T>; label: string }[]; onChange: (value: NoInfer<T>) => void;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex flex-wrap rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn(
            "rounded-md px-3 py-1.5 text-sm font-medium",
            o.value === value
              ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
              : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export const PERIODS = [
  { value: 1, label: "Today" }, { value: 7, label: "7 days" }, { value: 30, label: "30 days" }, { value: 90, label: "90 days" },
];
export const periodText = (days: number) => (days === 1 ? "today" : `the last ${days} days, today included`);

export function When({ at }: { at: string | null | undefined }) {
  if (!at) return <span className="text-slate-500 dark:text-slate-400">Never</span>;
  return <time dateTime={at} title={new Date(at).toLocaleString("en-GB")}>{ago(at)}</time>;
}

/** The person's answer to "how is this business doing?", in words that need no explaining. */
export const USE: Record<Use, { tone: Tone; word: string }> = {
  using: { tone: "ok", word: "Using it" }, stopped: { tone: "bad", word: "Stopped using it" }, never: { tone: "warn", word: "Never started" },
  new: { tone: "off", word: "Just joined" }, closed: { tone: "off", word: "Closed" },
};

export function More({ label, children }: { label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="text-sm font-semibold text-[var(--ops-ink)] hover:underline">
        {open ? "Hide" : label}
      </button>
      {open ? <div className="mt-2">{children}</div> : null}
    </div>
  );
}

/** A person in a list: the name and, right under it, the business. Never an email or a phone number. */
export function Person({ id, name, businessId, business, team }: {
  id?: string | null; name?: string | null; businessId?: string | null; business?: string | null; team?: boolean;
}) {
  const shown = id ? personName(name) : "Unknown person";
  return (
    <div className="min-w-0">
      {id ? <Link to={`/admin/users/${id}`} className={cn(opsLink, "break-words")}>{shown}</Link> : <span>{shown}</span>}
      <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
        {businessId
          ? <Link to={`/admin/tenants/${businessId}`} className="break-words font-medium hover:underline">{business || "Business without a name"}</Link>
          : team ? "Mizan team" : "No business"}
      </p>
    </div>
  );
}

/** Search while typing, without a request for every letter. */
export function SearchBox({ label, placeholder, onSearch, className }: {
  label: string; placeholder: string; onSearch: (words: string) => void; className?: string;
}) {
  const [typed, setTyped] = useState<string | null>(null);
  useEffect(() => {
    if (typed === null) return;
    const timer = setTimeout(() => onSearch(typed.trim()), 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new word starts a search
  }, [typed]);
  return (
    <input type="search" value={typed ?? ""} onChange={(e) => setTyped(e.target.value)} placeholder={placeholder} aria-label={label}
      className={cn(opsInput, "w-full sm:w-72", className)} />
  );
}

export const WINDOWS = [
  { value: "", label: "All time" }, { value: "7", label: "7 days" }, { value: "30", label: "30 days" }, { value: "90", label: "90 days" },
] as const;

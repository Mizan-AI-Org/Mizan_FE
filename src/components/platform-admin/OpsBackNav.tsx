import React from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

/** Shared back control for Platform Admin detail pages. */
export default function OpsBackNav({
  to,
  label,
}: {
  to: string;
  label: string;
}) {
  return (
    <Link
      to={to}
      className="group inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-card px-3 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:border-[var(--ops-ink)] hover:text-[var(--ops-ink)] dark:border-slate-600 dark:text-slate-200"
    >
      <ArrowLeft className="h-4 w-4 text-slate-400 transition-transform group-hover:-translate-x-0.5 group-hover:text-[var(--ops-ink)] dark:text-slate-500" />
      <span>Back to {label}</span>
    </Link>
  );
}

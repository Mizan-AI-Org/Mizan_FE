import React from "react";
import { Link } from "react-router-dom";
import type { NavPage, NavSection } from "@/components/platform-admin/opsNav";
import { cn } from "@/lib/utils";

/** The pages that belong together, always in sight. They wrap on a phone instead of scrolling sideways. */
export function OpsTabs({ section, page }: { section: NavSection; page: NavPage }) {
  if (section.pages.length < 2) return null;
  return (
    <nav aria-label={section.label} className="mx-auto flex max-w-7xl flex-wrap gap-1 px-3 pt-4 sm:px-7 sm:pt-6">
      {section.pages.map((p) => (
        <Link
          key={p.to}
          to={p.to}
          aria-current={p === page ? "page" : undefined}
          className={cn(
            "rounded-lg px-2.5 py-2 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--ops-ink)] sm:px-3.5",
            p === page
              ? "bg-[var(--ops-soft)] text-[var(--ops-ink)]"
              : "text-slate-600 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white",
          )}
        >
          {p.label}
        </Link>
      ))}
    </nav>
  );
}

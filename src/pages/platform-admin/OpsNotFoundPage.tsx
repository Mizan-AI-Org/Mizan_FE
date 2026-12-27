import React from "react";
import { Link } from "react-router-dom";
import { ALL_PAGES } from "@/components/platform-admin/opsNav";
import { PageHeader, Section, opsWide } from "@/components/platform-admin/opsUi";
import { opsLink } from "@/components/platform-admin/opsStyles";

/** An admin address that does not exist: say so, and show where everything is. */
export default function OpsNotFoundPage() {
  return (
    <div className={opsWide}>
      <PageHeader title="This page does not exist">The address may be old or mistyped. Search at the top, or pick a page below.</PageHeader>
      <Section title="Every page">
        <ul className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
          {ALL_PAGES().map(({ section, page }) => (
            <li key={page.to}>
              <Link to={page.to} className={opsLink}>{section.pages.length > 1 && page.label !== "Overview" ? page.label : page.to === "/admin/technology" ? "Today in Technology" : section.label}</Link>
              <p className="text-sm text-slate-600 dark:text-slate-300">{page.about}</p>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}

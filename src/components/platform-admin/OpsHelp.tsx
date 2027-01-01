import React from "react";
import { useLocation } from "react-router-dom";
import { NAV_GROUPS, locate } from "@/components/platform-admin/opsNav";
import { OpsDialog } from "@/components/platform-admin/OpsDialog";
import { opsBtnPrimary } from "@/components/platform-admin/opsStyles";

const WORDS = [
  ["Business", "a customer of Mizan, such as a restaurant."],
  ["Miya", "the assistant people write to on WhatsApp and in the app."],
  ["Briefing", "the summary owners and managers get each morning and evening."],
  ["Signup", "a new business waiting for your approval before they can use Mizan."],
];

export function OpsHelp({ onClose }: { onClose: () => void }) {
  const { group, page } = locate(useLocation().pathname);
  return (
    <OpsDialog title="Help" onClose={onClose} wide>
      <div className="space-y-6">
        <section>
          <h3 className="font-semibold">This page: {page.label}</h3>
          <p className="mt-1 text-slate-700 dark:text-slate-200">{page.about}</p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Section: {group.label}</p>
        </section>
        <section>
          <h3 className="mb-3 font-semibold">Menu at a glance</h3>
          <ul className="space-y-4 text-sm text-slate-700 dark:text-slate-200">
            {NAV_GROUPS.map((g) => (
              <li key={g.id}>
                <strong className="text-slate-900 dark:text-white">{g.label}</strong>
                <ul className="mt-1 list-inside list-disc space-y-0.5 text-slate-600 dark:text-slate-300">
                  {g.pages.map((p) => (
                    <li key={p.to}>{p.label}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h3 className="font-semibold">Words you will see</h3>
          <ul className="mt-1 space-y-1 text-sm text-slate-700 dark:text-slate-200">
            {WORDS.map(([word, meaning]) => (
              <li key={word}>
                <strong>{word}</strong>: {meaning}
              </li>
            ))}
          </ul>
        </section>
        <p className="text-sm text-slate-700 dark:text-slate-200">
          Use the search box at the top (⌘K) to jump to a page. Reading a page never changes anything — only buttons do, and destructive actions ask you first.
        </p>
        <button type="button" className={opsBtnPrimary} onClick={onClose}>
          Close
        </button>
      </div>
    </OpsDialog>
  );
}
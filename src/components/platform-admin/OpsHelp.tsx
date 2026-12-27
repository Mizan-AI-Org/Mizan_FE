import React from "react";
import { Link, useLocation } from "react-router-dom";
import { SIDE_IDS, SIDES, homeOf, locate } from "@/components/platform-admin/opsNav";
import { OpsDialog } from "@/components/platform-admin/OpsDialog";
import { opsBtnPrimary, opsLink } from "@/components/platform-admin/opsStyles";

/** What the two sides are for. The same words on the first visit and behind the "?". */
export function TwoSides({ onOpen }: { onOpen?: () => void }) {
  return (
    <div className="grid gap-6 sm:grid-cols-2">
      {SIDE_IDS.map((side) => (
        <div key={side}>
          <Link to={homeOf(side)} onClick={onOpen} className={`${opsLink} text-lg`}>{SIDES[side].label}</Link>
          <p className="mt-1 text-sm text-slate-700 dark:text-slate-200">{SIDES[side].about}</p>
          <ul className="mt-3 space-y-1.5 text-sm text-slate-600 dark:text-slate-300">
            {SIDES[side].sections.map(({ id, label, about, icon: Icon }) => (
              <li key={id} className="flex gap-2.5">
                <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                <span><strong className="font-semibold text-slate-900 dark:text-white">{label}</strong>: {about}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

const WORDS = [
  ["Business", "a customer of Mizan, such as a restaurant."],
  ["Miya", "the assistant people write to on WhatsApp and in the app."],
  ["Briefing", "the summary owners and managers get each morning and evening."],
];

export function OpsHelp({ onClose }: { onClose: () => void }) {
  const { section, page } = locate(useLocation().pathname);
  return (
    <OpsDialog title="Help" onClose={onClose} wide>
      <div className="space-y-6">
        <section>
          <h3 className="font-semibold">This page: {page.label === "Overview" ? section.label : page.label}</h3>
          <p className="mt-1 text-slate-700 dark:text-slate-200">{page.about}</p>
        </section>
        <section>
          <h3 className="mb-3 font-semibold">The two sides</h3>
          <TwoSides onOpen={onClose} />
        </section>
        <section>
          <h3 className="font-semibold">Words you will see</h3>
          <ul className="mt-1 space-y-1 text-sm text-slate-700 dark:text-slate-200">
            {WORDS.map(([word, meaning]) => <li key={word}><strong>{word}</strong>: {meaning}</li>)}
          </ul>
        </section>
        <p className="text-sm text-slate-700 dark:text-slate-200">Looking for a business, a person or a page? Use the search box at the top. Reading a page never changes anything: only buttons do, and the ones that are hard to undo ask you first.</p>
        <button type="button" className={opsBtnPrimary} onClick={onClose}>Close</button>
      </div>
    </OpsDialog>
  );
}

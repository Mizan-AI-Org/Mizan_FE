import React, { useEffect, useId, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Building2, FileText, Search, User, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { opsGet, type FoundInAdmin } from "@/lib/opsApi";
import { NO_NAME, personName } from "@/lib/opsPeople";
import { ALL_PAGES, SIDES } from "@/components/platform-admin/opsNav";
import { opsInput } from "@/components/platform-admin/opsStyles";

type Hit = { to: string; title: string; note: string; icon: LucideIcon };

export function pageHits(words: string): Hit[] {
  const parts = words.toLowerCase().split(/\s+/).filter(Boolean);
  if (!parts.length) return [];
  const score = (label: string) => (label.toLowerCase().startsWith(parts[0]) ? 0 : 1);
  return ALL_PAGES()
    .filter(({ section, page }) => parts.every((w) => `${page.label} ${section.label} ${page.about}`.toLowerCase().includes(w)))
    .sort((a, b) => score(a.page.label) - score(b.page.label)).slice(0, 5)
    .map(({ side, section, page }) => ({ to: page.to, title: page.label === "Overview" ? section.label : page.label, note: `Page in ${SIDES[side].label}`, icon: FileText }));
}

/** One box for businesses, people and pages. People are a name and a business, never an email or a phone number. */
export function OpsSearch({ className }: { className?: string }) {
  const navigate = useNavigate();
  const listId = useId();
  const box = useRef<HTMLDivElement>(null);
  const [typed, setTyped] = useState("");
  const [words, setWords] = useState("");
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  useEffect(() => {
    const timer = setTimeout(() => setWords(typed.trim()), 250);
    return () => clearTimeout(timer);
  }, [typed]);
  useEffect(() => {
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, []);
  const { data, error, isFetching } = useQuery({
    queryKey: ["ops-search", words], queryFn: () => opsGet<FoundInAdmin>("search", { q: words }), enabled: words.length >= 2, staleTime: 30_000,
  });
  const waiting = typed.trim() !== words || isFetching;
  const hits: Hit[] = typed.trim().length < 2 ? [] : [
    ...(waiting ? [] : data?.businesses ?? []).map((b) => ({ to: `/admin/tenants/${b.id}`, title: b.name, note: "Business", icon: Building2 })),
    ...(waiting ? [] : data?.people ?? []).map((p) => {
      const name = personName(p.name);
      return { to: `/admin/users/${p.id}`, title: name === NO_NAME ? "Person without a name" : name, note: `${p.business || "No business"}${p.is_active ? "" : ", disabled"}`, icon: User };
    }),
    ...pageHits(typed),
  ];
  const chosen = Math.min(at, hits.length - 1);
  const go = (hit?: Hit) => {
    if (!hit) return;
    setOpen(false);
    setTyped("");
    navigate(hit.to);
  };
  const showing = open && typed.trim().length >= 2;
  return (
    <div ref={box} role="search" className={cn("relative", className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500 dark:text-slate-400" aria-hidden />
      <input
        type="search" role="combobox" aria-label="Find a business, a person or a page" placeholder="Find a business, person or page"
        aria-expanded={showing} aria-controls={listId} aria-autocomplete="list" autoComplete="off"
        aria-activedescendant={showing && hits.length ? `${listId}-${chosen}` : undefined}
        value={typed} onFocus={() => setOpen(true)} onChange={(e) => { setTyped(e.target.value); setAt(0); setOpen(true); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && hits.length) { e.preventDefault(); setOpen(true); setAt((chosen + 1) % hits.length); }
          else if (e.key === "ArrowUp" && hits.length) { e.preventDefault(); setAt((chosen - 1 + hits.length) % hits.length); }
          else if (e.key === "Enter" && showing) { e.preventDefault(); go(hits[chosen]); }
          else if (e.key === "Escape") setOpen(false);
          else if (e.key === "Tab") setOpen(false);
        }}
        className={cn(opsInput, "w-full pl-9 dark:placeholder:text-slate-400 placeholder:text-slate-500")}
      />
      {showing ? (
        <div className="absolute inset-x-0 top-full z-50 mt-1 max-h-[70dvh] overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg dark:border-slate-700 dark:bg-slate-900">
          <ul id={listId} role="listbox" aria-label="Results">
            {hits.map((hit, i) => (
              <li key={`${hit.to}-${i}`} id={`${listId}-${i}`} role="option" aria-selected={i === chosen}
                onPointerMove={() => setAt(i)} onClick={() => go(hit)}
                className={cn("flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5", i === chosen && "bg-slate-100 dark:bg-slate-800")}>
                <hit.icon className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden />
                <span className="min-w-0">
                  <span className="block break-words font-medium text-slate-900 dark:text-white">{hit.title}</span>
                  <span className="block text-sm text-slate-600 dark:text-slate-300">{hit.note}</span>
                </span>
              </li>
            ))}
          </ul>
          <p role="status" className={cn("px-3 text-sm text-slate-600 dark:text-slate-300", hits.length && !waiting && !error ? "sr-only" : "py-2.5")}>
            {error ? "The search is not working right now. Try again." : waiting ? "Searching" : hits.length ? `${hits.length} found` : "Nothing found. Try another spelling."}
          </p>
        </div>
      ) : null}
    </div>
  );
}

import React, { useState } from "react";
import { useLocation } from "react-router-dom";
import * as Radix from "@radix-ui/react-dialog";
import { Loader2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { locate } from "@/components/platform-admin/opsNav";
import { opsBad, opsBtnDanger, opsBtnGhost, opsBtnPrimary, opsInput } from "@/components/platform-admin/opsStyles";

/** The admin's one dialog. It opens outside the page, so it carries the side's colour with it. */
export function OpsDialog({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  const { group } = locate(useLocation().pathname);
  return (
    <Radix.Root open onOpenChange={(open) => { if (!open) onClose(); }}>
      <Radix.Portal>
        <Radix.Overlay className="fixed inset-0 z-[3000] bg-slate-950/60" />
        <Radix.Content aria-describedby={undefined} data-nav-group={group.id}
          className={cn("ops fixed left-1/2 top-1/2 z-[3001] max-h-[90dvh] w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl bg-white p-5 text-slate-900 shadow-xl dark:bg-slate-900 dark:text-slate-100 sm:p-7", wide ? "max-w-2xl" : "max-w-lg")}>
          <div className="mb-4 flex items-start justify-between gap-4">
            <Radix.Title className="text-xl font-bold tracking-tight">{title}</Radix.Title>
            <Radix.Close aria-label="Close" className="-mr-2 -mt-1 rounded-lg p-2 text-slate-600 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--ops-ink)] dark:text-slate-300 dark:hover:bg-slate-800">
              <X className="h-5 w-5" aria-hidden />
            </Radix.Close>
          </div>
          {children}
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}

/** Asks before something that is hard to undo. `typeToConfirm` is for what can never be undone; `field` asks for a note. */
export function ConfirmDialog({ title, children, action, danger, busy, error, typeToConfirm, field, onConfirm, onClose }: {
  title: string; children: React.ReactNode; action: string; danger?: boolean; busy?: boolean; error?: unknown;
  typeToConfirm?: string; field?: string; onConfirm: (typed: string) => void; onClose: () => void;
}) {
  const [typed, setTyped] = useState("");
  const asks = typeToConfirm ?? field;
  return (
    <OpsDialog title={title} onClose={() => { if (!busy) onClose(); }}>
      <form onSubmit={(e) => { e.preventDefault(); onConfirm(typed.trim()); }}>
        <div className="space-y-3 text-base text-slate-700 dark:text-slate-200">{children}</div>
        {asks ? (
          <label className="mt-4 block text-sm font-medium text-slate-700 dark:text-slate-200">
            {typeToConfirm ? <>Type <strong className="text-slate-950 dark:text-white">{typeToConfirm}</strong> to confirm</> : field}
            <input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" spellCheck={false} className={cn(opsInput, "mt-1.5 w-full")} />
          </label>
        ) : null}
        {error ? <p role="alert" className={cn(opsBad, "mt-4")}>{(error as Error).message}</p> : null}
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className={opsBtnGhost} disabled={busy} onClick={onClose}>Cancel</button>
          <button type="submit" className={danger ? opsBtnDanger : opsBtnPrimary} disabled={busy || (!!typeToConfirm && typed.trim() !== typeToConfirm.trim())}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}{action}
          </button>
        </div>
      </form>
    </OpsDialog>
  );
}

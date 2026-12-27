import React, { useState } from "react";
import { personName } from "@/lib/opsPeople";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { opsGet, opsPost, type Paged, type ServerError } from "@/lib/opsApi";
import { count } from "@/lib/opsFormat";
import { Choice, More, OpsTable, PageHeader, PageState, Section, Status, When, opsWide } from "@/components/platform-admin/opsUi";
import OpsPagination from "@/components/platform-admin/OpsPagination";
import { opsBtnGhost, opsMuted } from "@/components/platform-admin/opsStyles";

const SOURCES: Record<string, string> = { web: "Web server", worker: "Background worker", turns: "WhatsApp worker" };

export default function ErrorsPage() {
  const [open, setOpen] = useState<"1" | "0">("1");
  const [page, setPage] = useState(1);
  const client = useQueryClient();
  const { data: d, error, refetch, isFetching } = useQuery({
    queryKey: ["ops-errors", open, page], queryFn: () => opsGet<Paged<ServerError>>("errors", { open, page }), placeholderData: (old) => old,
  });
  const fix = useMutation({ mutationFn: (id: string) => opsPost(`errors/${id}/resolve`), onSuccess: () => client.invalidateQueries({ queryKey: ["ops-errors"] }) });
  if (!d || error) return <div className={opsWide}><PageState error={error} onRetry={refetch} /></div>;
  return (
    <div className={opsWide}>
      <PageHeader title="Server errors" updatedAt={d.updated_at} actions={
        <Choice label="Show" value={open} onChange={(v) => { setOpen(v); setPage(1); }} options={[{ value: "1", label: "Not fixed" }, { value: "0", label: "All" }]} />
      }>
        Mistakes in Mizan's own code, on the server and in background work. The same error is shown once with how often it happened. Names, phone numbers and keys are removed.
      </PageHeader>
      <Section title={open === "1" ? "Not fixed yet" : "Every error, last 90 days"}>
        <OpsTable rows={d.results} rowKey={(e) => e.id} busy={isFetching} empty={open === "1" ? "Nothing to fix. No server error is waiting." : "No errors in 90 days."} columns={[
          { head: "Error", className: "md:max-w-md", cell: (e) => (
            <div className="space-y-1">
              <p className="break-words font-semibold text-slate-900 dark:text-white">{e.title}</p>
              {e.exception ? <p className="break-words text-sm">{e.exception}</p> : null}
              <p className={`${opsMuted} break-all`}>{e.location}</p>
              {e.trace ? <More label="Where in the code"><pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-slate-50 p-3 text-xs dark:bg-slate-800">{e.trace}</pre></More> : null}
            </div>
          ) },
          { head: "From", cell: (e) => SOURCES[e.source] ?? e.source },
          { head: "Times", right: true, cell: (e) => count(e.count) },
          { head: "First", cell: (e) => <When at={e.first_seen} /> },
          { head: "Last", cell: (e) => <When at={e.last_seen} /> },
          { head: "Fixed", cell: (e) => e.resolved_at
            ? <div><Status tone="ok">Fixed</Status><p className={opsMuted}>{personName(e.resolved_by)}</p></div>
            : <button type="button" className={opsBtnGhost} disabled={fix.isPending} onClick={() => fix.mutate(e.id)}>Mark as fixed</button> },
        ]} />
        <OpsPagination page={d.page} pageSize={d.page_size} total={d.count} onPageChange={setPage} />
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">An error marked as fixed comes back here if it happens again.</p>
      </Section>
    </div>
  );
}

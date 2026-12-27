import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { platformApi } from "@/lib/platformApi";
import { plural } from "@/lib/opsFormat";
import { plainWord } from "@/lib/opsPeople";
import OpsPagination from "@/components/platform-admin/OpsPagination";
import { Choice, OpsTable, PageHeader, PageState, Person, SearchBox, Section, Status, opsWide } from "@/components/platform-admin/opsUi";
import { opsBadgeViolet, opsBtnGhost } from "@/components/platform-admin/opsStyles";

const PAGE_SIZE = 20;
type StatusFilter = "active" | "inactive" | "all";

export default function UsersPage() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<StatusFilter>("active");
  const [page, setPage] = useState(1);
  const client = useQueryClient();
  const { data: d, error, isFetching, refetch } = useQuery({
    queryKey: ["platform-users", q, status, page],
    queryFn: () => platformApi.users({ ...(q ? { q } : {}), status, page: String(page), page_size: String(PAGE_SIZE) }),
    placeholderData: (old) => old,
  });
  const toggle = useMutation({
    mutationFn: ({ id, is_active }: { id: string; is_active: boolean }) => platformApi.patchUser(id, { is_active }),
    onSuccess: () => client.invalidateQueries({ queryKey: ["platform-users"] }),
  });
  if (!d || error) return <div className={opsWide}><PageState error={error} onRetry={refetch} /></div>;
  return (
    <div className={opsWide}>
      <PageHeader title="People">Everyone with an account, and the business they belong to. Contact details are on each person's own page.</PageHeader>
      <Section title={plural(d.count, "person", "people")} action={
        <div className="flex flex-wrap items-center gap-2">
          <SearchBox label="Search people" placeholder="Name, email or phone" onSearch={(words) => { setQ(words); setPage(1); }} />
          <Choice label="Account" value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={[
            { value: "active", label: "Active" }, { value: "inactive", label: "Disabled" }, { value: "all", label: "All" },
          ]} />
        </div>
      }>
        {toggle.error ? <p role="alert" className="mb-3 text-sm text-rose-700 dark:text-rose-400">{(toggle.error as Error).message}</p> : null}
        <OpsTable rows={d.results} rowKey={(u) => u.id} busy={isFetching} empty="Nobody matches." columns={[
          { head: "Person", cell: (u) => (
            <Person id={u.id} name={`${u.first_name} ${u.last_name}`} businessId={u.restaurant} business={u.restaurant_name}
              team={u.is_platform_operator || u.is_staff} />
          ) },
          { head: "Role", cell: (u) => (
            <span className="inline-flex flex-wrap items-center gap-2">
              {u.is_platform_operator || u.is_staff ? "Mizan operator" : plainWord(u.role)}
              {u.is_superuser ? <span className={opsBadgeViolet}>Full access</span> : null}
            </span>
          ) },
          { head: "Account", cell: (u) => <Status tone={u.is_active ? "ok" : "off"}>{u.is_active ? "Active" : "Disabled"}</Status> },
          { head: "Change", right: true, cell: (u) => (
            <button type="button" className={opsBtnGhost} disabled={toggle.isPending} onClick={() => toggle.mutate({ id: u.id, is_active: !u.is_active })}>
              {u.is_active ? "Disable" : "Enable"}
            </button>
          ) },
        ]} />
        <OpsPagination page={page} pageSize={PAGE_SIZE} total={d.count} onPageChange={setPage} />
      </Section>
    </div>
  );
}

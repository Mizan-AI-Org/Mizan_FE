import React, { useMemo, useState } from "react";
import { personName } from "@/lib/opsPeople";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Loader2, Plus } from "lucide-react";
import { platformApi, type AgencyLink } from "@/lib/platformApi";
import {
  opsBadgeDanger,
  opsBadgeOk,
  opsBtnGhost,
  opsBtnPrimary,
  opsCard,
  opsInput,
  opsLink,
  opsMuted,
  opsPage,
  opsRow,
  opsSubtitle,
  opsTableWrap,
  opsTd,
  opsTh,
  opsTitle,
} from "@/components/platform-admin/opsStyles";

function minutes(value: number | null | undefined): string {
  if (value == null) return "-";
  if (value < 60) return `${value} min`;
  if (value < 1440) return `${Math.round((value / 60) * 10) / 10} h`;
  return `${Math.round((value / 1440) * 10) / 10} d`;
}

export default function AgencyDetailPage() {
  const { id = "" } = useParams();
  const queryClient = useQueryClient();
  const { data, isLoading, error } = useQuery({
    queryKey: ["platform-agency", id],
    queryFn: () => platformApi.agency(id),
    enabled: !!id,
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["platform-agency", id] });

  if (isLoading) {
    return (
      <div className="flex h-60 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[var(--ops-ink)]" />
      </div>
    );
  }
  if (error || !data) {
    return <p className={`${opsPage} text-rose-600`}>{(error as Error)?.message || "Not found"}</p>;
  }

  return (
    <div className={opsPage}>
      <Link to="/admin/agencies" className={`${opsMuted} inline-flex items-center gap-1 hover:underline`}>
        <ArrowLeft className="h-3 w-3" /> Agencies
      </Link>
      <header>
        <h2 className={opsTitle}>{data.name}</h2>
        <p className={opsSubtitle}>
          {data.email}, {data.phone || "no office phone"}. Owner: {personName(data.ownerName)}
        </p>
      </header>

      <section className="grid gap-3 sm:grid-cols-4">
        <Kpi label="Open jobs" value={String(data.kpis.openJobs)} />
        <Kpi label="Past their fix time" value={String(data.kpis.overdue)} danger={data.kpis.overdue > 0} />
        <Kpi label="Median time to respond (30 d)" value={minutes(data.kpis.medianRespondMinutes)} />
        <Kpi label="Median time to fix (30 d)" value={minutes(data.kpis.medianFixMinutes)} />
      </section>

      <Links agencyId={id} links={data.links} onChange={refresh} />
    </div>
  );
}

function Kpi({ label, value, danger }: { label: string; value: string; danger?: boolean }) {
  return (
    <div className={`${opsCard} p-4`}>
      <div className={opsMuted}>{label}</div>
      <div className={`mt-1 text-2xl font-bold tabular-nums ${danger ? "text-rose-600" : "text-slate-900 dark:text-white"}`}>
        {value}
      </div>
    </div>
  );
}

function Links({
  agencyId,
  links,
  onChange,
}: {
  agencyId: string;
  links: AgencyLink[];
  onChange: () => void;
}) {
  const [connecting, setConnecting] = useState(false);
  const unlink = useMutation({
    mutationFn: (linkId: string) => platformApi.unlinkRestaurant(agencyId, linkId),
    onSuccess: onChange,
  });

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-slate-900 dark:text-white">Restaurants serviced</h3>
        <button type="button" className={opsBtnPrimary} onClick={() => setConnecting(true)}>
          <Plus className="h-4 w-4" /> Connect restaurant
        </button>
      </div>
      {connecting ? (
        <LinkForm
          agencyId={agencyId}
          linkedIds={links.filter((l) => l.active).map((l) => l.client.id)}
          onDone={() => {
            setConnecting(false);
            onChange();
          }}
        />
      ) : null}
      <div className={opsTableWrap}>
        <table className="w-full text-left">
          <thead>
            <tr>
              <th className={opsTh}>Restaurant</th>
              <th className={opsTh}>Status</th>
              <th className={opsTh} />
            </tr>
          </thead>
          <tbody>
            {links.map((link) => (
              <tr key={link.id} className={opsRow}>
                <td className={opsTd}>
                  <Link to={`/admin/tenants/${link.client.id}`} className={opsLink}>
                    {link.client.name}
                  </Link>
                </td>
                <td className={opsTd}>
                  {link.active ? <span className={opsBadgeOk}>Active</span> : <span className={opsBadgeDanger}>Off</span>}
                </td>
                <td className={`${opsTd} whitespace-nowrap text-right`}>
                  {link.active ? (
                    <button type="button" className="text-sm text-rose-600 hover:underline" onClick={() => unlink.mutate(link.id)}>
                      Disconnect
                    </button>
                  ) : null}
                </td>
              </tr>
            ))}
            {links.length === 0 ? (
              <tr>
                <td colSpan={3} className="px-4 py-8 text-center text-slate-500 dark:text-slate-400">
                  No restaurant connected yet
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function LinkForm({
  agencyId,
  linkedIds,
  onDone,
}: {
  agencyId: string;
  linkedIds: string[];
  onDone: () => void;
}) {
  const [search, setSearch] = useState("");
  const [clientIds, setClientIds] = useState<string[]>([]);
  const tenants = useQuery({
    queryKey: ["platform-tenants-pick", search],
    queryFn: () =>
      platformApi.tenants({
        ...(search.trim() ? { q: search.trim() } : {}),
        status: "active",
        page_size: "50",
      }),
  });
  const already = useMemo(() => new Set(linkedIds), [linkedIds]);
  const choices = (tenants.data?.results || []).filter(
    (t) => t.restaurant_type !== "agency" && !already.has(t.id),
  );
  const save = useMutation({
    mutationFn: () => platformApi.linkRestaurant(agencyId, { clientIds }),
    onSuccess: onDone,
  });
  const toggle = (id: string) =>
    setClientIds((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));

  return (
    <form
      className={`${opsCard} space-y-4 p-5`}
      onSubmit={(e) => {
        e.preventDefault();
        if (clientIds.length) save.mutate();
      }}
    >
      <h4 className="font-semibold text-slate-900 dark:text-white">Connect restaurants</h4>
      <p className={opsMuted}>
        Select one or more tenants this agency supports. Miya judges incidents and routes them here.
      </p>
      <input
        className={`${opsInput} w-full`}
        placeholder="Search a restaurant by name or email…"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <div className="flex flex-wrap gap-2">
        {choices.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => toggle(t.id)}
            className={clientIds.includes(t.id) ? opsBtnPrimary : opsBtnGhost}
          >
            {t.name}
          </button>
        ))}
        {choices.length === 0 ? <p className={opsMuted}>No restaurants to connect</p> : null}
      </div>
      {save.error ? <p className="text-sm text-rose-600">{(save.error as Error).message}</p> : null}
      <div className="flex justify-end gap-2">
        <button type="button" className={opsBtnGhost} onClick={onDone}>
          Cancel
        </button>
        <button type="submit" className={opsBtnPrimary} disabled={!clientIds.length || save.isPending}>
          {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Connect{clientIds.length > 1 ? ` ${clientIds.length}` : ""}
        </button>
      </div>
    </form>
  );
}

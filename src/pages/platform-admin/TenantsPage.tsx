import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { opsGet, type Health, type OpsTenant, type Stamp } from "@/lib/opsApi";
import { count, mad, plural, usd } from "@/lib/opsFormat";
import { personName } from "@/lib/opsPeople";
import { Choice, OpsTable, PageHeader, PageState, Section, Status, When, opsWide, type Tone } from "@/components/platform-admin/opsUi";
import { BillingState } from "@/pages/platform-admin/RevenuePage";
import { opsInput, opsLink, opsMuted } from "@/components/platform-admin/opsStyles";

export const HEALTH: Record<Health, { tone: Tone; word: string }> = {
  risk: { tone: "bad", word: "At risk" }, watch: { tone: "warn", word: "Watch" },
  good: { tone: "ok", word: "Healthy" }, off: { tone: "off", word: "Switched off" },
};

export default function TenantsPage() {
  const [q, setQ] = useState("");
  const [health, setHealth] = useState<Health | "all">("all");
  const { data, error, refetch } = useQuery({
    queryKey: ["ops-tenants"], queryFn: () => opsGet<Stamp & { count: number; results: OpsTenant[] }>("tenants"),
  });
  if (!data || error) return <div className={opsWide}><PageState error={error} onRetry={refetch} /></div>;
  const words = q.trim().toLowerCase();
  const digits = words.replace(/\D/g, "");
  const found = data.results.filter((t) =>
    `${t.name} ${t.email} ${t.owner?.name ?? ""} ${t.owner?.email ?? ""}`.toLowerCase().includes(words)
    || (digits.length >= 4 && `${t.phone} ${t.owner?.phone ?? ""}`.replace(/[^\d ]/g, "").includes(digits)));
  const n = (h: Health) => found.filter((t) => t.health === h).length;
  const rows = health === "all" ? found : found.filter((t) => t.health === health);
  return (
    <div className={opsWide}>
      <PageHeader title="Businesses" updatedAt={data.updated_at}>
        Every customer business: what it pays, how much it uses Mizan, and why it needs attention. The ones at risk come first.
      </PageHeader>
      <Section title={plural(rows.length, "business", "businesses")} action={
        <div className="flex flex-wrap items-center gap-2">
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, email, owner or phone" aria-label="Search businesses" className={`${opsInput} w-full sm:w-64`} />
          <Choice label="Health" value={health} onChange={setHealth} options={[
            { value: "all", label: `All ${found.length}` }, { value: "risk", label: `At risk ${n("risk")}` },
            { value: "watch", label: `Watch ${n("watch")}` }, { value: "good", label: `Healthy ${n("good")}` },
            ...(n("off") ? [{ value: "off" as const, label: `Off ${n("off")}` }] : []),
          ]} />
        </div>
      }>
        <OpsTable rows={rows} rowKey={(t) => t.id} empty="No business matches." columns={[
          { head: "Business", cell: (t) => (
            <div>
              <Link to={`/admin/tenants/${t.id}`} className={opsLink}>{t.name}</Link>
              <p className={opsMuted}>{t.owner ? personName(t.owner.name) : "No owner account"}</p>
            </div>
          ) },
          { head: "Health", cell: (t) => (
            <div className="space-y-1">
              <Status tone={HEALTH[t.health].tone}>{HEALTH[t.health].word}</Status>
              {t.reasons.map((r) => <p key={r} className="text-xs text-slate-600 dark:text-slate-300">{r}</p>)}
            </div>
          ) },
          { head: "Last used", cell: (t) => <When at={t.last_used_at} /> },
          { head: "People, 7 days", right: true, cell: (t) => `${count(t.people_used_7d)} of ${count(t.people)}` },
          { head: "Locations", right: true, cell: (t) => count(t.locations.filter((l) => l.is_active).length || 1) },
          { head: "Billing", cell: (t) => <BillingState money={t.money} /> },
          { head: "Monthly value", right: true, cell: (t) => mad(t.money.monthly_ht) },
          { head: "Owes", right: true, cell: (t) => (t.money.balance_ttc ? mad(t.money.balance_ttc) : "Nothing") },
          { head: "AI cost, 30 days", right: true, cell: (t) => usd(t.ai_usd_30d) },
        ]} />
        <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
          At risk: overdue, paused, or not used for 7 days. Watch: trial over, setup not finished, or Miya or WhatsApp failing.
          Monthly value is before tax and only counts as revenue once the business is billed.
        </p>
      </Section>
    </div>
  );
}

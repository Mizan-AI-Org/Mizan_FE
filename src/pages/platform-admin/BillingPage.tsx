import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { platformApi } from "@/lib/platformApi";
import { formatMoney } from "@/components/onboarding/ModulePicker";
import { Loader2 } from "lucide-react";
import { when } from "@/lib/opsFormat";
import { Choice, OpsTable, PageHeader, Section, Status, opsWide } from "@/components/platform-admin/opsUi";
import OpsPagination from "@/components/platform-admin/OpsPagination";
import type { BillingInvoiceRow, BillingPaymentInstructions } from "@/lib/types";
import {
  opsBtnGhost,
  opsBtnPrimary,
  opsCard,
  opsInput,
  opsLink,
  opsMuted,
  opsRow,
  opsSubtitle,
  opsTableWrap,
  opsTd,
  opsTh,
} from "@/components/platform-admin/opsStyles";

const PAGE_SIZE = 20;

const MODULE_LABELS: Record<string, string> = {
  platform: "Platform fee",
  location: "Each additional location",
  geo_clock: "Geolocation clock-in",
  attendance: "Attendance & timesheets",
  scheduling: "Scheduling & shifts",
  hr: "HR & staff files",
  checklists: "Processes & checklists",
  accountability: "Accountability",
  incidents: "Staff incident reporting",
  sales: "Sales & POS",
  reservations: "Reservations & orders",
  inventory: "Procurement",
  finance: "Finance",
  bundle_workforce: "Workforce bundle",
  bundle_execution: "Execution bundle",
  bundle_business: "Business bundle",
};

const money = formatMoney;
const shortDay = (at: string) => new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

function InvoiceStatus({ inv }: { inv: BillingInvoiceRow }) {
  if (inv.status === "paid") return <Status tone="ok">Paid</Status>;
  if (inv.status === "void") return <Status tone="off">Void</Status>;
  if (inv.reportedAt) return <Status tone="warn">Payment reported</Status>;
  return inv.overdue ? <Status tone="bad">Overdue</Status> : <Status tone="warn">Open</Status>;
}

function InvoicesTab() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState("open");
  const [page, setPage] = useState(1);
  const [paying, setPaying] = useState<BillingInvoiceRow | null>(null);
  const [reference, setReference] = useState("");
  const [method, setMethod] = useState("bank_transfer");
  const { data, isLoading, error, isFetching } = useQuery({
    queryKey: ["platform-invoices", status, page],
    queryFn: () => platformApi.invoices({ ...(status ? { status } : {}), page: String(page), page_size: String(PAGE_SIZE) }),
  });
  const act = useMutation({
    mutationFn: ({ id, action, body }: { id: string; action: "mark-paid" | "void"; body?: Record<string, unknown> }) =>
      platformApi.invoiceAction(id, action, body),
    onSuccess: () => {
      setPaying(null);
      setReference("");
      void queryClient.invalidateQueries({ queryKey: ["platform-invoices"] });
    },
  });
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <p className={opsSubtitle}>
          Mark invoices paid when transfers arrive. 7+ days overdue pauses paid modules.
        </p>
        <select value={status} onChange={(e) => { setPage(1); setStatus(e.target.value); }} className={opsInput} aria-label="Filter invoices">
          <option value="open">Open</option>
          <option value="reported">Payment reported</option>
          <option value="overdue">Overdue</option>
          <option value="paid">Paid</option>
          <option value="void">Void</option>
          <option value="">All</option>
        </select>
      </div>
      {act.error ? <p className="text-sm text-rose-600">{(act.error as Error).message}</p> : null}
      {isLoading ? (
        <div className="flex h-40 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-[var(--ops-ink)]" /></div>
      ) : error ? (
        <p className="text-rose-600 dark:text-rose-400">{(error as Error).message}</p>
      ) : (
        <Section title="Invoices">
          <OpsTable rows={data?.results || []} rowKey={(inv) => inv.id} busy={isFetching} empty="No invoices here." columns={[
            { head: "Business", cell: (inv) => (
              <div>
                <Link to={`/admin/tenants/${inv.restaurantId}`} className={opsLink}>{inv.restaurantName}</Link>
                <p className={opsMuted}>{inv.number}{inv.kind === "proration" ? ", part of a month" : inv.kind === "custom" ? ", custom" : ""}</p>
              </div>
            ) },
            { head: "For", cell: (inv) => (inv.kind === "custom" ? inv.lines[0]?.label : `${shortDay(inv.periodStart)} to ${shortDay(inv.periodEnd)}`) },
            { head: "Total, tax included", right: true, cell: (inv) => <span className="font-semibold">{money(inv.total, inv.currency)}</span> },
            { head: "Due", cell: (inv) => shortDay(inv.dueAt) },
            { head: "Status", cell: (inv) => (
              <div className="space-y-1">
                <InvoiceStatus inv={inv} />
                {inv.paymentReference || inv.reportedReference ? <p className={opsMuted}>{inv.paymentReference || inv.reportedReference}</p> : null}
              </div>
            ) },
            { head: "Change", right: true, cell: (inv) => (inv.status === "open" ? (
              <div className="flex flex-wrap justify-end gap-2">
                <button type="button" className={opsBtnGhost} onClick={() => { setPaying(inv); setReference(inv.reportedReference || ""); }}>Mark paid</button>
                <button type="button" className={opsBtnGhost} disabled={act.isPending} onClick={() => {
                  const note = window.prompt(`Void ${inv.number}? Reason:`);
                  if (note !== null) act.mutate({ id: inv.id, action: "void", body: { note } });
                }}>Void</button>
              </div>
            ) : <span className={opsMuted}>Closed</span>) },
          ]} />
          <OpsPagination page={page} pageSize={PAGE_SIZE} total={data?.count ?? 0} onPageChange={setPage} />
        </Section>
      )}

      {paying ? (
        <div className={`${opsCard} space-y-3 p-4 sm:p-6`} role="dialog" aria-label={`Mark ${paying.number} paid`}>
          <p className="font-semibold">
            Record payment for {paying.number}, {paying.restaurantName}, {money(paying.total, paying.currency)}
          </p>
          <div className="flex flex-wrap gap-2">
            <select value={method} onChange={(e) => setMethod(e.target.value)} className={opsInput} aria-label="Payment method">
              <option value="bank_transfer">Bank transfer</option>
              <option value="cash">Cash</option>
              <option value="cheque">Cheque</option>
              <option value="card">Card</option>
            </select>
            <input
              className={`${opsInput} min-w-[220px]`}
              placeholder="Bank / transfer reference"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
            <button
              type="button"
              className={opsBtnPrimary}
              disabled={act.isPending}
              onClick={() => act.mutate({ id: paying.id, action: "mark-paid", body: { method, reference } })}
            >
              {act.isPending ? "Saving…" : "Confirm payment"}
            </button>
            <button type="button" className={opsBtnGhost} onClick={() => setPaying(null)}>Cancel</button>
          </div>
          <p className={`${opsMuted} text-xs`}>Paid modules come back on for this business if nothing else is overdue.</p>
        </div>
      ) : null}
    </div>
  );
}

const ALERT_LABEL: Record<string, string> = {
  signup: "New signup",
  repeat_trial: "No trial (repeat)",
  payment_reported: "Payment reported",
  trial_ending: "Trial ending",
  suspended: "Suspended",
  canceled: "Canceled",
  welcome_cap: "Welcome cap",
};

/** Ops queue: what needs a human today (new signups, payments to check, trials ending, suspensions). */
function AlertsTab() {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState("1");
  const { data, isLoading, error } = useQuery({
    queryKey: ["platform-billing-alerts", open],
    queryFn: () => platformApi.billingAlerts({ open }),
    refetchInterval: 60_000,
  });
  const resolve = useMutation({
    mutationFn: (id: string) => platformApi.resolveBillingAlert(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["platform-billing-alerts"] });
      void queryClient.invalidateQueries({ queryKey: ["ops-today"] });
    },
  });
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <p className={opsSubtitle}>New signups, payments reported, trials ending, suspensions. Also sent to the team by WhatsApp and email.</p>
        <select value={open} onChange={(e) => setOpen(e.target.value)} className={opsInput} aria-label="Filter alerts">
          <option value="1">To do</option>
          <option value="0">All</option>
        </select>
      </div>
      {isLoading ? (
        <div className="flex h-40 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-[var(--ops-ink)]" /></div>
      ) : error ? (
        <p className="text-rose-600 dark:text-rose-400">{(error as Error).message}</p>
      ) : (
        <Section title="Billing tasks">
          <OpsTable rows={data?.results || []} rowKey={(a) => a.id} empty="Nothing to do." columns={[
            { head: "Task", cell: (a) => (
              <div>
                {a.restaurantId ? <Link to={`/admin/tenants/${a.restaurantId}`} className={opsLink}>{a.title}</Link> : <span className="font-semibold">{a.title}</span>}
                {a.body ? <p className={opsMuted}>{a.body}</p> : null}
              </div>
            ) },
            { head: "Type", cell: (a) => <Status tone={a.resolvedAt ? "ok" : a.kind === "signup" ? "off" : "warn"}>{ALERT_LABEL[a.kind] || a.kind}</Status> },
            { head: "When", cell: (a) => when(a.createdAt) },
            { head: "Change", right: true, cell: (a) => (a.resolvedAt ? <span className={opsMuted}>Done</span>
              : <button type="button" className={opsBtnGhost} disabled={resolve.isPending} onClick={() => resolve.mutate(a.id)}>Done</button>) },
          ]} />
        </Section>
      )}
    </div>
  );
}

const PRICE_GROUPS: { label: string; keys: string[] }[] = [
  { label: "Core", keys: ["platform", "location"] },
  {
    label: "Modules",
    keys: [
      "geo_clock",
      "attendance",
      "scheduling",
      "hr",
      "checklists",
      "accountability",
      "incidents",
      "sales",
      "reservations",
      "inventory",
      "finance",
    ],
  },
  { label: "Bundles", keys: ["bundle_workforce", "bundle_execution", "bundle_business"] },
];

function PricesTab() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["platform-module-prices"], queryFn: () => platformApi.modulePrices() });
  const [draft, setDraft] = useState<Record<string, string>>({});
  useEffect(() => {
    if (data) setDraft(Object.fromEntries(Object.entries(data.prices).map(([k, v]) => [k, String(v)])));
  }, [data]);
  const save = useMutation({
    mutationFn: () => platformApi.updateModulePrices(Object.fromEntries(Object.entries(draft).map(([k, v]) => [k, Number(v) || 0]))),
    onSuccess: (res) => queryClient.setQueryData(["platform-module-prices"], res),
  });
  if (isLoading || !data) {
    return (
      <div className="flex h-40 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[var(--ops-ink)]" />
      </div>
    );
  }
  const total = ["platform", "bundle_workforce", "bundle_execution", "bundle_business"].reduce(
    (sum, k) => sum + (Number(draft[k]) || 0),
    0,
  );
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className={opsSubtitle}>Each month in {data.currency}, before tax. Applies to future invoices.</p>
        <div className="flex flex-wrap items-center gap-3">
          <span className={`${opsMuted} text-xs`}>
            Full stack, 1 location: {money(total, data.currency)}/mo
          </span>
          <button type="button" className={opsBtnPrimary} disabled={save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? "Saving…" : "Save prices"}
          </button>
        </div>
      </div>
      {save.isSuccess ? <p className="text-xs text-emerald-600">Saved.</p> : null}
      {save.error ? <p className="text-xs text-rose-600">{(save.error as Error).message}</p> : null}
      <div className={opsTableWrap}>
        <table className="w-full text-left">
          <thead>
            <tr>
              <th className={opsTh}>Item</th>
              <th className={`${opsTh} w-40 text-end`}>Each month, before tax</th>
            </tr>
          </thead>
          <tbody>
            {PRICE_GROUPS.map((group) => (
              <React.Fragment key={group.label}>
                <tr>
                  <td colSpan={2} className={`${opsTd} bg-slate-50 text-sm font-semibold text-slate-700 dark:bg-slate-950/80 dark:text-slate-200`}>
                    {group.label}
                  </td>
                </tr>
                {group.keys.filter((key) => key in draft).map((key) => (
                  <tr key={key} className={opsRow}>
                    <td className={opsTd}>
                      <label htmlFor={`price-${key}`}>{MODULE_LABELS[key]}</label>
                    </td>
                    <td className={`${opsTd} text-end`}>
                      <input
                        id={`price-${key}`}
                        type="number"
                        min={0}
                        step={10}
                        value={draft[key]}
                        onChange={(e) => setDraft((d) => ({ ...d, [key]: e.target.value }))}
                        className={`${opsInput} ms-auto w-28 text-end tabular-nums`}
                      />
                    </td>
                  </tr>
                ))}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const PROFILE_SECTIONS: {
  title: string;
  fields: { key: keyof BillingPaymentInstructions; label: string; multiline?: boolean; numeric?: boolean; span?: 2 }[];
}[] = [
  {
    title: "Company",
    fields: [
      { key: "legalName", label: "Legal name", span: 2 },
      { key: "address", label: "Address", multiline: true, span: 2 },
      { key: "ice", label: "ICE" },
      { key: "rc", label: "RC" },
      { key: "taxId", label: "IF" },
      { key: "contactEmail", label: "Contact email" },
    ],
  },
  {
    title: "Tax",
    fields: [
      { key: "taxLabel", label: "Tax label" },
      { key: "taxRate", label: "Tax rate %", numeric: true },
    ],
  },
  {
    title: "Bank",
    fields: [
      { key: "beneficiary", label: "Beneficiary" },
      { key: "bankName", label: "Bank" },
      { key: "rib", label: "RIB" },
      { key: "swift", label: "SWIFT / BIC" },
      { key: "instructions", label: "Tenant instructions", multiline: true, span: 2 },
    ],
  },
];

function PaymentDetailsTab() {
  const { data, isLoading } = useQuery({ queryKey: ["platform-billing-profile"], queryFn: () => platformApi.billingProfile() });
  const [draft, setDraft] = useState<BillingPaymentInstructions | null>(null);
  useEffect(() => {
    if (data) setDraft(data);
  }, [data]);
  const save = useMutation({ mutationFn: () => platformApi.updateBillingProfile(draft!) });
  if (isLoading || !draft) {
    return (
      <div className="flex h-40 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[var(--ops-ink)]" />
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className={opsSubtitle}>Printed on invoices and shown with each open invoice.</p>
        <button type="button" className={opsBtnPrimary} disabled={save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? "Saving…" : "Save details"}
        </button>
      </div>
      {save.isSuccess ? <p className="text-xs text-emerald-600">Saved.</p> : null}
      {save.error ? <p className="text-xs text-rose-600">{(save.error as Error).message}</p> : null}
      {PROFILE_SECTIONS.map((section) => (
        <section key={section.title} className={`${opsCard} p-5`}>
          <h3 className="mb-4 text-sm font-semibold text-slate-900 dark:text-white">{section.title}</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            {section.fields.map((f) => (
              <label
                key={f.key}
                className={`space-y-1.5 text-sm text-slate-700 dark:text-slate-200 ${f.span === 2 ? "sm:col-span-2" : ""}`}
              >
                <span className="text-sm font-medium">
                  {f.label}
                </span>
                {f.multiline ? (
                  <textarea
                    className={`${opsInput} min-h-[88px] w-full py-2`}
                    value={String(draft[f.key] ?? "")}
                    onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })}
                  />
                ) : (
                  <input
                    className={`${opsInput} w-full`}
                    type={f.numeric ? "number" : "text"}
                    min={f.numeric ? 0 : undefined}
                    max={f.numeric ? 100 : undefined}
                    value={String(draft[f.key] ?? "")}
                    onChange={(e) =>
                      setDraft({ ...draft, [f.key]: f.numeric ? Number(e.target.value) : e.target.value })
                    }
                  />
                )}
              </label>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

const TABS = [
  { id: "alerts", label: "To do" },
  { id: "invoices", label: "Invoices" },
  { id: "prices", label: "Prices" },
  { id: "payment", label: "Company & payment details" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export default function BillingPage() {
  const [tab, setTab] = useState<TabId>("alerts");
  return (
    <div className={opsWide}>
      <PageHeader title="Billing">What each business pays: a platform fee plus its modules, by bank transfer.</PageHeader>
      <Choice<TabId> label="Billing pages" value={tab} onChange={setTab} options={TABS.map((t) => ({ value: t.id, label: t.label }))} />
      {tab === "alerts" ? <AlertsTab /> : null}
      {tab === "invoices" ? <InvoicesTab /> : null}
      {tab === "prices" ? <PricesTab /> : null}
      {tab === "payment" ? <PaymentDetailsTab /> : null}
    </div>
  );
}

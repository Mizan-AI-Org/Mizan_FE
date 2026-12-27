import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { platformApi } from "@/lib/platformApi";
import { MODULE_LABELS } from "@/lib/opsModules";
import { formatMoney } from "@/components/onboarding/ModulePicker";
import { Loader2 } from "lucide-react";
import { when } from "@/lib/opsFormat";
import { ConfirmDialog, OpsDialog } from "@/components/platform-admin/OpsDialog";
import { Choice, OpsTable, PageHeader, PageState, Section, Status, opsWide } from "@/components/platform-admin/opsUi";
import OpsPagination from "@/components/platform-admin/OpsPagination";
import type { BillingInvoiceRow, BillingPaymentInstructions } from "@/lib/types";
import {
  opsBad,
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


const money = formatMoney;
const shortDay = (at: string) => new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

function InvoiceStatus({ inv }: { inv: BillingInvoiceRow }) {
  if (inv.status === "paid") return <Status tone="ok">Paid</Status>;
  if (inv.status === "void") return <Status tone="off">Cancelled</Status>;
  if (inv.reportedAt) return <Status tone="warn">Payment reported</Status>;
  return inv.overdue ? <Status tone="bad">Overdue</Status> : <Status tone="warn">Open</Status>;
}

function InvoicesTab() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState("open");
  const [page, setPage] = useState(1);
  const [voiding, setVoiding] = useState<BillingInvoiceRow | null>(null);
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
      setVoiding(null);
      setReference("");
      void queryClient.invalidateQueries({ queryKey: ["platform-invoices"] });
    },
  });
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <p className={opsSubtitle}>
          Mark an invoice as paid when the transfer arrives. Seven days after the due date, paid modules pause.
        </p>
        <select value={status} onChange={(e) => { setPage(1); setStatus(e.target.value); }} className={opsInput} aria-label="Filter invoices">
          <option value="open">Open</option>
          <option value="reported">Payment reported</option>
          <option value="overdue">Overdue</option>
          <option value="paid">Paid</option>
          <option value="void">Cancelled</option>
          <option value="">All</option>
        </select>
      </div>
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
                <button type="button" className={opsBtnGhost} onClick={() => { act.reset(); setPaying(inv); setReference(inv.reportedReference || ""); }}>Mark paid</button>
                <button type="button" className={opsBtnGhost} disabled={act.isPending} onClick={() => { act.reset(); setVoiding(inv); }}>Cancel invoice</button>
              </div>
            ) : <span className={opsMuted}>Closed</span>) },
          ]} />
          <OpsPagination page={page} pageSize={PAGE_SIZE} total={data?.count ?? 0} onPageChange={setPage} />
        </Section>
      )}

      {paying ? (
        <OpsDialog title="Record a payment" onClose={() => setPaying(null)}>
          <div className="space-y-4">
          {act.error ? <p role="alert" className={opsBad}>{(act.error as Error).message}</p> : null}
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
              placeholder="Bank reference" aria-label="Bank reference"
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
          <p className={`${opsMuted}`}>Paid modules come back on for this business if nothing else is overdue.</p>
          </div>
        </OpsDialog>
      ) : null}
      {voiding ? (
        <ConfirmDialog title={`Cancel invoice ${voiding.number}?`} action="Cancel this invoice" danger field="Why (optional)" busy={act.isPending} error={act.error}
          onConfirm={(note) => act.mutate({ id: voiding.id, action: "void", body: { note } })} onClose={() => setVoiding(null)}>
          <p>{voiding.restaurantName} will no longer owe {money(voiding.total, voiding.currency)}. This cannot be undone, but you can issue a new invoice.</p>
        </ConfirmDialog>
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
  canceled: "Cancelled",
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
        <p className={opsSubtitle}>New signups and payments to check. Press Done once you have dealt with one.</p>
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
        <Section title="Tasks">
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
          <span className={`${opsMuted}`}>
            Everything, one location: {money(total, data.currency)} a month
          </span>
          <button type="button" className={opsBtnPrimary} disabled={save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? "Saving…" : "Save prices"}
          </button>
        </div>
      </div>
      {save.isSuccess ? <p className="text-sm text-emerald-700 dark:text-emerald-400">Saved.</p> : null}
      {save.error ? <p className="text-sm text-rose-600">{(save.error as Error).message}</p> : null}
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
      { key: "instructions", label: "Payment instructions for customers", multiline: true, span: 2 },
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
      {save.isSuccess ? <p className="text-sm text-emerald-700 dark:text-emerald-400">Saved.</p> : null}
      {save.error ? <p className="text-sm text-rose-600">{(save.error as Error).message}</p> : null}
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
  { id: "payment", label: "Company and bank details" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export default function BillingPage() {
  const [params, setParams] = useSearchParams();
  const { data: charging, error, refetch } = useQuery({ queryKey: ["ops-charging"], queryFn: () => platformApi.charging() });
  if (!charging || error) return <div className={opsWide}><PageState error={error} onRetry={refetch} /></div>;
  const tabs = TABS.filter((t) => charging.on || t.id !== "invoices");
  const tab: TabId = tabs.find((t) => t.id === params.get("tab"))?.id ?? (charging.on ? "alerts" : "prices");
  return (
    <div className={opsWide}>
      <PageHeader title="Prices and invoices">
        {charging.on ? "What each business pays: a platform fee plus its modules, by bank transfer."
          : <>Charging is off, so there are no invoices. Prices are kept ready for the day you <Link to="/admin/revenue" className={opsLink}>turn it on</Link>.</>}
      </PageHeader>
      <Choice<TabId> label="Prices and invoices" value={tab} onChange={(id) => setParams({ tab: id }, { replace: true })} options={tabs.map((t) => ({ value: t.id, label: t.label }))} />
      {tab === "alerts" ? <AlertsTab /> : null}
      {tab === "invoices" ? <InvoicesTab /> : null}
      {tab === "prices" ? <PricesTab /> : null}
      {tab === "payment" ? <PaymentDetailsTab /> : null}
    </div>
  );
}

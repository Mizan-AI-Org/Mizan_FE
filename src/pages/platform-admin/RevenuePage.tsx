import React from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { opsGet, type Revenue, type Stamp, type TenantMoney } from "@/lib/opsApi";
import { count, mad, monthLabel, plural, when } from "@/lib/opsFormat";
import { More, OpsTable, PageHeader, PageState, Section, Stat, Stats, Status, opsWide, type Tone } from "@/components/platform-admin/opsUi";
import { OpsChart } from "@/components/platform-admin/OpsCharts";
import { ChargingSwitch } from "@/components/platform-admin/ChargingSwitch";
import { opsBtnGhost, opsLink } from "@/components/platform-admin/opsStyles";

type Data = Revenue & Stamp & { months: { month: string; invoiced_ttc: number; collected_ttc: number }[]; tenants: TenantMoney[] };

const TONE: Record<string, Tone> = {
  paying: "ok", by_hand: "ok", overdue: "bad", suspended: "bad", trial: "warn", trial_over: "warn", not_billed: "warn",
};

export function BillingState({ money }: { money: TenantMoney }) {
  return <Status tone={TONE[money.state] ?? "off"}>{money.state_label}</Status>;
}

export default function RevenuePage() {
  const { data: d, error, refetch } = useQuery({ queryKey: ["ops-revenue"], queryFn: () => opsGet<Data>("revenue") });
  if (!d || error) return <div className={opsWide}><PageState error={error} onRetry={refetch} /></div>;
  return (
    <div className={opsWide}>
      <PageHeader title="Money" updatedAt={d.updated_at}>
        {d.charging_on ? "Charging, what Mizan earns, and what is owed. All in Moroccan dirhams (MAD)." : "Mizan is free for everyone until you turn charging on."}
      </PageHeader>
      <ChargingSwitch />
      {!d.charging_on ? (
        <Section title="Get ready" note="You can prepare these now. Customers do not see them while charging is off.">
          <div className="flex flex-wrap gap-3">
            <Link to="/admin/billing?tab=prices" className={opsBtnGhost}>Check your prices</Link>
            <Link to="/admin/billing?tab=payment" className={opsBtnGhost}>Check your bank details</Link>
          </div>
        </Section>
      ) : <>
      <Section title="Right now">
        <Stats>
          <Stat label="Expected each month" value={mad(d.expected_monthly_ht)} meaning={`Before tax, from ${plural(d.billed_tenants, "billed customer")}. A yearly plan counts as its price divided by 12.`} />
          <Stat label="Possible each month" value={mad(d.possible_monthly_ht)} meaning={`Not revenue. What ${plural(d.waiting_tenants, "customer")} on trial or not billed would pay, before tax.`} />
          <Stat label="Unpaid invoices" value={mad(d.unpaid_ttc)} to="/admin/billing" meaning={`${plural(d.unpaid_count, "invoice")}, tax included. ${count(d.reported_count)} reported as paid and waiting for your check.`} />
          <Stat label="Overdue" value={mad(d.overdue_ttc)} tone={d.overdue_count ? "bad" : undefined} to="/admin/billing" meaning={`${plural(d.overdue_count, "invoice")} past the due date, tax included.`} />
          <Stat label="Invoiced this month" value={mad(d.invoiced_month_ttc)} meaning="Issued since the 1st, tax included. Cancelled invoices are left out." />
          <Stat label="Collected this month" value={mad(d.collected_month_ttc)} meaning="Marked as paid since the 1st, tax included." />
          <Stat label="Collected in total" value={mad(d.collected_all_ttc)} meaning="Every invoice ever marked as paid, tax included." />
        </Stats>
      </Section>
      <Section title="Invoiced and collected, by month" note="Tax included. An invoice can be paid in a later month than it was issued.">
        <OpsChart title="Invoiced and collected by month" rows={d.months} x="month" xLabel={monthLabel} format={mad}
          series={[{ key: "invoiced_ttc", label: "Invoiced" }, { key: "collected_ttc", label: "Collected" }]} />
      </Section>
      <Section title="Every customer" note="Monthly value is before tax. Only the ones marked as counted are in the expected revenue.">
        <OpsTable rows={d.tenants} rowKey={(t) => t.restaurant_id} empty="No customers yet." columns={[
          { head: "Customer", cell: (t) => <Link className={opsLink} to={`/admin/tenants/${t.restaurant_id}`}>{t.name}</Link> },
          { head: "Billing", cell: (t) => (
            <div className="space-y-1">
              <BillingState money={t} />
              {t.trial_ends_at ? <p className="text-sm text-slate-500 dark:text-slate-400">Until {when(t.trial_ends_at)}</p> : null}
            </div>
          ) },
          { head: "What they have", cell: (t) => (
            <div>
              <p>{plural(t.modules, "paid module")}, {plural(t.locations, "location")}</p>
              <More label="Show the price">
                <ul className="space-y-0.5 text-sm">{t.lines.map((l) => <li key={l.label}>{l.label}: {mad(l.monthly)}</li>)}</ul>
              </More>
            </div>
          ) },
          { head: "Monthly value", right: true, cell: (t) => (
            <div>
              {mad(t.monthly_ht)}
              <p className="text-sm text-slate-500 dark:text-slate-400">{t.counts_as_revenue ? "Counted" : "Not counted"}{t.interval === "year" ? ", yearly plan" : ""}</p>
            </div>
          ) },
          { head: "Owes", right: true, cell: (t) => t.balance_ttc ? (
            <div>{mad(t.balance_ttc)}{t.overdue_ttc ? <p className="text-sm font-semibold text-rose-700 dark:text-rose-400">{mad(t.overdue_ttc)} overdue</p> : null}</div>
          ) : "Nothing" },
          { head: "Next invoice", cell: (t) => (t.next_invoice_at ? when(t.next_invoice_at) : "None planned") },
        ]} />
      </Section>
      </>}
    </div>
  );
}

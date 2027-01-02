import type { Metadata } from "next";
import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { money, requireStaffPage, TZ } from "@/lib/staff";
import { RevenueSection } from "../revenue/RevenueSection";
import { ExpensesSection } from "../expenses/ExpensesSection";

export const metadata: Metadata = { title: "Tracking | OTC Setup with Josie" };

const VIEWS = [
  ["overview", "Overview"],
  ["revenue", "Revenue"],
  ["expenses", "Expenses"],
] as const;

// Finance > Tracking: Overview (each month's revenue, expenses and what's
// left), Revenue and Expenses. The tab is in the address (?view=).
export default async function TrackingPage({ searchParams }: { searchParams: Promise<{ view?: string; month?: string; expense?: string }> }) {
  await requireStaffPage(true);
  const sp = await searchParams;
  const view = VIEWS.find(([key]) => key === sp.view)?.[0] ?? "overview";
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-7 sm:px-6 sm:py-9">
      <h1 className="font-display text-2xl font-bold text-navy sm:text-[28px]">Tracking</h1>
      <nav className="mt-5 flex gap-6 border-b border-border">
        {VIEWS.map(([key, label]) => (
          <Link
            key={key}
            href={`/dashboard/tracking?view=${key}`}
            className={`border-b-2 px-1 pb-2 text-sm font-semibold ${
              view === key ? "border-accent text-accent" : "border-transparent text-ink-soft hover:text-ink"
            }`}
          >
            {label}
          </Link>
        ))}
      </nav>
      <div className="mt-4">
        {view === "revenue" ? <RevenueSection /> : view === "expenses" ? <ExpensesSection month={sp.month} expense={sp.expense} /> : <Overview />}
      </div>
    </main>
  );
}

// Each of the last 12 months: revenue (less refunds), the expenses recorded,
// and what's left, newest first.
async function Overview() {
  const db = createAdminClient();
  const monthKey = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: TZ }).slice(0, 7);
  const now = new Date();
  const months: string[] = [];
  for (let i = 11; i >= 0; i--) months.push(monthKey(new Date(now.getFullYear(), now.getMonth() - i, 15)));
  const revenue = new Map(months.map((m) => [m, 0]));
  const expenses = new Map(months.map((m) => [m, 0]));
  for (let from = 0; ; from += 1000) {
    const { data } = await db
      .from("contact_payments")
      .select("paid_at, amount_cents, refunded_cents, undated")
      .gte("paid_at", `${months[0]}-01`)
      .range(from, from + 999);
    for (const r of data ?? []) {
      const m = monthKey(new Date(r.paid_at));
      if (!r.undated && revenue.has(m)) revenue.set(m, revenue.get(m)! + r.amount_cents - r.refunded_cents);
    }
    if (!data || data.length < 1000) break;
  }
  const { data: entries } = await db.from("expense_entries").select("month, amount_cents").gte("month", `${months[0]}-01`);
  for (const e of entries ?? []) {
    const m = e.month.slice(0, 7);
    if (expenses.has(m)) expenses.set(m, expenses.get(m)! + e.amount_cents);
  }
  const monthLong = (k: string) => new Date(`${k}-15T12:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const thisMonth = months[months.length - 1];
  const total = (map: Map<string, number>) => [...map.values()].reduce((s, v) => s + v, 0);
  const netText = (cents: number) => <span className={cents < 0 ? "text-danger" : "text-ink"}>{money(cents)}</span>;
  const tile = (label: string, value: React.ReactNode, sub: string) => (
    <div className="rounded-xl border border-border bg-surface p-4">
      <div className="text-xs font-semibold text-ink-soft">{label}</div>
      <div className="mt-1 font-display text-2xl font-bold text-ink">{value}</div>
      <div className="mt-0.5 text-xs text-ink-faint">{sub}</div>
    </div>
  );

  return (
    <div>
      <p className="mt-1 text-sm text-ink-soft">Revenue through the site (less refunds) and the expenses recorded, by month.</p>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tile("Revenue this month", money(revenue.get(thisMonth)!), monthLong(thisMonth))}
        {tile("Expenses this month", money(expenses.get(thisMonth)!), "Recorded so far")}
        {tile("Left this month", netText(revenue.get(thisMonth)! - expenses.get(thisMonth)!), "Revenue less expenses")}
        {tile("Left, last 12 months", netText(total(revenue) - total(expenses)), `${money(total(revenue))} in, ${money(total(expenses))} out`)}
      </div>
      <div className="mt-6 overflow-x-auto rounded-xl border border-border bg-surface">
        <table className="w-full min-w-[480px] text-left text-sm">
          <thead className="border-b border-border text-xs text-ink-faint">
            <tr>
              <th className="px-4 py-2.5 font-semibold">Month</th>
              <th className="px-4 py-2.5 text-right font-semibold">Revenue</th>
              <th className="px-4 py-2.5 text-right font-semibold">Expenses</th>
              <th className="px-4 py-2.5 text-right font-semibold">Left</th>
            </tr>
          </thead>
          <tbody>
            {[...months].reverse().map((m) => (
              <tr key={m} className="border-b border-border-soft last:border-b-0">
                <td className="px-4 py-2.5 text-ink">
                  <Link href={`/dashboard/tracking?view=expenses&month=${m}`} className="hover:text-accent">
                    {monthLong(m)}
                  </Link>
                </td>
                <td className="px-4 py-2.5 text-right tabular-nums text-ink-soft">{money(revenue.get(m)!)}</td>
                <td className="px-4 py-2.5 text-right tabular-nums text-ink-soft">{money(expenses.get(m)!)}</td>
                <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{netText(revenue.get(m)! - expenses.get(m)!)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t border-border">
            <tr>
              <td className="px-4 py-2.5 font-semibold text-ink">Last 12 months</td>
              <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-ink">{money(total(revenue))}</td>
              <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-ink">{money(total(expenses))}</td>
              <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{netText(total(revenue) - total(expenses))}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="mt-2 text-xs text-ink-faint">Click a month to see or record its expenses.</p>
    </div>
  );
}

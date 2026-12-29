import type { Metadata } from "next";
import { createAdminClient } from "@/lib/supabase/admin";
import { money, requireStaffPage, TZ } from "@/lib/staff";
import { REVENUE_GROUPS, revenueGroup, type RevenueGroup } from "@/lib/paymentKinds";

export const metadata: Metadata = { title: "Revenue | OTC Setup with Josie" };

// Finance > Revenue: what came in, less refunds: by month for the last 12
// months, by type, and the monthly access fees coming in now.
export default async function RevenuePage() {
  await requireStaffPage(true);
  const db = createAdminClient();
  const rows: { paid_at: string; kind: string; amount_cents: number; refunded_cents: number; undated: boolean }[] = [];
  for (let from = 0; ; from += 1000) {
    const { data } = await db.from("contact_payments").select("paid_at, kind, amount_cents, refunded_cents, undated").range(from, from + 999);
    rows.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  const { data: subs } = await db.from("subscriptions").select("status, amount_cents").in("status", ["active", "trialing", "past_due"]);

  // The last 12 months, oldest first (Eastern time).
  const monthKey = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: TZ }).slice(0, 7);
  const now = new Date();
  const months: string[] = [];
  for (let i = 11; i >= 0; i--) months.push(monthKey(new Date(now.getFullYear(), now.getMonth() - i, 15)));
  const monthLabel = (k: string) => new Date(`${k}-15T12:00:00`).toLocaleDateString("en-US", { month: "short" });
  const monthLong = (k: string) => new Date(`${k}-15T12:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" });

  const net = (r: (typeof rows)[number]) => r.amount_cents - r.refunded_cents;
  const byMonth = new Map<string, Record<RevenueGroup, number>>();
  const blank = () => Object.fromEntries(REVENUE_GROUPS.map((g) => [g, 0])) as Record<RevenueGroup, number>;
  for (const m of months) byMonth.set(m, blank());
  const allTime = blank();
  const last12 = blank();
  for (const r of rows) {
    const g = revenueGroup(r.kind);
    allTime[g] += net(r);
    // Payments from before the site with no date yet stay out of the months.
    if (r.undated) continue;
    const m = byMonth.get(monthKey(new Date(r.paid_at)));
    if (m) {
      m[g] += net(r);
      last12[g] += net(r);
    }
  }
  const sum = (o: Record<RevenueGroup, number>) => REVENUE_GROUPS.reduce((s, g) => s + o[g], 0);
  const monthTotals = months.map((m) => sum(byMonth.get(m)!));
  const thisMonth = monthTotals[monthTotals.length - 1];
  const mrr = (subs ?? []).reduce((s, x) => s + (x.amount_cents ?? 0), 0);

  // The bar chart: one series, so one color and no legend.
  const max = Math.max(...monthTotals, 1);
  const W = 720;
  const H = 220;
  const pad = { top: 16, bottom: 28, left: 8, right: 8 };
  const slot = (W - pad.left - pad.right) / months.length;
  const barW = Math.min(36, slot - 8);
  const plotH = H - pad.top - pad.bottom;
  const peak = monthTotals.indexOf(Math.max(...monthTotals));

  const tile = (label: string, value: string, sub: string) => (
    <div className="rounded-xl border border-border bg-surface p-4">
      <div className="text-xs font-semibold text-ink-soft">{label}</div>
      <div className="mt-1 font-display text-2xl font-bold text-ink">{value}</div>
      <div className="mt-0.5 text-xs text-ink-faint">{sub}</div>
    </div>
  );

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8">
      <h1 className="font-display text-2xl font-bold text-navy">Revenue</h1>
      <p className="mt-1 text-sm text-ink-soft">What came in through the site, less refunds.</p>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tile("This month", money(thisMonth), monthLong(months[months.length - 1]))}
        {tile("Last 12 months", money(sum(last12)), "Through the site")}
        {tile("All time", money(sum(allTime)), "Including before the site")}
        {tile("Monthly access", `${money(mrr)}/mo`, `${(subs ?? []).length} active subscription${(subs ?? []).length === 1 ? "" : "s"}`)}
      </div>

      <section className="mt-6 rounded-xl border border-border bg-surface p-4">
        <h2 className="text-sm font-bold text-ink">By month</h2>
        <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 h-auto w-full" role="img" aria-label="Net revenue by month for the last 12 months">
          <line x1={pad.left} x2={W - pad.right} y1={H - pad.bottom} y2={H - pad.bottom} className="stroke-border" strokeWidth="1" />
          {months.map((m, i) => {
            const v = Math.max(0, monthTotals[i]);
            const h = (v / max) * plotH;
            const x = pad.left + i * slot + (slot - barW) / 2;
            const y = H - pad.bottom - h;
            const r = Math.min(4, h / 2);
            return (
              <g key={m} className="group">
                <title>{`${monthLong(m)}: ${money(monthTotals[i])}`}</title>
                {/* A taller invisible target, so hovering is easy. */}
                <rect x={pad.left + i * slot} y={pad.top} width={slot} height={plotH} fill="transparent" />
                {h > 0 && (
                  <path
                    d={`M${x},${H - pad.bottom} V${y + r} Q${x},${y} ${x + r},${y} H${x + barW - r} Q${x + barW},${y} ${x + barW},${y + r} V${H - pad.bottom} Z`}
                    className="fill-accent opacity-90 group-hover:opacity-100"
                  />
                )}
                {(i === peak || i === months.length - 1) && v > 0 && (
                  <text x={x + barW / 2} y={y - 5} textAnchor="middle" className="fill-ink-soft text-[11px]">
                    {money(monthTotals[i]).replace(/\.00$/, "")}
                  </text>
                )}
                <text x={pad.left + i * slot + slot / 2} y={H - 9} textAnchor="middle" className="fill-ink-faint text-[11px]">
                  {monthLabel(m)}
                </text>
              </g>
            );
          })}
        </svg>
        <details className="mt-2">
          <summary className="cursor-pointer text-xs font-semibold text-ink-soft">Show as a table</summary>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border text-ink-faint">
                <tr>
                  <th className="px-2 py-1.5 font-semibold">Month</th>
                  {REVENUE_GROUPS.filter((g) => !g.startsWith("Past")).map((g) => (
                    <th key={g} className="px-2 py-1.5 text-right font-semibold">
                      {g}
                    </th>
                  ))}
                  <th className="px-2 py-1.5 text-right font-semibold">Net</th>
                </tr>
              </thead>
              <tbody>
                {[...months].reverse().map((m) => (
                  <tr key={m} className="border-b border-border-soft last:border-b-0">
                    <td className="px-2 py-1.5 text-ink">{monthLong(m)}</td>
                    {REVENUE_GROUPS.filter((g) => !g.startsWith("Past")).map((g) => (
                      <td key={g} className="px-2 py-1.5 text-right tabular-nums text-ink-soft">
                        {byMonth.get(m)![g] ? money(byMonth.get(m)![g]) : "\u2014"}
                      </td>
                    ))}
                    <td className="px-2 py-1.5 text-right font-semibold tabular-nums text-ink">{money(sum(byMonth.get(m)!))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>

      <section className="mt-6 overflow-x-auto rounded-xl border border-border bg-surface">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border text-xs text-ink-faint">
            <tr>
              <th className="px-3 py-2 font-semibold">By type</th>
              <th className="px-3 py-2 text-right font-semibold">Last 12 months</th>
              <th className="px-3 py-2 text-right font-semibold">All time</th>
            </tr>
          </thead>
          <tbody>
            {REVENUE_GROUPS.filter((g) => allTime[g] !== 0 || last12[g] !== 0).map((g) => (
              <tr key={g} className="border-b border-border-soft">
                <td className="px-3 py-2 text-ink">{g}</td>
                <td className="px-3 py-2 text-right tabular-nums text-ink-soft">{g.startsWith("Past") ? "\u2014" : money(last12[g])}</td>
                <td className="px-3 py-2 text-right tabular-nums text-ink">{money(allTime[g])}</td>
              </tr>
            ))}
            <tr>
              <td className="px-3 py-2 font-semibold text-ink">Total</td>
              <td className="px-3 py-2 text-right font-semibold tabular-nums text-ink">{money(sum(last12))}</td>
              <td className="px-3 py-2 text-right font-semibold tabular-nums text-ink">{money(sum(allTime))}</td>
            </tr>
          </tbody>
        </table>
      </section>
      <p className="mt-2 text-xs text-ink-faint">Payments from before the site with no date yet count in All time only.</p>
    </main>
  );
}

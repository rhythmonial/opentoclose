import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { todayISO } from "@/lib/staff";
import { dueIn, dueThisMonth, ensureExpenseTasks, money, shiftMonth } from "@/lib/expenses";
import { createExpense, deleteExpense, recordExpense, saveExpense, setExpenseActive } from "./actions";

const INPUT = "rounded-lg border border-border bg-bg px-2.5 py-1.5 text-sm text-ink";
const LABEL = "flex flex-col gap-1 text-xs font-semibold text-ink-soft";
const BTN = "rounded-lg bg-accent px-4 py-1.5 text-sm font-semibold text-white";
const SMALL = "rounded-lg border border-border px-2.5 py-1 text-xs font-semibold text-ink-soft hover:text-ink";

type Expense = {
  id: string;
  name: string;
  kind: string;
  amount_cents: number | null;
  due_day: number;
  due_month: number | null;
  frequency: string;
  category_id: string | null;
  notes: string;
};
type Category = { id: string; name: string };

// Category (type to search, or a new name to add one), name, due date and
// how often; then type and amount; then notes.
function ExpenseFields({ e, categories, year }: { e?: Expense; categories: Category[]; year: string }) {
  const due = e ? `${year}-${String(e.due_month ?? new Date().getMonth() + 1).padStart(2, "0")}-${String(e.due_day).padStart(2, "0")}` : "";
  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-4">
        <label className={LABEL}>
          Category
          <input
            name="category"
            list="expense-categories"
            defaultValue={categories.find((c) => c.id === e?.category_id)?.name ?? ""}
            placeholder="Search or add"
            className={INPUT}
          />
        </label>
        <label className={LABEL}>
          Name
          <input name="name" required defaultValue={e?.name} className={INPUT} />
        </label>
        <label className={LABEL}>
          Due date
          <input name="due_date" type="date" required defaultValue={due} className={INPUT} />
        </label>
        <label className={LABEL}>
          Frequency
          <select name="frequency" defaultValue={e?.frequency ?? "monthly"} className={INPUT}>
            <option value="monthly">Monthly (on that day)</option>
            <option value="annual">Yearly (on that date)</option>
          </select>
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <label className={LABEL}>
          Type
          <select name="kind" defaultValue={e?.kind ?? "fixed"} className={INPUT}>
            <option value="fixed">Fixed (same each time)</option>
            <option value="variable">Variable (record each time)</option>
          </select>
        </label>
        <label className={LABEL}>
          Amount ($, or about for variable)
          <input name="amount" inputMode="decimal" defaultValue={e?.amount_cents != null ? String(e.amount_cents / 100) : ""} className={INPUT} />
        </label>
      </div>
      <label className={LABEL}>
        Notes
        <input name="notes" defaultValue={e?.notes} className={INPUT} />
      </label>
    </div>
  );
}

const monthName = (ym: string, opts: Intl.DateTimeFormatOptions = { month: "long", year: "numeric" }) =>
  new Date(`${ym}-15T12:00:00Z`).toLocaleDateString("en-US", { ...opts, timeZone: "UTC" });

// Finance > Tracking > Expenses: what's paid each month. Fixed ones are
// recorded when their task is checked off; variable ones are recorded here
// (their task links here). The month shown is in the address (?month=).
export async function ExpensesSection({ month: monthParam, expense: openId }: { month?: string; expense?: string }) {
  const supabase = await createClient();
  await ensureExpenseTasks(supabase);
  const today = todayISO();
  const ym = /^\d{4}-\d{2}$/.test(monthParam ?? "") ? (monthParam as string) : today.slice(0, 7);
  const first12 = `${shiftMonth(ym, -11)}-01`;
  const [{ data: expenseRows }, { data: allEntries }, { data: taskRows }, { data: categoryRows }] = await Promise.all([
    supabase.from("expenses").select("*").order("due_day").order("name"),
    supabase.from("expense_entries").select("*"),
    supabase.from("staff_tasks").select("expense_id, done_at").eq("expense_month", `${ym}-01`).not("expense_id", "is", null),
    supabase.from("expense_categories").select("id, name").order("sort_order").order("name"),
  ]);
  const categories = categoryRows ?? [];
  const entryRows = (allEntries ?? []).filter((x) => x.month >= first12 && x.month <= `${ym}-01`);
  const expenses = expenseRows ?? [];
  const entries = entryRows ?? [];
  const entry = (id: string, m: string) => entries.find((x) => x.expense_id === id && x.month === `${m}-01`);
  const paid = new Set((taskRows ?? []).filter((t) => t.done_at).map((t) => t.expense_id));
  const active = expenses.filter((e) => e.active);
  // This month's: the monthly ones and the yearly ones due this month.
  const dueNow = active.filter((e) => dueThisMonth(e, ym));
  const recordedThis = entries.filter((x) => x.month === `${ym}-01`).reduce((s, x) => s + x.amount_cents, 0);
  const expected = dueNow.reduce((s, e) => s + (entry(e.id, ym)?.amount_cents ?? e.amount_cents ?? 0), 0);
  const fixedMonthly = active.filter((e) => e.kind === "fixed" && e.frequency !== "annual").reduce((s, e) => s + (e.amount_cents ?? 0), 0);
  const last12 = entries.reduce((s, x) => s + x.amount_cents, 0);
  const lastMonth = entries.filter((x) => x.month === `${shiftMonth(ym, -1)}-01`).reduce((s, x) => s + x.amount_cents, 0);
  // By month (the 12 months up to the one shown) and by category.
  const months = Array.from({ length: 12 }, (_, i) => shiftMonth(ym, i - 11));
  const categoryOf = new Map(expenses.map((e) => [e.id, e.category_id]));
  const catName = (id: string | null | undefined) => categories.find((c) => c.id === id)?.name ?? "Uncategorized";
  const monthTotals = months.map((m) => entries.filter((x) => x.month === `${m}-01`).reduce((t, x) => t + x.amount_cents, 0));
  const byMonthCat = (m: string, cat: string) =>
    entries.filter((x) => x.month === `${m}-01` && catName(categoryOf.get(x.expense_id)) === cat).reduce((t, x) => t + x.amount_cents, 0);
  const catNames = [...new Set([...categories.map((c) => c.name), "Uncategorized"])];
  const catTotals = catNames
    .map((name) => ({
      name,
      last12: entries.filter((x) => catName(categoryOf.get(x.expense_id)) === name).reduce((t, x) => t + x.amount_cents, 0),
      all: (allEntries ?? []).filter((x) => catName(categoryOf.get(x.expense_id)) === name).reduce((t, x) => t + x.amount_cents, 0),
    }))
    .filter((c) => c.all !== 0);
  const shownCats = catNames.filter((n) => catTotals.some((c) => c.name === n));
  const allTime = (allEntries ?? []).reduce((t, x) => t + x.amount_cents, 0);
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
      <div className="mt-1 font-display text-xl font-bold text-ink">{value}</div>
      <div className="mt-0.5 text-xs text-ink-faint">{sub}</div>
    </div>
  );
  const nav = "rounded-lg border border-border px-3 py-1.5 text-sm font-semibold text-ink-soft hover:text-ink";

  return (
    <div>
      <p className="mt-1 text-sm text-ink-soft">
        Each expense shows in My Tasks in red on its due day. Checking off a fixed one records its amount; a variable one links here to record what it came to.
      </p>

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tile(monthName(ym, { month: "long" }), money(recordedThis), `of about ${money(expected)}`)}
        {tile("Last month", money(lastMonth), monthName(shiftMonth(ym, -1)))}
        {tile("Fixed each month", money(fixedMonthly), `${active.filter((e) => e.kind === "fixed").length} fixed, ${active.filter((e) => e.kind === "variable").length} variable`)}
        {tile("Last 12 months", money(last12), `${monthName(shiftMonth(ym, -11), { month: "short", year: "numeric" })} to ${monthName(ym, { month: "short", year: "numeric" })}`)}
      </div>

      <section className="mt-6 rounded-xl border border-border bg-surface p-4">
        <h2 className="text-sm font-bold text-ink">By month</h2>
        <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 h-auto w-full" role="img" aria-label="Expenses by month for the last 12 months">
          <line x1={pad.left} x2={W - pad.right} y1={H - pad.bottom} y2={H - pad.bottom} className="stroke-border" strokeWidth="1" />
          {months.map((m, i) => {
            const v = Math.max(0, monthTotals[i]);
            const h = (v / max) * plotH;
            const x = pad.left + i * slot + (slot - barW) / 2;
            const y = H - pad.bottom - h;
            const rr = Math.min(4, h / 2);
            return (
              <g key={m} className="group">
                <title>{`${monthName(m)}: ${money(monthTotals[i])}`}</title>
                <rect x={pad.left + i * slot} y={pad.top} width={slot} height={plotH} fill="transparent" />
                {h > 0 && (
                  <path
                    d={`M${x},${H - pad.bottom} V${y + rr} Q${x},${y} ${x + rr},${y} H${x + barW - rr} Q${x + barW},${y} ${x + barW},${y + rr} V${H - pad.bottom} Z`}
                    className="fill-accent opacity-90 group-hover:opacity-100"
                  />
                )}
                {(i === peak || i === months.length - 1) && v > 0 && (
                  <text x={x + barW / 2} y={y - 5} textAnchor="middle" className="fill-ink-soft text-[11px]">
                    {money(monthTotals[i]).replace(/\.00$/, "")}
                  </text>
                )}
                <text x={pad.left + i * slot + slot / 2} y={H - 9} textAnchor="middle" className="fill-ink-faint text-[11px]">
                  {monthName(m, { month: "short" })}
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
                  {shownCats.map((c) => (
                    <th key={c} className="px-2 py-1.5 text-right font-semibold">
                      {c}
                    </th>
                  ))}
                  <th className="px-2 py-1.5 text-right font-semibold">Total</th>
                </tr>
              </thead>
              <tbody>
                {[...months].reverse().map((m, i) => (
                  <tr key={m} className="border-b border-border-soft last:border-b-0">
                    <td className="px-2 py-1.5 text-ink">{monthName(m)}</td>
                    {shownCats.map((c) => (
                      <td key={c} className="px-2 py-1.5 text-right tabular-nums text-ink-soft">
                        {byMonthCat(m, c) ? money(byMonthCat(m, c)) : "\u2014"}
                      </td>
                    ))}
                    <td className="px-2 py-1.5 text-right font-semibold tabular-nums text-ink">{money(monthTotals[months.length - 1 - i])}</td>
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
              <th className="px-3 py-2 font-semibold">By category</th>
              <th className="px-3 py-2 text-right font-semibold">Last 12 months</th>
              <th className="px-3 py-2 text-right font-semibold">All time</th>
            </tr>
          </thead>
          <tbody>
            {catTotals.map((c) => (
              <tr key={c.name} className="border-b border-border-soft">
                <td className="px-3 py-2 text-ink">{c.name}</td>
                <td className="px-3 py-2 text-right tabular-nums text-ink-soft">{money(c.last12)}</td>
                <td className="px-3 py-2 text-right tabular-nums text-ink">{money(c.all)}</td>
              </tr>
            ))}
            {catTotals.length === 0 && (
              <tr>
                <td colSpan={3} className="px-3 py-3 text-ink-faint">
                  Nothing recorded yet.
                </td>
              </tr>
            )}
            <tr>
              <td className="px-3 py-2 font-semibold text-ink">Total</td>
              <td className="px-3 py-2 text-right font-semibold tabular-nums text-ink">{money(last12)}</td>
              <td className="px-3 py-2 text-right font-semibold tabular-nums text-ink">{money(allTime)}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-lg font-bold text-ink">{monthName(ym)}</h2>
        <div className="flex gap-2">
          <Link href={`/dashboard/tracking?view=expenses&month=${shiftMonth(ym, -1)}`} className={nav} aria-label="Previous month">
            &larr;
          </Link>
          <Link href="/dashboard/tracking?view=expenses" className={nav}>
            This month
          </Link>
          <Link href={`/dashboard/tracking?view=expenses&month=${shiftMonth(ym, 1)}`} className={nav} aria-label="Next month">
            &rarr;
          </Link>
        </div>
      </div>
      <div className="mt-3 overflow-x-auto rounded-xl border border-border bg-surface">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead>
            <tr className="border-b border-border-soft bg-bg text-xs font-bold uppercase tracking-wide text-ink-faint">
              <th className="px-4 py-2.5">Due</th>
              <th className="px-4 py-2.5">Expense</th>
              <th className="px-4 py-2.5">Usually</th>
              <th className="px-4 py-2.5">This month</th>
              <th className="px-4 py-2.5">Status</th>
            </tr>
          </thead>
          <tbody>
            {dueNow.map((e) => {
              const x = entry(e.id, ym);
              const due = dueIn(ym, e.due_day);
              const late = !x && !paid.has(e.id) && due < today;
              return (
                <tr key={e.id} id={`exp-${e.id}`} className={`scroll-mt-24 border-b border-border-soft last:border-0 ${openId === e.id ? "bg-accent-soft/40" : ""}`}>
                  <td className={`whitespace-nowrap px-4 py-2.5 ${late ? "font-semibold text-danger" : "text-ink-soft"}`}>
                    {new Date(`${due}T12:00:00Z`).toLocaleDateString("en-US", { month: "2-digit", day: "2-digit", timeZone: "UTC" })}
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="font-semibold text-ink">{e.name}</div>
                    <div className="text-xs text-ink-faint">
                      {catName(e.category_id)} · {e.kind === "fixed" ? "Fixed" : "Variable"}
                      {e.frequency === "annual" ? " · yearly" : ""}
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-ink-soft">{money(e.amount_cents)}</td>
                  <td className="px-4 py-2.5">
                    <form action={recordExpense} className="flex items-center gap-1.5">
                      <input type="hidden" name="expense_id" value={e.id} />
                      <input type="hidden" name="month" value={ym} />
                      <input
                        name="amount"
                        inputMode="decimal"
                        defaultValue={x ? String(x.amount_cents / 100) : ""}
                        placeholder={e.kind === "variable" ? "Amount" : e.amount_cents != null ? String(e.amount_cents / 100) : "Amount"}
                        autoFocus={openId === e.id && !x}
                        className={`${INPUT} w-28`}
                        aria-label={`${e.name} amount for ${monthName(ym)}`}
                      />
                      <button type="submit" className={SMALL}>
                        Save
                      </button>
                    </form>
                  </td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        x ? "bg-success-soft text-success" : late ? "bg-danger/10 text-danger" : "bg-border-soft text-ink-soft"
                      }`}
                    >
                      {x ? "Recorded" : paid.has(e.id) ? "Paid, no amount" : late ? "Late" : "Due"}
                    </span>
                  </td>
                </tr>
              );
            })}
            {dueNow.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-ink-faint">
                  Nothing due this month. Add expenses below.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <datalist id="expense-categories">
        {categories.map((c) => (
          <option key={c.id} value={c.name} />
        ))}
      </datalist>
      <h2 className="mt-10 font-display text-lg font-bold text-ink">All expenses</h2>
      <p className="mt-1 text-xs text-ink-faint">Type a new name in Category to add a category.</p>
      <details className="mt-3 rounded-xl border border-border bg-surface p-4">
        <summary className="cursor-pointer text-sm font-bold text-ink">+ New expense</summary>
        <form action={createExpense} className="mt-3">
          <ExpenseFields categories={categories} year={ym.slice(0, 4)} />
          <button type="submit" className={`${BTN} mt-3`}>
            Add expense
          </button>
        </form>
      </details>
      <ul className="mt-3 flex flex-col gap-3">
        {expenses.map((e) => (
          <li key={e.id} className={`rounded-xl border border-border bg-surface ${e.active ? "" : "opacity-60"}`}>
            <details>
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 [&::-webkit-details-marker]:hidden">
                <span className="min-w-0 flex-1">
                  <span className="font-semibold text-ink">{e.name}</span>
                  {!e.active && <span className="ml-2 rounded-full bg-border-soft px-2 py-0.5 text-[11px] font-semibold text-ink-soft">Stopped</span>}
                  {e.notes && <span className="block text-xs text-ink-soft">{e.notes}</span>}
                </span>
                <span className="text-xs text-ink-soft">
                  {catName(e.category_id)} · {e.kind === "fixed" ? "Fixed" : "Variable"} ·{" "}
                  {e.frequency === "annual"
                    ? `yearly, due ${new Date(Date.UTC(2000, (e.due_month ?? 1) - 1, e.due_day, 12)).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}`
                    : `due the ${e.due_day}${[1, 21, 31].includes(e.due_day) ? "st" : [2, 22].includes(e.due_day) ? "nd" : [3, 23].includes(e.due_day) ? "rd" : "th"}`}
                </span>
                <span className="text-sm font-bold text-ink">{money(e.amount_cents)}</span>
              </summary>
              <div className="border-t border-border-soft px-4 py-3">
                <form action={saveExpense}>
                  <input type="hidden" name="id" value={e.id} />
                  <ExpenseFields e={e} categories={categories} year={ym.slice(0, 4)} />
                  <button type="submit" className={`${BTN} mt-3`}>
                    Save
                  </button>
                </form>
                <div className="mt-4">
                  <div className="text-xs font-bold uppercase tracking-wide text-ink-faint">Last 12 months</div>
                  <div className="mt-1 flex flex-wrap gap-2 text-xs">
                    {Array.from({ length: 12 }, (_, i) => shiftMonth(ym, i - 11)).map((m) => (
                      <Link key={m} href={`/dashboard/tracking?view=expenses&month=${m}&expense=${e.id}#exp-${e.id}`} className="rounded-lg border border-border px-2 py-1 text-ink-soft hover:text-ink">
                        {monthName(m, { month: "short" })} {entry(e.id, m) ? money(entry(e.id, m)!.amount_cents) : "–"}
                      </Link>
                    ))}
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <form action={setExpenseActive}>
                    <input type="hidden" name="id" value={e.id} />
                    <input type="hidden" name="active" value={e.active ? "0" : "1"} />
                    <button type="submit" className={SMALL}>
                      {e.active ? "Stop (no more tasks)" : "Start again"}
                    </button>
                  </form>
                  <form action={deleteExpense} className="ml-auto">
                    <input type="hidden" name="id" value={e.id} />
                    <button type="submit" className="text-xs font-semibold text-danger hover:underline">
                      Delete with its history
                    </button>
                  </form>
                </div>
              </div>
            </details>
          </li>
        ))}
      </ul>
    </div>
  );
}

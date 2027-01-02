import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireStaffPage, todayISO } from "@/lib/staff";
import { dueIn, ensureExpenseTasks, money, shiftMonth } from "@/lib/expenses";
import { createExpense, deleteExpense, recordExpense, saveExpense, setExpenseActive } from "./actions";

export const metadata: Metadata = { title: "Expenses | OTC Setup with Josie" };

const INPUT = "rounded-lg border border-border bg-bg px-2.5 py-1.5 text-sm text-ink";
const LABEL = "flex flex-col gap-1 text-xs font-semibold text-ink-soft";
const BTN = "rounded-lg bg-accent px-4 py-1.5 text-sm font-semibold text-white";
const SMALL = "rounded-lg border border-border px-2.5 py-1 text-xs font-semibold text-ink-soft hover:text-ink";

type Expense = { id: string; name: string; kind: string; amount_cents: number | null; due_day: number; notes: string };

function ExpenseFields({ e }: { e?: Expense }) {
  return (
    <div className="grid gap-3 sm:grid-cols-4">
      <label className={`${LABEL} sm:col-span-2`}>
        Name
        <input name="name" required defaultValue={e?.name} className={INPUT} />
      </label>
      <label className={LABEL}>
        Fixed or variable
        <select name="kind" defaultValue={e?.kind ?? "fixed"} className={INPUT}>
          <option value="fixed">Fixed (same each month)</option>
          <option value="variable">Variable (record each month)</option>
        </select>
      </label>
      <label className={LABEL}>
        Due day of the month
        <input name="due_day" type="number" min={1} max={31} required defaultValue={e?.due_day ?? 1} className={INPUT} />
      </label>
      <label className={LABEL}>
        Amount ($, or about for variable)
        <input name="amount" inputMode="decimal" defaultValue={e?.amount_cents != null ? String(e.amount_cents / 100) : ""} className={INPUT} />
      </label>
      <label className={`${LABEL} sm:col-span-3`}>
        Notes
        <input name="notes" defaultValue={e?.notes} className={INPUT} />
      </label>
    </div>
  );
}

const monthName = (ym: string, opts: Intl.DateTimeFormatOptions = { month: "long", year: "numeric" }) =>
  new Date(`${ym}-15T12:00:00Z`).toLocaleDateString("en-US", { ...opts, timeZone: "UTC" });

// Finance > Expenses: what's paid each month. Fixed ones are recorded when
// their task is checked off; variable ones are recorded here (their task
// links here). The month shown is in the address (?month=).
export default async function ExpensesPage({ searchParams }: { searchParams: Promise<{ month?: string; expense?: string }> }) {
  await requireStaffPage(true);
  const { month: monthParam, expense: openId } = await searchParams;
  const supabase = await createClient();
  await ensureExpenseTasks(supabase);
  const today = todayISO();
  const ym = /^\d{4}-\d{2}$/.test(monthParam ?? "") ? (monthParam as string) : today.slice(0, 7);
  const first12 = `${shiftMonth(ym, -11)}-01`;
  const [{ data: expenseRows }, { data: entryRows }, { data: taskRows }] = await Promise.all([
    supabase.from("expenses").select("*").order("due_day").order("name"),
    supabase.from("expense_entries").select("*").gte("month", first12).lte("month", `${ym}-01`),
    supabase.from("staff_tasks").select("expense_id, done_at").eq("expense_month", `${ym}-01`).not("expense_id", "is", null),
  ]);
  const expenses = expenseRows ?? [];
  const entries = entryRows ?? [];
  const entry = (id: string, m: string) => entries.find((x) => x.expense_id === id && x.month === `${m}-01`);
  const paid = new Set((taskRows ?? []).filter((t) => t.done_at).map((t) => t.expense_id));
  const active = expenses.filter((e) => e.active);
  const recordedThis = entries.filter((x) => x.month === `${ym}-01`).reduce((s, x) => s + x.amount_cents, 0);
  const expected = active.reduce((s, e) => s + (entry(e.id, ym)?.amount_cents ?? e.amount_cents ?? 0), 0);
  const fixedMonthly = active.filter((e) => e.kind === "fixed").reduce((s, e) => s + (e.amount_cents ?? 0), 0);
  const last12 = entries.reduce((s, x) => s + x.amount_cents, 0);
  const lastMonth = entries.filter((x) => x.month === `${shiftMonth(ym, -1)}-01`).reduce((s, x) => s + x.amount_cents, 0);
  const tile = (label: string, value: string, sub: string) => (
    <div className="rounded-xl border border-border bg-surface p-4">
      <div className="text-xs font-semibold text-ink-soft">{label}</div>
      <div className="mt-1 font-display text-xl font-bold text-ink">{value}</div>
      <div className="mt-0.5 text-xs text-ink-faint">{sub}</div>
    </div>
  );
  const nav = "rounded-lg border border-border px-3 py-1.5 text-sm font-semibold text-ink-soft hover:text-ink";

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-7 sm:px-6 sm:py-9">
      <h1 className="font-display text-2xl font-bold text-ink sm:text-[28px]">Expenses</h1>
      <p className="mt-1 text-sm text-ink-soft">
        Each expense shows in My Tasks in red on its due day. Checking off a fixed one records its amount; a variable one links here to record what it came to.
      </p>

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tile(monthName(ym, { month: "long" }), money(recordedThis), `of about ${money(expected)}`)}
        {tile("Last month", money(lastMonth), monthName(shiftMonth(ym, -1)))}
        {tile("Fixed each month", money(fixedMonthly), `${active.filter((e) => e.kind === "fixed").length} fixed, ${active.filter((e) => e.kind === "variable").length} variable`)}
        {tile("Last 12 months", money(last12), `${monthName(shiftMonth(ym, -11), { month: "short", year: "numeric" })} to ${monthName(ym, { month: "short", year: "numeric" })}`)}
      </div>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-lg font-bold text-ink">{monthName(ym)}</h2>
        <div className="flex gap-2">
          <Link href={`/dashboard/expenses?month=${shiftMonth(ym, -1)}`} className={nav} aria-label="Previous month">
            &larr;
          </Link>
          <Link href="/dashboard/expenses" className={nav}>
            This month
          </Link>
          <Link href={`/dashboard/expenses?month=${shiftMonth(ym, 1)}`} className={nav} aria-label="Next month">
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
            {active.map((e) => {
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
                    <div className="text-xs text-ink-faint">{e.kind === "fixed" ? "Fixed" : "Variable"}</div>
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
            {active.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-ink-faint">
                  No expenses yet. Add one below.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <h2 className="mt-10 font-display text-lg font-bold text-ink">All expenses</h2>
      <details className="mt-3 rounded-xl border border-border bg-surface p-4">
        <summary className="cursor-pointer text-sm font-bold text-ink">+ New expense</summary>
        <form action={createExpense} className="mt-3">
          <ExpenseFields />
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
                  {e.kind === "fixed" ? "Fixed" : "Variable"} · due the {e.due_day}
                  {[1, 21, 31].includes(e.due_day) ? "st" : [2, 22].includes(e.due_day) ? "nd" : [3, 23].includes(e.due_day) ? "rd" : "th"}
                </span>
                <span className="text-sm font-bold text-ink">{money(e.amount_cents)}</span>
              </summary>
              <div className="border-t border-border-soft px-4 py-3">
                <form action={saveExpense}>
                  <input type="hidden" name="id" value={e.id} />
                  <ExpenseFields e={e} />
                  <button type="submit" className={`${BTN} mt-3`}>
                    Save
                  </button>
                </form>
                <div className="mt-4">
                  <div className="text-xs font-bold uppercase tracking-wide text-ink-faint">Last 12 months</div>
                  <div className="mt-1 flex flex-wrap gap-2 text-xs">
                    {Array.from({ length: 12 }, (_, i) => shiftMonth(ym, i - 11)).map((m) => (
                      <Link key={m} href={`/dashboard/expenses?month=${m}&expense=${e.id}#exp-${e.id}`} className="rounded-lg border border-border px-2 py-1 text-ink-soft hover:text-ink">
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
    </main>
  );
}

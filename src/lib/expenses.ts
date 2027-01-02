import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { todayISO } from "@/lib/staff";
import { easternYmd } from "@/lib/audits";

type Db = SupabaseClient<Database>;
type Expense = Database["public"]["Tables"]["expenses"]["Row"];

export const money = (cents: number | null) =>
  cents === null ? "–" : (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });

// The first of the month `delta` months from `ym` (YYYY-MM), as YYYY-MM.
export const shiftMonth = (ym: string, delta: number) => {
  const d = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1 + delta, 1, 12));
  return d.toISOString().slice(0, 7);
};
// An expense's due date in a month: its day, or the month's last day.
export const dueIn = (ym: string, day: number) => {
  const last = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0)).getUTCDate();
  return `${ym}-${String(Math.min(day, last)).padStart(2, "0")}`;
};
// Whether an expense is due in a month: every month, or a yearly one's month.
export const dueThisMonth = (e: { frequency: string; due_month: number | null }, ym: string) =>
  e.frequency !== "annual" || Number(ym.slice(5, 7)) === (e.due_month ?? 1);
export const expenseHref = (id: string, ym: string) => `/dashboard/tracking?view=expenses&month=${ym}&expense=${id}#exp-${id}`;

export function expenseTask(e: Expense, ym: string) {
  return {
    owner_id: e.owner_id,
    title: e.kind === "fixed" ? `Pay ${e.name}${e.amount_cents !== null ? ` (${money(e.amount_cents)})` : ""}` : `Pay ${e.name} and record the amount`,
    due_date: dueIn(ym, e.due_day),
    link: e.kind === "variable" ? expenseHref(e.id, ym) : null,
    recurrence: "none",
    expense_id: e.id,
    expense_month: `${ym}-01`,
  };
}

// Each active expense has a task for this month (a yearly one, in its month), and for next month once
// it's due within two weeks (not for months before the expense was added).
export async function ensureExpenseTasks(db: Db) {
  const { data: expenses } = await db.from("expenses").select("*").eq("active", true);
  if (!expenses?.length) return;
  const today = todayISO();
  const ym = today.slice(0, 7);
  const soon = new Date(`${today}T12:00:00Z`);
  soon.setUTCDate(soon.getUTCDate() + 14);
  const soonYmd = soon.toISOString().slice(0, 10);
  const { data: have } = await db
    .from("staff_tasks")
    .select("expense_id, expense_month")
    .in("expense_id", expenses.map((e) => e.id))
    .in("expense_month", [`${ym}-01`, `${shiftMonth(ym, 1)}-01`]);
  const has = new Set((have ?? []).map((t) => `${t.expense_id}|${t.expense_month}`));
  const rows = [];
  for (const e of expenses) {
    const added = easternYmd(e.created_at);
    for (const m of [ym, shiftMonth(ym, 1)]) {
      if (!dueThisMonth(e, m)) continue;
      const due = dueIn(m, e.due_day);
      if (has.has(`${e.id}|${m}-01`) || due < added.slice(0, 8) + "01" || (m !== ym && due > soonYmd)) continue;
      // Added after this month's due day: start next month.
      if (m === added.slice(0, 7) && due < added) continue;
      rows.push(expenseTask(e, m));
    }
  }
  // One at a time: a task another run just made fails alone on the unique index.
  for (const r of rows) await db.from("staff_tasks").insert(r);
}

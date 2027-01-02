"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { staffUser } from "@/lib/staff";
import { ensureExpenseTasks, expenseTask } from "@/lib/expenses";

const UUID = /^[0-9a-f-]{36}$/i;
const MONTH = /^\d{4}-\d{2}$/;

function refresh() {
  revalidatePath("/dashboard/expenses");
  revalidatePath("/dashboard/tasks");
  revalidatePath("/dashboard");
}

const dollars = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").replace(/[$,\s]/g, "");
  const n = Number(s);
  return s === "" || !Number.isFinite(n) || n < 0 ? null : Math.round(n * 100);
};

function fields(form: FormData) {
  return {
    name: String(form.get("name") ?? "").trim().slice(0, 200),
    kind: form.get("kind") === "variable" ? "variable" : "fixed",
    amount_cents: dollars(form.get("amount")),
    due_day: Math.max(1, Math.min(31, Math.floor(Number(form.get("due_day")) || 1))),
    notes: String(form.get("notes") ?? "").trim().slice(0, 2000),
  };
}

async function dev() {
  const me = await staffUser();
  return me?.isDev ? { me, supabase: await createClient() } : null;
}

export async function createExpense(form: FormData) {
  const d = await dev();
  const f = fields(form);
  if (!d || !f.name) return;
  await d.supabase.from("expenses").insert({ ...f, owner_id: d.me.id });
  await ensureExpenseTasks(d.supabase);
  refresh();
}

// Saving an expense updates its open tasks (name, amount, due day).
export async function saveExpense(form: FormData) {
  const d = await dev();
  const id = String(form.get("id") ?? "");
  const f = fields(form);
  if (!d || !UUID.test(id) || !f.name) return;
  const { data: e } = await d.supabase.from("expenses").update(f).eq("id", id).select("*").single();
  if (e) {
    const { data: open } = await d.supabase.from("staff_tasks").select("id, expense_month").eq("expense_id", id).is("done_at", null);
    for (const t of open ?? []) {
      const { title, due_date, link } = expenseTask(e, (t.expense_month ?? "").slice(0, 7));
      await d.supabase.from("staff_tasks").update({ title, due_date, link }).eq("id", t.id);
    }
  }
  refresh();
}

// Stopping an expense removes its open tasks; starting it again adds them.
export async function setExpenseActive(form: FormData) {
  const d = await dev();
  const id = String(form.get("id") ?? "");
  if (!d || !UUID.test(id)) return;
  const active = form.get("active") === "1";
  await d.supabase.from("expenses").update({ active }).eq("id", id);
  if (!active) await d.supabase.from("staff_tasks").delete().eq("expense_id", id).is("done_at", null);
  else await ensureExpenseTasks(d.supabase);
  refresh();
}

export async function deleteExpense(form: FormData) {
  const d = await dev();
  const id = String(form.get("id") ?? "");
  if (!d || !UUID.test(id)) return;
  await d.supabase.from("expenses").delete().eq("id", id);
  refresh();
}

// What an expense came to in a month. A blank amount clears it. Recording a
// variable expense's amount marks that month's task done.
export async function recordExpense(form: FormData) {
  const d = await dev();
  const id = String(form.get("expense_id") ?? "");
  const ym = String(form.get("month") ?? "");
  if (!d || !UUID.test(id) || !MONTH.test(ym)) return;
  const amount = dollars(form.get("amount"));
  const month = `${ym}-01`;
  if (amount === null) {
    await d.supabase.from("expense_entries").delete().eq("expense_id", id).eq("month", month);
  } else {
    await d.supabase
      .from("expense_entries")
      .upsert({ expense_id: id, month, amount_cents: amount, note: String(form.get("note") ?? "").trim().slice(0, 500) }, { onConflict: "expense_id,month" });
    await d.supabase
      .from("staff_tasks")
      .update({ done_at: new Date().toISOString() })
      .eq("expense_id", id)
      .eq("expense_month", month)
      .is("done_at", null);
  }
  refresh();
}

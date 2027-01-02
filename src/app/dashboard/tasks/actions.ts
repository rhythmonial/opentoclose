"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { staffUser, todayISO } from "@/lib/staff";
import { startFollowingTasks } from "@/lib/templateLaunch";

const RECUR = ["none", "daily", "weekly", "monthly", "yearly"] as const;
const UUID = /^[0-9a-f-]{36}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
// A page of the site picked for the task ("" for none).
const linkOf = (form: FormData) => {
  const v = String(form.get("link") ?? "").trim();
  return /^\/[^\s]{0,299}$/.test(v) && !v.startsWith("//") ? v : null;
};

function refresh() {
  revalidatePath("/dashboard/tasks");
  revalidatePath("/dashboard");
}

export async function addTask(form: FormData) {
  const me = await staffUser();
  if (!me) return;
  const title = String(form.get("title") ?? "").trim().slice(0, 300);
  if (!title) return;
  const due = String(form.get("due_date") ?? "");
  const recurrence = String(form.get("recurrence") ?? "none");
  const client = String(form.get("client_account_id") ?? "");
  const supabase = await createClient();
  await supabase.from("staff_tasks").insert({
    owner_id: me.id,
    title,
    notes: String(form.get("notes") ?? "").slice(0, 4000),
    due_date: DATE.test(due) ? due : null,
    recurrence: (RECUR as readonly string[]).includes(recurrence) ? recurrence : "none",
    client_account_id: UUID.test(client) ? client : null,
    link: linkOf(form),
  });
  refresh();
}

// The next due date of a repeating task (from its due date, or today).
function nextDue(from: string | null, recurrence: string): string {
  const d = new Date(`${from ?? new Date().toISOString().slice(0, 10)}T12:00:00Z`);
  if (recurrence === "daily") d.setUTCDate(d.getUTCDate() + 1);
  if (recurrence === "weekly") d.setUTCDate(d.getUTCDate() + 7);
  if (recurrence === "monthly") d.setUTCMonth(d.getUTCMonth() + 1);
  if (recurrence === "yearly") d.setUTCFullYear(d.getUTCFullYear() + 1);
  return d.toISOString().slice(0, 10);
}

// Done (or not). Completing a repeating task makes its next one.
export async function setTaskDone(form: FormData) {
  const me = await staffUser();
  const id = String(form.get("id") ?? "");
  if (!me || !UUID.test(id)) return;
  const done = form.get("done") === "1";
  const supabase = await createClient();
  const { data: task } = await supabase.from("staff_tasks").select("*").eq("id", id).single();
  if (!task) return;
  await supabase.from("staff_tasks").update({ done_at: done ? new Date().toISOString() : null }).eq("id", id);
  if (done && !task.done_at) await startFollowingTasks(supabase, id);
  // A support question: done closes it and goes in the client's work log
  // (with the time spent, if given); not done puts it back in the queue.
  if (task.support_ticket_id && done !== Boolean(task.done_at)) {
    const admin = createAdminClient();
    const { data: ticket } = await admin.from("support_tickets").select("client_id, subject, step_id").eq("id", task.support_ticket_id).single();
    if (ticket) {
      await admin
        .from("support_tickets")
        .update({ status: done ? "closed" : "open", updated_at: new Date().toISOString() })
        .eq("id", task.support_ticket_id);
      if (done) {
        const hours = Math.max(0, Math.min(24, Math.round((Number(form.get("hours")) || 0) * 100) / 100));
        await admin.from("hours_log").insert({
          client_id: ticket.client_id,
          hours,
          description: `Support: ${ticket.subject} (closed ticket${hours ? "" : ", no time logged"})`.slice(0, 500),
          step_ids: ticket.step_id ? [ticket.step_id] : [],
          logged_date: todayISO(),
          logged_by: me.id,
        });
      }
      revalidatePath("/dashboard/clients", "layout");
      revalidatePath("/dashboard/setups");
      revalidatePath("/support");
    }
  }
  // Paying a fixed expense records its amount for the month.
  if (done && !task.done_at && task.expense_id && task.expense_month) {
    const { data: exp } = await supabase.from("expenses").select("kind, amount_cents").eq("id", task.expense_id).single();
    if (exp?.kind === "fixed" && exp.amount_cents !== null) {
      await supabase
        .from("expense_entries")
        .upsert({ expense_id: task.expense_id, month: task.expense_month, amount_cents: exp.amount_cents }, { onConflict: "expense_id,month", ignoreDuplicates: true });
    }
    revalidatePath("/dashboard/tracking");
  }
  if (done && !task.done_at && task.recurrence !== "none") {
    await supabase.from("staff_tasks").insert({
      owner_id: task.owner_id,
      title: task.title,
      notes: task.notes,
      due_date: nextDue(task.due_date, task.recurrence),
      recurrence: task.recurrence,
      client_account_id: task.client_account_id,
      link: task.link,
    });
  }
  refresh();
}

export async function updateTask(form: FormData) {
  const me = await staffUser();
  const id = String(form.get("id") ?? "");
  if (!me || !UUID.test(id)) return;
  const title = String(form.get("title") ?? "").trim().slice(0, 300);
  const due = String(form.get("due_date") ?? "");
  const recurrence = String(form.get("recurrence") ?? "none");
  const client = String(form.get("client_account_id") ?? "");
  const supabase = await createClient();
  await supabase
    .from("staff_tasks")
    .update({
      ...(title ? { title } : {}),
      notes: String(form.get("notes") ?? "").slice(0, 4000),
      due_date: DATE.test(due) ? due : null,
      recurrence: (RECUR as readonly string[]).includes(recurrence) ? recurrence : "none",
      client_account_id: UUID.test(client) ? client : null,
      link: linkOf(form),
    })
    .eq("id", id);
  refresh();
}

export async function deleteTask(form: FormData) {
  const me = await staffUser();
  const id = String(form.get("id") ?? "");
  if (!me || !UUID.test(id)) return;
  const supabase = await createClient();
  await supabase.from("staff_tasks").delete().eq("id", id);
  refresh();
}

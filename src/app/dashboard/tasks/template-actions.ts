"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { staffUser } from "@/lib/staff";
import { nextRepeatDate, parseWhen } from "@/lib/taskTemplates";
import { launchTemplateTasks, updateLaunch } from "@/lib/templateLaunch";

const UUID = /^[0-9a-f-]{36}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const back = (id?: string) => `/dashboard/tasks?view=templates${id ? `&template=${id}` : ""}`;

function refresh() {
  revalidatePath("/dashboard/tasks");
  revalidatePath("/dashboard");
}


export async function createTemplate(form: FormData) {
  const me = await staffUser();
  if (!me) return;
  const name = String(form.get("name") ?? "").trim().slice(0, 200);
  if (!name) return;
  const supabase = await createClient();
  const { data } = await supabase.from("task_templates").insert({ owner_id: me.id, name }).select("id").single();
  refresh();
  redirect(back(data?.id));
}

export async function renameTemplate(form: FormData) {
  const id = String(form.get("id") ?? "");
  const name = String(form.get("name") ?? "").trim().slice(0, 200);
  if (!(await staffUser()) || !UUID.test(id) || !name) return;
  const supabase = await createClient();
  await supabase.from("task_templates").update({ name }).eq("id", id);
  refresh();
}

export async function deleteTemplate(form: FormData) {
  const id = String(form.get("id") ?? "");
  if (!(await staffUser()) || !UUID.test(id)) return;
  const supabase = await createClient();
  await supabase.from("task_templates").delete().eq("id", id);
  refresh();
  redirect(back());
}

export async function addTemplateItem(form: FormData) {
  const id = String(form.get("template_id") ?? "");
  const title = String(form.get("title") ?? "").trim().slice(0, 300);
  if (!(await staffUser()) || !UUID.test(id) || !title) return;
  const supabase = await createClient();
  const { count } = await supabase.from("task_template_items").select("id", { count: "exact", head: true }).eq("template_id", id);
  await supabase.from("task_template_items").insert({
    template_id: id,
    title,
    notes: String(form.get("notes") ?? "").slice(0, 4000),
    ...parseWhen(form),
    sort_order: count ?? 0,
  });
  refresh();
}

export async function updateTemplateItem(form: FormData) {
  const id = String(form.get("id") ?? "");
  const title = String(form.get("title") ?? "").trim().slice(0, 300);
  if (!(await staffUser()) || !UUID.test(id) || !title) return;
  const supabase = await createClient();
  await supabase
    .from("task_template_items")
    .update({ title, notes: String(form.get("notes") ?? "").slice(0, 4000), ...parseWhen(form, id) })
    .eq("id", id);
  refresh();
}

export async function deleteTemplateItem(form: FormData) {
  const id = String(form.get("id") ?? "");
  if (!(await staffUser()) || !UUID.test(id)) return;
  const supabase = await createClient();
  await supabase.from("task_template_items").delete().eq("id", id);
  refresh();
}

// Launch: the template's tasks for the client picked (if any), from the
// launch date and the event picked. With a repeat, it launches again every
// week on the same weekday or every month on the same day.
export async function launchTemplate(form: FormData) {
  const me = await staffUser();
  const id = String(form.get("template_id") ?? "");
  const start = String(form.get("start_date") ?? "");
  const client = String(form.get("client_account_id") ?? "");
  const eventId = String(form.get("event_id") ?? "");
  const repeat = String(form.get("repeat") ?? "");
  if (!me || !UUID.test(id) || !DATE.test(start)) return;
  const supabase = await createClient();
  const opts = {
    ownerId: me.id,
    templateId: id,
    start,
    eventId: UUID.test(eventId) ? eventId : null,
    clientId: UUID.test(client) ? client : null,
  };
  const added = await launchTemplateTasks(supabase, opts);
  if (!added) return;
  if (["weekly", "monthly", "quarterly", "yearly"].includes(repeat)) {
    const monthDay = Number(start.slice(8, 10));
    await supabase.from("task_template_repeats").insert({
      owner_id: me.id,
      template_id: id,
      recurrence: repeat,
      month_day: repeat === "weekly" ? null : monthDay,
      next_date: nextRepeatDate(start, repeat, monthDay),
      event_id: opts.eventId,
      client_account_id: opts.clientId,
    });
  }
  refresh();
  redirect("/dashboard/tasks?view=due&launched=" + added);
}

export async function stopTemplateRepeat(form: FormData) {
  const id = String(form.get("id") ?? "");
  if (!(await staffUser()) || !UUID.test(id)) return;
  const supabase = await createClient();
  await supabase.from("task_template_repeats").delete().eq("id", id);
  refresh();
}

// A launch's open tasks made again from the template as it is now (same
// launch date, event and client); done ones stay.
export async function refreshLaunch(form: FormData) {
  const id = String(form.get("id") ?? "");
  if (!(await staffUser()) || !UUID.test(id)) return;
  const supabase = await createClient();
  await updateLaunch(supabase, id);
  refresh();
}

// Hides a launch's open tasks (they stay on record, archived).
export async function archiveLaunch(form: FormData) {
  const id = String(form.get("id") ?? "");
  if (!(await staffUser()) || !UUID.test(id)) return;
  const supabase = await createClient();
  await supabase.from("staff_tasks").update({ archived_at: new Date().toISOString() }).eq("launch_id", id).is("done_at", null).is("archived_at", null);
  refresh();
}

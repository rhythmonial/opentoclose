"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { staffUser } from "@/lib/staff";
import { easternYmd } from "@/lib/audits";
import { parseWhen } from "@/lib/taskTemplates";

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
    ...parseWhen(form.get("days"), form.get("when")),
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
    .update({ title, notes: String(form.get("notes") ?? "").slice(0, 4000), ...parseWhen(form.get("days"), form.get("when")) })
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

// Launch: one task per item, due its number of days after the launch date
// (day 0 is the launch date) or from the picked event's voting close or
// event date, for the client picked (if any). Event tasks link to the event.
export async function launchTemplate(form: FormData) {
  const me = await staffUser();
  const id = String(form.get("template_id") ?? "");
  const start = String(form.get("start_date") ?? "");
  const client = String(form.get("client_account_id") ?? "");
  if (!me || !UUID.test(id) || !DATE.test(start)) return;
  const supabase = await createClient();
  const { data: items } = await supabase.from("task_template_items").select("*").eq("template_id", id).order("day_offset").order("sort_order");
  if (!items?.length) return;
  const eventId = String(form.get("event_id") ?? "");
  const needsEvent = items.some((i) => i.anchor !== "launch");
  const { data: event } = UUID.test(eventId)
    ? await supabase.from("events").select("id, poll_closes_at, chosen_date_id").eq("id", eventId).single()
    : { data: null };
  if (needsEvent && !event) return;
  const { data: chosen } = event?.chosen_date_id
    ? await supabase.from("event_dates").select("starts_at").eq("id", event.chosen_date_id).single()
    : { data: null };
  const from: Record<string, string | null> = {
    launch: start,
    poll_close: event?.poll_closes_at ? easternYmd(event.poll_closes_at) : null,
    event_date: chosen?.starts_at ? easternYmd(chosen.starts_at) : null,
  };
  const due = (anchor: string, days: number) => {
    const base = from[anchor];
    if (!base) return null;
    const d = new Date(`${base}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  };
  await supabase.from("staff_tasks").insert(
    items.map((i) => ({
      owner_id: me.id,
      title: i.title,
      notes: i.notes,
      due_date: due(i.anchor, i.day_offset),
      link: event && i.anchor !== "launch" ? `/dashboard/socials?tab=events&event=${event.id}#event-${event.id}` : null,
      recurrence: "none",
      client_account_id: UUID.test(client) ? client : null,
    })),
  );
  refresh();
  redirect("/dashboard/tasks?view=due&launched=" + items.length);
}

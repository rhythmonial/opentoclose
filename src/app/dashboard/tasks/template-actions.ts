"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { staffUser } from "@/lib/staff";

const UUID = /^[0-9a-f-]{36}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const back = (id?: string) => `/dashboard/tasks?view=templates${id ? `&template=${id}` : ""}`;

function refresh() {
  revalidatePath("/dashboard/tasks");
  revalidatePath("/dashboard");
}

const offset = (v: FormDataEntryValue | null) => Math.max(0, Math.min(3650, Math.floor(Number(v) || 0)));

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
    day_offset: offset(form.get("day_offset")),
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
    .update({ title, notes: String(form.get("notes") ?? "").slice(0, 4000), day_offset: offset(form.get("day_offset")) })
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

// Launch: one task per item, due its number of days after the start date
// (day 0 is the start date), for the client picked (if any).
export async function launchTemplate(form: FormData) {
  const me = await staffUser();
  const id = String(form.get("template_id") ?? "");
  const start = String(form.get("start_date") ?? "");
  const client = String(form.get("client_account_id") ?? "");
  if (!me || !UUID.test(id) || !DATE.test(start)) return;
  const supabase = await createClient();
  const { data: items } = await supabase.from("task_template_items").select("*").eq("template_id", id).order("day_offset").order("sort_order");
  if (!items?.length) return;
  const due = (days: number) => {
    const d = new Date(`${start}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  };
  await supabase.from("staff_tasks").insert(
    items.map((i) => ({
      owner_id: me.id,
      title: i.title,
      notes: i.notes,
      due_date: due(i.day_offset),
      recurrence: "none",
      client_account_id: UUID.test(client) ? client : null,
    })),
  );
  refresh();
  redirect("/dashboard/tasks?view=due&launched=" + items.length);
}

import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { easternYmd } from "@/lib/audits";
import { nextRepeatDate } from "@/lib/taskTemplates";
import { todayISO } from "@/lib/staff";

type Db = SupabaseClient<Database>;
const addDays = (ymd: string, days: number) => {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

// Adds a template's tasks for someone: each due its days from the launch
// date or the event's voting close or event date, or (following another
// task) undated until that task is done. Returns how many were added, or
// null when the template needs an event and none was given.
export async function launchTemplateTasks(
  db: Db,
  { ownerId, templateId, start, eventId, clientId }: { ownerId: string; templateId: string; start: string; eventId: string | null; clientId: string | null },
) {
  const { data: items } = await db.from("task_template_items").select("*").eq("template_id", templateId).order("sort_order");
  if (!items?.length) return 0;
  const { data: event } = eventId ? await db.from("events").select("id, poll_closes_at, chosen_date_id").eq("id", eventId).single() : { data: null };
  if (items.some((i) => i.anchor === "poll_close" || i.anchor === "event_date") && !event) return null;
  const { data: chosen } = event?.chosen_date_id
    ? await db.from("event_dates").select("starts_at").eq("id", event.chosen_date_id).single()
    : { data: null };
  const from: Record<string, string | null> = {
    launch: start,
    poll_close: event?.poll_closes_at ? easternYmd(event.poll_closes_at) : null,
    event_date: chosen?.starts_at ? easternYmd(chosen.starts_at) : null,
  };
  const taskIds = new Map(items.map((i) => [i.id, crypto.randomUUID()]));
  const eventLink = event ? `/dashboard/socials?tab=events&event=${event.id}#event-${event.id}` : null;
  const rows = items.map((i) => {
    const follows = i.anchor === "task" && i.after_item_id ? taskIds.get(i.after_item_id) : undefined;
    const base = i.anchor === "task" ? (follows ? null : start) : from[i.anchor];
    return {
      id: taskIds.get(i.id)!,
      owner_id: ownerId,
      title: i.title,
      notes: i.notes,
      due_date: base ? addDays(base, i.day_offset) : null,
      after_task_id: follows ?? null,
      after_days: follows ? i.day_offset : null,
      link: eventLink && (i.anchor === "poll_close" || i.anchor === "event_date") ? eventLink : null,
      recurrence: "none",
      client_account_id: clientId,
    };
  });
  await db.from("staff_tasks").insert(rows);
  return rows.length;
}

// Launches repeating templates that are due (today or missed days), then
// moves each to its next date.
export async function runRepeatingLaunches(db: Db, ownerId?: string) {
  const today = todayISO();
  let q = db.from("task_template_repeats").select("*").lte("next_date", today);
  if (ownerId) q = q.eq("owner_id", ownerId);
  const { data: due } = await q;
  for (const r of due ?? []) {
    let next = r.next_date;
    // Claim it first so two runs at once don't both launch it.
    let after = next;
    while (after <= today) after = nextRepeatDate(after, r.recurrence, r.month_day);
    const { data: claimed } = await db
      .from("task_template_repeats")
      .update({ next_date: after })
      .eq("id", r.id)
      .eq("next_date", r.next_date)
      .select("id");
    if (!claimed?.length) continue;
    for (let n = 0; next <= today && n < 12; n++, next = nextRepeatDate(next, r.recurrence, r.month_day)) {
      await launchTemplateTasks(db, { ownerId: r.owner_id, templateId: r.template_id, start: next, eventId: r.event_id, clientId: r.client_account_id });
    }
  }
}

// A task is done: the tasks waiting on it get their due dates.
export async function startFollowingTasks(db: Db, taskId: string) {
  const { data: waiting } = await db.from("staff_tasks").select("id, after_days").eq("after_task_id", taskId).is("due_date", null).is("done_at", null);
  const today = todayISO();
  for (const w of waiting ?? []) await db.from("staff_tasks").update({ due_date: addDays(today, w.after_days ?? 0) }).eq("id", w.id);
}

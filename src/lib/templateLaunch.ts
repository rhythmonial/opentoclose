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

type LaunchOpts = { ownerId: string; templateId: string; start: string; eventId: string | null; clientId: string | null; repeatId?: string | null };

// Adds a template's tasks, as the template is now: each due its days from the
// launch date or the event's voting close or event date, or (following
// another task) undated until that task is done. With `launchId`, it's an
// update of that launch: template tasks already done there (`done`, item id
// to the day it was done) aren't added again, and tasks following them are
// dated from that day. Returns how many were added, or null when the
// template needs an event and none was given.
export async function launchTemplateTasks(db: Db, opts: LaunchOpts, update?: { launchId: string; done: Map<string, string> }) {
  const { ownerId, templateId, start, eventId, clientId } = opts;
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
  let launchId = update?.launchId;
  if (!launchId) {
    const { data: launch } = await db
      .from("task_template_launches")
      .insert({ owner_id: ownerId, template_id: templateId, start_date: start, event_id: eventId, client_account_id: clientId, repeat_id: opts.repeatId ?? null })
      .select("id")
      .single();
    launchId = launch?.id;
  }
  const done = update?.done ?? new Map<string, string>();
  const todo = items.filter((i) => !done.has(i.id));
  const taskIds = new Map(todo.map((i) => [i.id, crypto.randomUUID()]));
  const eventLink = event ? `/dashboard/socials?tab=events&event=${event.id}#event-${event.id}` : null;
  const rows = todo.map((i) => {
    const after = i.anchor === "task" && i.after_item_id ? i.after_item_id : null;
    const follows = after ? taskIds.get(after) : undefined;
    const doneOn = after ? done.get(after) : undefined;
    const base = i.anchor === "task" ? (follows ? null : (doneOn ?? start)) : from[i.anchor];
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
      launch_id: launchId ?? null,
      template_item_id: i.id,
    };
  });
  if (rows.length) await db.from("staff_tasks").insert(rows);
  return rows.length;
}

// Brings a launch up to date with its template: its open tasks are archived
// and made again from the template as it is now, with the same launch date,
// event and client. Tasks already done stay as they are.
export async function updateLaunch(db: Db, launchId: string) {
  const { data: launch } = await db.from("task_template_launches").select("*").eq("id", launchId).single();
  if (!launch) return null;
  const { data: tasks } = await db.from("staff_tasks").select("id, template_item_id, done_at").eq("launch_id", launchId).is("archived_at", null);
  const done = new Map<string, string>();
  for (const t of tasks ?? []) if (t.done_at && t.template_item_id) done.set(t.template_item_id, easternYmd(t.done_at));
  const open = (tasks ?? []).filter((t) => !t.done_at).map((t) => t.id);
  if (open.length) await db.from("staff_tasks").update({ archived_at: new Date().toISOString() }).in("id", open);
  return launchTemplateTasks(
    db,
    { ownerId: launch.owner_id, templateId: launch.template_id, start: launch.start_date, eventId: launch.event_id, clientId: launch.client_account_id },
    { launchId, done },
  );
}

// Launches repeating templates that are due (today or missed days), then
// moves each to its next date. Each launch uses the template as it is then.
export async function runRepeatingLaunches(db: Db, ownerId?: string) {
  const today = todayISO();
  let q = db.from("task_template_repeats").select("*").lte("next_date", today);
  if (ownerId) q = q.eq("owner_id", ownerId);
  const { data: due } = await q;
  for (const r of due ?? []) {
    let after = r.next_date;
    while (after <= today) after = nextRepeatDate(after, r.recurrence, r.month_day);
    // Claim it first so two runs at once don't both launch it.
    const { data: claimed } = await db
      .from("task_template_repeats")
      .update({ next_date: after })
      .eq("id", r.id)
      .eq("next_date", r.next_date)
      .select("id");
    if (!claimed?.length) continue;
    let next = r.next_date;
    for (let n = 0; next <= today && n < 12; n++, next = nextRepeatDate(next, r.recurrence, r.month_day)) {
      await launchTemplateTasks(db, {
        ownerId: r.owner_id,
        templateId: r.template_id,
        start: next,
        eventId: r.event_id,
        clientId: r.client_account_id,
        repeatId: r.id,
      });
    }
  }
}

// A task is done: the tasks waiting on it get their due dates.
export async function startFollowingTasks(db: Db, taskId: string) {
  const { data: waiting } = await db
    .from("staff_tasks")
    .select("id, after_days")
    .eq("after_task_id", taskId)
    .is("due_date", null)
    .is("done_at", null)
    .is("archived_at", null);
  const today = todayISO();
  for (const w of waiting ?? []) await db.from("staff_tasks").update({ due_date: addDays(today, w.after_days ?? 0) }).eq("id", w.id);
}

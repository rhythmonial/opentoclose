"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { easternToISO } from "@/lib/staff";
import { eventDateCampaign, eventTag } from "@/lib/events";

async function dev() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  return profile?.role === "dev" ? supabase : null;
}

const text = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
const isLocal = (v: string) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v);
// Datetime-local values typed in Eastern time, as instants.
const startTimes = (f: FormData) =>
  [...new Set(f.getAll("starts_at").map(String).filter(isLocal))].map((v) => easternToISO(v));
// Poll closing time, join link and length, from the new/edit forms.
const details = (f: FormData) => {
  const closes = text(f, "poll_closes_at");
  const url = text(f, "join_url", 1000);
  const minutes = Math.trunc(Number(f.get("duration_minutes")));
  return {
    description: text(f, "description", 4000),
    poll_closes_at: isLocal(closes) ? easternToISO(closes) : null,
    join_url: /^https?:\/\/\S+$/i.test(url) ? url : "",
    duration_minutes: minutes >= 5 && minutes <= 600 ? minutes : 60,
  };
};
const refresh = (id?: string) => {
  revalidatePath("/dashboard/socials");
  if (id) revalidatePath(`/events/${id}`);
};

export async function createEvent(formData: FormData) {
  const supabase = await dev();
  const title = text(formData, "title");
  if (!supabase || !title) return;
  const { data: event } = await supabase
    .from("events")
    .insert({ title, ...details(formData) })
    .select("id")
    .single();
  if (!event) return;
  const times = startTimes(formData);
  if (times.length) await supabase.from("event_dates").insert(times.map((starts_at) => ({ event_id: event.id, starts_at })));
  refresh(event.id);
}

export async function saveEvent(formData: FormData) {
  const supabase = await dev();
  const id = text(formData, "id");
  const title = text(formData, "title");
  if (!supabase || !id || !title) return;
  await supabase.from("events").update({ title, ...details(formData) }).eq("id", id);
  refresh(id);
}

export async function setEventOpen(formData: FormData) {
  const supabase = await dev();
  const id = text(formData, "id");
  if (!supabase || !id) return;
  await supabase.from("events").update({ open: text(formData, "open") === "1" }).eq("id", id);
  refresh(id);
}

export async function deleteEvent(formData: FormData) {
  const supabase = await dev();
  const id = text(formData, "id");
  if (!supabase || !id) return;
  await supabase.from("events").delete().eq("id", id);
  refresh(id);
}

export async function addEventDates(formData: FormData) {
  const supabase = await dev();
  const id = text(formData, "id");
  const times = startTimes(formData);
  if (!supabase || !id || !times.length) return;
  await supabase.from("event_dates").insert(times.map((starts_at) => ({ event_id: id, starts_at })));
  refresh(id);
}

export async function deleteEventDate(formData: FormData) {
  const supabase = await dev();
  const id = text(formData, "id");
  const eventId = text(formData, "event_id");
  if (!supabase || !id) return;
  await supabase.from("event_dates").delete().eq("id", id);
  // Drop it from everyone's picks too.
  const { data: regs } = await supabase.from("event_registrations").select("id, date_ids").eq("event_id", eventId).contains("date_ids", [id]);
  for (const r of regs ?? []) {
    await supabase.from("event_registrations").update({ date_ids: r.date_ids.filter((d) => d !== id) }).eq("id", r.id);
  }
  refresh(eventId);
}

// The date the event will happen on (or none, to go back to the poll).
// Choosing a date saves it and fills in the event's date campaign (made the
// first time, to everyone tagged with the event), then opens it to preview
// and send.
export async function chooseEventDate(formData: FormData) {
  const supabase = await dev();
  const eventId = text(formData, "event_id");
  if (!supabase || !eventId) return;
  const id = text(formData, "id") || null;
  const { data: ev } = await supabase.from("events").select("*").eq("id", eventId).maybeSingle();
  if (!ev) return;
  await supabase.from("events").update({ chosen_date_id: id }).eq("id", eventId);
  refresh(eventId);
  if (!id) return;
  const { data: date } = await supabase.from("event_dates").select("starts_at").eq("id", id).maybeSingle();
  if (!date) return;

  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.tcoptimize.com";
  const draft = { ...eventDateCampaign(ev, date.starts_at, `${site}/events/${ev.id}`), tags: [eventTag(ev.title)] };
  // Refill the event's campaign while it's still a draft; once sent, a new one.
  const { data: existing } = ev.campaign_id
    ? await supabase.from("email_campaigns").select("id, status").eq("id", ev.campaign_id).maybeSingle()
    : { data: null };
  let campaignId = existing?.status === "draft" ? existing.id : null;
  if (campaignId) {
    await supabase.from("email_campaigns").update({ ...draft, updated_at: new Date().toISOString() }).eq("id", campaignId);
  } else {
    const { data: made } = await supabase.from("email_campaigns").insert(draft).select("id").single();
    campaignId = made?.id ?? null;
    if (campaignId) await supabase.from("events").update({ campaign_id: campaignId }).eq("id", eventId);
  }
  if (campaignId) redirect(`/dashboard/campaigns/${campaignId}`);
}

export async function deleteRegistration(formData: FormData) {
  const supabase = await dev();
  const id = text(formData, "id");
  if (!supabase || !id) return;
  await supabase.from("event_registrations").delete().eq("id", id);
  refresh(text(formData, "event_id"));
}

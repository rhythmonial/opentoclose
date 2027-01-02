"use server";

import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendCanned } from "@/lib/cannedSend";
import { eventWhen } from "@/lib/events";
import { sendEventDateEmail } from "@/lib/eventEmails";

const text = (form: FormData, key: string, max = 200) =>
  String(form.get(key) ?? "").replace(/\s+/g, " ").trim().slice(0, max);

// A registration from an event's public form: name, email and every offered
// date that works. Registering again with the same email updates the picks.
// New registrations are added to Contacts (by a database trigger).
export async function registerForEvent(form: FormData) {
  const eventId = text(form, "event_id", 40);
  if (!/^[0-9a-f-]{36}$/i.test(eventId)) redirect("/");
  const db = createAdminClient();
  const { data: event } = await db
    .from("events")
    .select("id, slug, title, open, chosen_date_id, poll_closes_at")
    .eq("id", eventId)
    .maybeSingle();
  if (!event) redirect("/");
  const back = `/events/${event.slug}`;
  // Bots fill the hidden field; they get the thank-you without being saved.
  if (text(form, "website")) redirect(`${back}?done=1`);

  const first = text(form, "first_name", 100);
  const last = text(form, "last_name", 100);
  const email = text(form, "email").toLowerCase();
  if (!first || !last || !/^\S+@\S+\.\S+$/.test(email)) {
    redirect(`${back}?error=${encodeURIComponent("Please fill in your first name, last name and email.")}`);
  }

  const { data: dates } = await db.from("event_dates").select("id, starts_at").eq("event_id", eventId).order("starts_at");
  if (!event.open) redirect(back);
  // Voting on dates ends at the poll's closing time; once a date is chosen,
  // people can register for that date.
  if (!event.chosen_date_id && event.poll_closes_at && new Date(event.poll_closes_at).getTime() < Date.now()) redirect(back);
  const offered = new Map(
    (dates ?? []).filter((d) => !event.chosen_date_id || d.id === event.chosen_date_id).map((d) => [d.id, d.starts_at]),
  );
  const picked = form.getAll("date_id").map(String).filter((id) => offered.has(id));
  if (offered.size > 0 && picked.length === 0) {
    redirect(`${back}?error=${encodeURIComponent("Please pick at least one date that works for you.")}`);
  }

  const { data: existing } = await db
    .from("event_registrations")
    .select("id")
    .eq("event_id", eventId)
    .ilike("email", email)
    .maybeSingle();
  const { error } = existing
    ? await db
        .from("event_registrations")
        .update({ first_name: first, last_name: last, date_ids: picked, updated_at: new Date().toISOString() })
        .eq("id", existing.id)
    : await db.from("event_registrations").insert({ event_id: eventId, first_name: first, last_name: last, email, date_ids: picked });
  if (error) redirect(`${back}?error=${encodeURIComponent("Something went wrong. Please try again.")}`);

  // With a date chosen, they get the date, the join link and calendar links.
  if (event.chosen_date_id) {
    await sendEventDateEmail(eventId, [{ first_name: first, email }]);
    redirect(`${back}?done=1`);
  }
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.tcoptimize.com";
  await sendCanned(
    "auto_event_registered",
    {
      first_name: first,
      event: event.title,
      times: picked.length > 0 ? `Times that work for you:\n${picked.map((id) => `• ${eventWhen(offered.get(id)!)}`).join("\n")}` : "",
      link: `${site}${back}`,
    },
    {
    to: email,
    subject: `You're registered: ${event.title}`,
    heading: `Thanks for registering, ${first}!`,
    body: [
      `You're on the list for ${event.title}.`,
      picked.length > 0 && `\nTimes that work for you:\n${picked.map((id) => `• ${eventWhen(offered.get(id)!)}`).join("\n")}`,
      "\nWe'll email you the final date and time and the link to join.",
    ]
      .filter(Boolean)
      .join("\n"),
    ctaLabel: "Change my times",
    ctaUrl: `${site}${back}`,
  });

  redirect(`${back}?done=1`);
}

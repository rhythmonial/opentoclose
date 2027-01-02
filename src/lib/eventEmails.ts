import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendCanned } from "@/lib/cannedSend";
import { eventWhen, googleCalendarUrl } from "@/lib/events";

const site = () => process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.tcoptimize.com";

type Registrant = { first_name: string; email: string };

// The chosen date, the join link and add-to-calendar links, to the people
// given (or everyone registered). Returns how many were sent.
export async function sendEventDateEmail(eventId: string, only?: Registrant[]) {
  const db = createAdminClient();
  const { data: ev } = await db
    .from("events")
    .select("id, slug, title, description, join_url, duration_minutes, chosen_date_id")
    .eq("id", eventId)
    .maybeSingle();
  if (!ev?.chosen_date_id) return 0;
  const { data: date } = await db.from("event_dates").select("starts_at").eq("id", ev.chosen_date_id).maybeSingle();
  if (!date) return 0;
  const people =
    only ??
    (await db.from("event_registrations").select("first_name, email").eq("event_id", eventId)).data ??
    [];

  const when = eventWhen(date.starts_at);
  const page = `${site()}/events/${ev.slug}`;
  const links = [
    { label: "Add to Google Calendar", url: googleCalendarUrl(ev, date.starts_at) },
    { label: "Add to Apple or Outlook calendar", url: `${page}/calendar` },
  ];
  for (const p of people) {
    await sendCanned(
    "auto_event_date",
    {
        first_name: p.first_name,
        event: ev.title,
        when,
        minutes: String(ev.duration_minutes),
        join_line: ev.join_url ? `Join here: ${ev.join_url}` : "",
        button: ev.join_url ? "Join link" : "See the event",
        link: ev.join_url || page,
      },
    {
      to: p.email,
      subject: `${ev.title}: ${when}`,
      heading: `It's set, ${p.first_name}!`,
      body: [
        `${ev.title} will be on ${when} (${ev.duration_minutes} minutes).`,
        ev.join_url && `\nJoin here: ${ev.join_url}`,
        "\nAdd it to your calendar with the links below so you don't miss it.",
      ]
        .filter(Boolean)
        .join("\n"),
      ctaLabel: ev.join_url ? "Join link" : "See the event",
      ctaUrl: ev.join_url || page,
      links,
    });
  }
  return people.length;
}

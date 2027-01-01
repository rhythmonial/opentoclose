import { createAdminClient } from "@/lib/supabase/admin";
import { eventIcs, isEventSlug, isUuid } from "@/lib/events";

// The chosen date as a calendar file, linked from the event emails.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id) && !isEventSlug(id)) return new Response("Not found", { status: 404 });
  const db = createAdminClient();
  const { data: ev } = await db
    .from("events")
    .select("id, slug, title, description, join_url, duration_minutes, chosen_date_id")
    .eq(isUuid(id) ? "id" : "slug", id)
    .maybeSingle();
  if (!ev?.chosen_date_id) return new Response("This event doesn't have a date yet.", { status: 404 });
  const { data: date } = await db.from("event_dates").select("starts_at").eq("id", ev.chosen_date_id).maybeSingle();
  if (!date) return new Response("This event doesn't have a date yet.", { status: 404 });
  const page = new URL(`/events/${ev.slug}`, request.url).toString();
  return new Response(eventIcs(ev, date.starts_at, page), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${ev.title.replace(/[^\w -]+/g, "").trim() || "event"}.ics"`,
    },
  });
}

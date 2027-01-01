import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { MarketingFooter } from "@/components/MarketingFooter";
import { eventWhen, isEventSlug, isUuid } from "@/lib/events";
import { registerForEvent } from "./actions";

const INPUT =
  "rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink outline-none focus:border-accent";

// By its link name (or, for links shared before those, its id).
async function load(key: string) {
  const byId = isUuid(key);
  if (!byId && !isEventSlug(key)) return null;
  const db = createAdminClient();
  const { data: event } = await db
    .from("events")
    .select("id, slug, title, description, open, chosen_date_id, poll_closes_at")
    .eq(byId ? "id" : "slug", key)
    .maybeSingle();
  if (!event) return null;
  const { data: dates } = await db.from("event_dates").select("id, starts_at").eq("event_id", event.id).order("starts_at");
  const pollClosed =
    !event.chosen_date_id && !!event.poll_closes_at && new Date(event.poll_closes_at).getTime() < Date.now();
  return { event, dates: dates ?? [], pollClosed };
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const found = await load((await params).id);
  return {
    title: found ? `${found.event.title} | TC Optimize` : "Event | TC Optimize",
    description: found?.event.description.slice(0, 160) || "Register for this free event.",
  };
}

// An event's public registration form (shared on social media): first and
// last name, email, and a poll of the dates and times offered. Once a date is
// chosen, only that date shows.
export default async function EventRegistrationPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; done?: string }>;
}) {
  const { id } = await params;
  const { error, done } = await searchParams;
  const found = await load(id);
  if (!found) notFound();
  const { event } = found;
  if (id !== event.slug) permanentRedirect(`/events/${event.slug}${done ? "?done=1" : error ? `?error=${encodeURIComponent(error)}` : ""}`);
  const chosen = found.dates.find((d) => d.id === event.chosen_date_id);
  const dates = chosen ? [chosen] : found.dates;

  return (
    <main className="flex flex-1 flex-col bg-bg">
      <section className="bg-navy text-white">
        <div className="mx-auto max-w-3xl px-5 py-12 text-center sm:px-6">
          <div className="font-caption text-xs font-semibold uppercase tracking-wide text-gold">Free Webinar</div>
          <h1 className="mt-3 font-display text-3xl font-bold sm:text-4xl">{event.title}</h1>
          {chosen && <p className="mt-3 text-sm font-semibold text-white sm:text-base">{eventWhen(chosen.starts_at)}</p>}
          {event.description && (
            <p className="mx-auto mt-3 max-w-2xl whitespace-pre-line text-sm text-white/80 sm:text-base">{event.description}</p>
          )}
        </div>
      </section>

      <div className="mx-auto w-full max-w-xl px-4 py-10">
        {done ? (
          <div className="rounded-xl border border-success/30 bg-success-soft p-6 text-center">
            <h2 className="font-display text-xl font-bold text-success">You&rsquo;re registered!</h2>
            <p className="mt-2 text-sm text-ink-soft">
              We&rsquo;ll email you the final date and time and the link to join. To change your times, fill in the
              form again with the same email.
            </p>
          </div>
        ) : found.pollClosed ? (
          <div className="rounded-xl border border-border bg-surface p-6 text-center">
            <h2 className="font-display text-xl font-bold text-ink">Voting has closed</h2>
            <p className="mt-2 text-sm text-ink-soft">
              Voting on dates closed {eventWhen(event.poll_closes_at!)}. Everyone who registered will get the final
              date by email.
            </p>
          </div>
        ) : !event.open ? (
          <div className="rounded-xl border border-border bg-surface p-6 text-center">
            <h2 className="font-display text-xl font-bold text-ink">Registration is closed</h2>
            <p className="mt-2 text-sm text-ink-soft">Thanks for your interest. Keep an eye out for the next one.</p>
          </div>
        ) : (
          <>
            {error && (
              <div className="mb-5 rounded-lg border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger">
                {error}
              </div>
            )}
            <form action={registerForEvent} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <input type="hidden" name="event_id" value={event.id} />
              <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-medium text-ink">First name</span>
                <input name="first_name" required maxLength={100} autoComplete="given-name" className={INPUT} />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-medium text-ink">Last name</span>
                <input name="last_name" required maxLength={100} autoComplete="family-name" className={INPUT} />
              </label>
              <label className="flex flex-col gap-1.5 sm:col-span-2">
                <span className="text-sm font-medium text-ink">Email</span>
                <input name="email" type="email" required maxLength={200} autoComplete="email" className={INPUT} />
              </label>
              {dates.length > 0 && (
                <fieldset className="flex flex-col gap-2 sm:col-span-2">
                  <legend className="text-sm font-medium text-ink">
                    {chosen ? "Date and time" : "Which dates and times work for you? Pick all that work."}
                  </legend>
                  {!chosen && event.poll_closes_at && (
                    <p className="text-xs text-ink-soft">
                      Voting closes {eventWhen(event.poll_closes_at)}. We&rsquo;ll email you the final date.
                    </p>
                  )}
                  {dates.map((d) => (
                    <label
                      key={d.id}
                      className="mt-2 flex cursor-pointer items-center gap-3 rounded-lg border border-border bg-surface px-3.5 py-2.5 text-sm text-ink has-[:checked]:border-accent"
                    >
                      <input type="checkbox" name="date_id" value={d.id} defaultChecked={!!chosen} className="h-4 w-4 accent-accent" />
                      {eventWhen(d.starts_at)}
                    </label>
                  ))}
                </fieldset>
              )}
              <button
                type="submit"
                className="rounded-lg bg-accent px-5 py-3 text-sm font-semibold text-white hover:opacity-90 sm:col-span-2"
              >
                Register
              </button>
            </form>
          </>
        )}
      </div>
      <MarketingFooter />
    </main>
  );
}

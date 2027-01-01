import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { siteOrigin } from "@/lib/site-origin";
import { CopyLinkButton } from "@/components/CopyLinkButton";
import { eventWhen } from "@/lib/events";
import { shortDay } from "@/lib/staff";
import { DateTimeInputs } from "./DateTimeInputs";
import {
  addEventDates,
  chooseEventDate,
  createEvent,
  deleteEvent,
  deleteEventDate,
  deleteRegistration,
  saveEvent,
  setEventOpen,
} from "./event-actions";

const inputClass =
  "w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm text-ink outline-none focus:border-accent";
const labelClass = "flex flex-col gap-1 text-xs font-semibold text-ink-soft";
const buttonClass = "rounded-lg bg-accent px-3.5 py-2 text-sm font-semibold text-white hover:opacity-90";
const smallButton = "rounded-md border border-border bg-surface px-2.5 py-1 text-xs font-semibold hover:border-accent";

// Social Media > Events: webinars with a public registration form (name,
// email and a poll of the dates offered) to share on social media.
export async function EventsSection() {
  const supabase = await createClient();
  const origin = await siteOrigin();
  const [{ data: events }, { data: dates }, { data: regs }] = await Promise.all([
    supabase.from("events").select("*").order("created_at", { ascending: false }),
    supabase.from("event_dates").select("*").order("starts_at"),
    supabase.from("event_registrations").select("*").order("created_at", { ascending: false }),
  ]);

  return (
    <div className="mt-6 flex flex-col gap-6">
      <section className="rounded-xl border border-border bg-surface p-5">
        <h2 className="font-display text-lg font-bold text-ink">New event</h2>
        <p className="mt-1 text-sm text-ink-soft">
          People register with their first and last name and email, and pick every date and time that works for
          them. Times are Eastern. Everyone who registers is added to Contacts.
        </p>
        <form action={createEvent} className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-3">
            <label className={labelClass}>
              Title
              <input name="title" required maxLength={200} placeholder="e.g. Open to Close Q&A webinar" className={inputClass} />
            </label>
            <label className={labelClass}>
              Description (optional)
              <textarea name="description" rows={4} maxLength={4000} className={inputClass} />
            </label>
          </div>
          <div className={labelClass}>
            Dates and times to offer (ET)
            <DateTimeInputs inputClass={inputClass} />
          </div>
          <div className="sm:col-span-2">
            <button type="submit" className={buttonClass}>
              Create event
            </button>
          </div>
        </form>
      </section>

      {(events ?? []).length === 0 && <p className="text-sm text-ink-soft">No events yet.</p>}

      {(events ?? []).map((ev) => {
        const link = `${origin}/events/${ev.id}`;
        const evDates = (dates ?? []).filter((d) => d.event_id === ev.id);
        const evRegs = (regs ?? []).filter((r) => r.event_id === ev.id);
        const votes = (id: string) => evRegs.filter((r) => r.date_ids.includes(id));
        const most = Math.max(1, ...evDates.map((d) => votes(d.id).length));
        const whenById = new Map(evDates.map((d) => [d.id, d.starts_at]));
        return (
          <section key={ev.id} className="rounded-xl border border-border bg-surface p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-ink">{ev.title}</h2>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-soft">
                  <span
                    className={`rounded-full px-2 py-0.5 font-semibold ${
                      ev.open ? "bg-success-soft text-success" : "bg-bg text-ink-faint"
                    }`}
                  >
                    {ev.open ? "Open" : "Closed"}
                  </span>
                  <span>
                    {evRegs.length} registered · created {shortDay(ev.created_at)}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <CopyLinkButton link={link} />
                <Link href={`/events/${ev.id}`} target="_blank" className={`${smallButton} text-accent`}>
                  Preview
                </Link>
                <form action={setEventOpen}>
                  <input type="hidden" name="id" value={ev.id} />
                  <input type="hidden" name="open" value={ev.open ? "0" : "1"} />
                  <button type="submit" className={`${smallButton} text-ink`}>
                    {ev.open ? "Close registration" : "Reopen registration"}
                  </button>
                </form>
                <details className="relative">
                  <summary className={`${smallButton} cursor-pointer list-none text-danger`}>Delete</summary>
                  <form
                    action={deleteEvent}
                    className="absolute right-0 z-10 mt-1 w-56 rounded-lg border border-border bg-surface p-3 text-xs text-ink-soft shadow-lg"
                  >
                    <input type="hidden" name="id" value={ev.id} />
                    Delete this event and its {evRegs.length} registrations? (They stay in Contacts.)
                    <button type="submit" className="mt-2 block rounded-md bg-danger px-2.5 py-1 font-semibold text-white">
                      Delete event
                    </button>
                  </form>
                </details>
              </div>
            </div>

            <details className="mt-3">
              <summary className="cursor-pointer text-xs font-semibold text-accent">Edit title and description</summary>
              <form action={saveEvent} className="mt-2 flex flex-col gap-2">
                <input type="hidden" name="id" value={ev.id} />
                <input name="title" required maxLength={200} defaultValue={ev.title} className={inputClass} />
                <textarea name="description" rows={3} maxLength={4000} defaultValue={ev.description} className={inputClass} />
                <button type="submit" className={`${buttonClass} self-start`}>
                  Save
                </button>
              </form>
            </details>

            <h3 className="mt-5 text-sm font-bold text-ink">Dates and times</h3>
            {ev.chosen_date_id && whenById.has(ev.chosen_date_id) && (
              <p className="mt-1 text-xs text-ink-soft">
                The form now shows only the chosen date. Un-choose it to go back to the poll.
              </p>
            )}
            <ul className="mt-2 flex flex-col gap-2">
              {evDates.length === 0 && <li className="text-sm text-ink-soft">No dates yet.</li>}
              {evDates.map((d) => {
                const who = votes(d.id);
                const chosen = ev.chosen_date_id === d.id;
                return (
                  <li key={d.id} className="rounded-lg border border-border bg-bg p-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="min-w-52 text-sm font-semibold text-ink">{eventWhen(d.starts_at)}</span>
                      <div className="flex min-w-32 flex-1 items-center gap-2">
                        <div className="h-2 flex-1 rounded-full bg-surface">
                          <div className="h-2 rounded-full bg-accent" style={{ width: `${(who.length / most) * 100}%` }} />
                        </div>
                        <span className="w-16 text-right text-xs font-semibold text-ink-soft">
                          {who.length} {who.length === 1 ? "vote" : "votes"}
                        </span>
                      </div>
                      <form action={chooseEventDate}>
                        <input type="hidden" name="event_id" value={ev.id} />
                        <input type="hidden" name="id" value={chosen ? "" : d.id} />
                        <button
                          type="submit"
                          className={`${smallButton} ${chosen ? "border-success bg-success-soft text-success" : "text-ink"}`}
                        >
                          {chosen ? "Chosen ✓ (un-choose)" : "Choose this date"}
                        </button>
                      </form>
                      <form action={deleteEventDate}>
                        <input type="hidden" name="id" value={d.id} />
                        <input type="hidden" name="event_id" value={ev.id} />
                        <button type="submit" className="text-sm text-ink-faint hover:text-danger" aria-label="Remove this date">
                          ×
                        </button>
                      </form>
                    </div>
                    {who.length > 0 && (
                      <p className="mt-1.5 text-xs text-ink-soft">{who.map((r) => `${r.first_name} ${r.last_name}`).join(", ")}</p>
                    )}
                  </li>
                );
              })}
            </ul>
            <details className="mt-2">
              <summary className="cursor-pointer text-xs font-semibold text-accent">+ Add dates</summary>
              <form action={addEventDates} className="mt-2 flex flex-col gap-2 sm:max-w-sm">
                <input type="hidden" name="id" value={ev.id} />
                <DateTimeInputs inputClass={inputClass} />
                <button type="submit" className={`${buttonClass} self-start`}>
                  Add
                </button>
              </form>
            </details>

            <h3 className="mt-5 text-sm font-bold text-ink">Registrations</h3>
            {evRegs.length === 0 ? (
              <p className="mt-1 text-sm text-ink-soft">No one has registered yet.</p>
            ) : (
              <div className="mt-2 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-xs text-ink-soft">
                    <tr>
                      <th className="px-2 py-1.5 font-semibold">Name</th>
                      <th className="px-2 py-1.5 font-semibold">Email</th>
                      <th className="px-2 py-1.5 font-semibold">Times that work</th>
                      <th className="px-2 py-1.5 font-semibold">Registered</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {evRegs.map((r) => (
                      <tr key={r.id}>
                        <td className="px-2 py-1.5 font-semibold text-ink">
                          {r.first_name} {r.last_name}
                        </td>
                        <td className="px-2 py-1.5 text-ink-soft">{r.email}</td>
                        <td className="px-2 py-1.5 text-xs text-ink-soft">
                          {r.date_ids
                            .map((id) => whenById.get(id))
                            .filter((w): w is string => !!w)
                            .sort()
                            .map((w) => eventWhen(w).replace(/, \d{4},/, ","))
                            .join(" · ") || "–"}
                        </td>
                        <td className="px-2 py-1.5 text-xs text-ink-soft">{shortDay(r.created_at)}</td>
                        <td className="px-2 py-1.5 text-right">
                          <form action={deleteRegistration}>
                            <input type="hidden" name="id" value={r.id} />
                            <input type="hidden" name="event_id" value={ev.id} />
                            <button type="submit" className="text-sm text-ink-faint hover:text-danger" aria-label="Remove">
                              ×
                            </button>
                          </form>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

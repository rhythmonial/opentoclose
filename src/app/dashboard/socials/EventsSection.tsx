import Link from "next/link";
import type { Tables } from "@/lib/supabase/types";
import { createClient } from "@/lib/supabase/server";
import { siteOrigin } from "@/lib/site-origin";
import { CopyLinkButton } from "@/components/CopyLinkButton";
import { easternLocalInput, eventTag, eventWhen } from "@/lib/events";
import { shortDay } from "@/lib/staff";
import { DateTimeInputs } from "./DateTimeInputs";
import { EventCard, TrashButton } from "./EventCard";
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
// Poll closing time, join link and length, on the new and edit forms.
function DetailFields({ closes, joinUrl, minutes }: { closes?: string | null; joinUrl?: string; minutes?: number }) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <div className={labelClass}>
        Voting closes (ET, optional)
        <DateTimeInputs
          inputClass={inputClass}
          name="poll_closes_at"
          multiple={false}
          defaultValue={closes ? easternLocalInput(closes) : undefined}
          defaultTime="23:59"
        />
      </div>
      <label className={`${labelClass} sm:col-span-2`}>
        Link to join (Zoom etc., sent with the chosen date)
        <input name="join_url" type="url" maxLength={1000} defaultValue={joinUrl ?? ""} placeholder="https://" className={inputClass} />
      </label>
      <label className={labelClass}>
        Length (minutes)
        <input name="duration_minutes" type="number" min={5} max={600} defaultValue={minutes ?? 60} className={inputClass} />
      </label>
    </div>
  );
}

type Ev = Tables<"events">;
type EvDate = Tables<"event_dates">;
type Reg = Tables<"event_registrations">;
const nowMs = () => Date.now();
const CAMPAIGN_STATUS: Record<string, string> = { draft: "Draft", scheduled: "Scheduled", sending: "Sending", sent: "Sent", cancelled: "Cancelled" };

export async function EventsSection({ openId }: { openId?: string }) {
  const supabase = await createClient();
  const origin = await siteOrigin();
  const [{ data: events }, { data: dates }, { data: regs }] = await Promise.all([
    supabase.from("events").select("*").order("created_at", { ascending: false }),
    supabase.from("event_dates").select("*").order("starts_at"),
    supabase.from("event_registrations").select("*").order("created_at", { ascending: false }),
  ]);
  const campaignIds = (events ?? []).flatMap((e) => (e.campaign_id ? [e.campaign_id] : []));
  const { data: campaigns } = campaignIds.length
    ? await supabase.from("email_campaigns").select("id, status").in("id", campaignIds)
    : { data: [] };
  const campaignStatus = new Map((campaigns ?? []).map((c) => [c.id, c.status]));

  // Planned: still voting (no date chosen). Upcoming: a date is chosen and it
  // hasn't ended. Past: the chosen date has ended.
  const now = nowMs();
  const chosenOf = (ev: Ev) => (dates ?? []).find((d) => d.id === ev.chosen_date_id) ?? null;
  const endsAt = (ev: Ev, d: EvDate) => new Date(d.starts_at).getTime() + ev.duration_minutes * 60_000;
  const planned: Ev[] = [];
  const upcoming: [Ev, EvDate][] = [];
  const past: [Ev, EvDate][] = [];
  for (const ev of events ?? []) {
    const d = chosenOf(ev);
    if (!d) planned.push(ev);
    else if (endsAt(ev, d) > now) upcoming.push([ev, d]);
    else past.push([ev, d]);
  }
  upcoming.sort((a, b) => a[1].starts_at.localeCompare(b[1].starts_at));
  past.sort((a, b) => b[1].starts_at.localeCompare(a[1].starts_at));

  const card = (ev: Ev) => {
    const link = `${origin}/events/${ev.slug}`;
    const evDates = (dates ?? []).filter((d) => d.event_id === ev.id);
    const evRegs = (regs ?? []).filter((r) => r.event_id === ev.id);
    const chosen = chosenOf(ev);
    const status = ev.campaign_id ? campaignStatus.get(ev.campaign_id) : undefined;
    return (
      <EventCard
        key={ev.id}
        id={ev.id}
        defaultOpen={openId === ev.id}
        title={
          <>
            <span className="font-display text-base font-bold text-ink">{ev.title}</span>
            <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-soft">
              <span
                className={`rounded-full px-2 py-0.5 font-semibold ${ev.open ? "bg-success-soft text-success" : "bg-bg text-ink-faint"}`}
              >
                {ev.open ? "Open" : "Closed"}
              </span>
              {chosen ? (
                <span>{eventWhen(chosen.starts_at)} ·</span>
              ) : (
                ev.poll_closes_at && <span>Voting closes {eventWhen(ev.poll_closes_at)} ·</span>
              )}
              <span>{evRegs.length} registered</span>
              {status && <span>· campaign {CAMPAIGN_STATUS[status]?.toLowerCase() ?? status}</span>}
            </span>
          </>
        }
        actions={
          <form action={deleteEvent}>
            <input type="hidden" name="id" value={ev.id} />
            <TrashButton
              label="Delete event"
              message={`Delete "${ev.title}" and its ${evRegs.length} registrations? They stay in Contacts.`}
            />
          </form>
        }
      >
        <EventBody ev={ev} link={link} evDates={evDates} evRegs={evRegs} campaignStatus={status} />
      </EventCard>
    );
  };

  const section = (label: string, hint: string, list: Ev[]) => (
    <div className="flex flex-col gap-3">
      <h2 className="font-display text-lg font-bold text-ink">
        {label} <span className="text-sm font-semibold text-ink-faint">{list.length}</span>
      </h2>
      {list.length === 0 ? <p className="text-sm text-ink-soft">{hint}</p> : list.map(card)}
    </div>
  );

  return (
    <div className="mt-6 flex flex-col gap-8">
      <details className="rounded-xl border border-border bg-surface p-5">
        <summary className="cursor-pointer font-display text-lg font-bold text-ink">+ New event</summary>
        <p className="mt-2 text-sm text-ink-soft">
          People register with their first and last name and email, and pick every date and time that works for
          them. Times are Eastern. Everyone who registers is added to Contacts, tagged with the event.
        </p>
        <form action={createEvent} className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-3">
            <label className={labelClass}>
              Title
              <input name="title" required maxLength={200} placeholder="e.g. Open to Close Q&A webinar" className={inputClass} />
            </label>
            <label className={labelClass}>
              Link (optional, made from the title if blank)
              <span className="flex items-center gap-1 font-normal text-ink-soft">
                /events/
                <input name="slug" maxLength={80} pattern="[a-zA-Z0-9 -]+" placeholder="otc-goal-setting" className={inputClass} />
              </span>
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
            <DetailFields />
          </div>
          <div className="sm:col-span-2">
            <button type="submit" className={buttonClass}>
              Create event
            </button>
          </div>
        </form>
      </details>

      {section("Planned", "No events being planned. Voting events show here until you choose a date.", planned)}
      {section("Upcoming", "Nothing scheduled yet.", upcoming.map(([ev]) => ev))}
      {section("Past", "No past events yet.", past.map(([ev]) => ev))}
    </div>
  );
}

// An open event: its links, details, the date poll and registrations.
function EventBody({
  ev,
  link,
  evDates,
  evRegs,
  campaignStatus,
}: {
  ev: Ev;
  link: string;
  evDates: EvDate[];
  evRegs: Reg[];
  campaignStatus?: string;
}) {
  const votes = (id: string) => evRegs.filter((r) => r.date_ids.includes(id));
  const most = Math.max(1, ...evDates.map((d) => votes(d.id).length));
  const whenById = new Map(evDates.map((d) => [d.id, d.starts_at]));
  const hasChosen = !!ev.chosen_date_id && whenById.has(ev.chosen_date_id);
  return (
    <>
      <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-ink-soft">
        <CopyLinkButton link={link} />
        <Link href={`/events/${ev.slug}`} target="_blank" className={`${smallButton} text-accent`}>
          Preview form
        </Link>
        <form action={setEventOpen}>
          <input type="hidden" name="id" value={ev.id} />
          <input type="hidden" name="open" value={ev.open ? "0" : "1"} />
          <button type="submit" className={`${smallButton} text-ink`}>
            {ev.open ? "Close registration" : "Reopen registration"}
          </button>
        </form>
        {ev.campaign_id && campaignStatus && (
          <Link href={`/dashboard/campaigns/${ev.campaign_id}`} className={`${smallButton} text-accent`}>
            Date campaign ({CAMPAIGN_STATUS[campaignStatus] ?? campaignStatus})
          </Link>
        )}
        <span>
          · {ev.duration_minutes} min ·{" "}
          {ev.join_url ? (
            <a href={ev.join_url} target="_blank" rel="noreferrer" className="font-semibold text-accent hover:underline">
              join link
            </a>
          ) : (
            <span className="text-warning">no join link yet</span>
          )}{" "}
          · tag &ldquo;{eventTag(ev.title)}&rdquo;
        </span>
      </div>

      <details className="mt-3">
        <summary className="cursor-pointer text-xs font-semibold text-accent">Edit details</summary>
        <form action={saveEvent} className="mt-2 flex flex-col gap-2">
          <input type="hidden" name="id" value={ev.id} />
          <input name="title" required maxLength={200} defaultValue={ev.title} className={inputClass} />
          <label className={labelClass}>
            Link
            <span className="flex items-center gap-1 font-normal text-ink-soft">
              /events/
              <input name="slug" required maxLength={80} pattern="[a-zA-Z0-9 -]+" defaultValue={ev.slug} className={inputClass} />
            </span>
          </label>
          <textarea name="description" rows={3} maxLength={4000} defaultValue={ev.description} className={inputClass} />
          <DetailFields closes={ev.poll_closes_at} joinUrl={ev.join_url} minutes={ev.duration_minutes} />
          <button type="submit" className={`${buttonClass} self-start`}>
            Save
          </button>
        </form>
      </details>

      <h3 className="mt-5 text-sm font-bold text-ink">Dates and times</h3>
      <p className="mt-1 text-xs text-ink-soft">
        {hasChosen
          ? "The form now shows only the chosen date, and new registrants get the date email automatically."
          : `Choosing a date saves it and opens a campaign to everyone tagged "${eventTag(ev.title)}", to preview and send${
              ev.join_url ? "." : ". Add the join link first so it's in the email."
            }`}
      </p>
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
          <DateTimeInputs inputClass={inputClass} marked={evDates.map((d) => easternLocalInput(d.starts_at))} />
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
    </>
  );
}

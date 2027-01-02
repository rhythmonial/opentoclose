import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/supabase/types";
import { easternYmd } from "@/lib/audits";
import { groupGrowth } from "@/lib/groupGrowth";
import { eventWhen } from "@/lib/events";
import { PLATFORMS, PLATFORM_LABELS, type Platform } from "@/lib/socials";
import {
  addMember,
  deleteGroupDay,
  deleteMember,
  makeLeadFromMember,
  planPost,
  saveGroupDay,
  setMemberStatus,
} from "./actions";
import { EventsSection } from "./EventsSection";

export const metadata: Metadata = { title: "Social Media | OTC Setup with Josie" };

type Video = Tables<"social_videos">;
type Post = Tables<"social_posts">;
type GroupDay = Tables<"social_group_log">;
type Member = Tables<"social_group_members">;

const inputClass =
  "w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm text-ink outline-none focus:border-accent";
const labelClass = "flex flex-col gap-1 text-xs font-semibold text-ink-soft";
const buttonClass = "rounded-lg bg-accent px-3.5 py-2 text-sm font-semibold text-white hover:opacity-90";
const addDays = (ymd: string, days: number) => {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const shortDate = (ymd: string | null) =>
  ymd ? new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) : "";
const num = (n: number) => n.toLocaleString("en-US");
const fmtGain = (n: number | null) => (n === null ? "–" : `${n > 0 ? "+" : ""}${n.toLocaleString("en-US")}`);

// Content > Socials: the posting calendar (items from Resources > Production)
// and the Facebook group's daily activity.
export default async function SocialsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; month?: string; event?: string; view?: string; day?: string }>;
}) {
  const { tab: tabParam, month: monthParam, event: openEvent, view: viewParam, day: dayParam } = await searchParams;
  const tab = tabParam === "group" || tabParam === "events" ? tabParam : "calendar";
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (profile?.role !== "dev") redirect("/dashboard");

  const today = easternYmd(new Date().toISOString());
  const weekStart = addDays(today, -6);

  const [{ data: videoRows }, { data: postRows }, { data: logRows }, { data: memberRows }, { data: eventRows }, { data: eventDateRows }] = await Promise.all([
    supabase.from("social_videos").select("*").order("created_at", { ascending: false }),
    supabase.from("social_posts").select("*"),
    supabase.from("social_group_log").select("*").order("log_date", { ascending: false }).limit(400),
    supabase.from("social_group_members").select("*").order("created_at", { ascending: false }),
    supabase.from("events").select("id, title, poll_closes_at, chosen_date_id, duration_minutes"),
    supabase.from("event_dates").select("id, starts_at"),
  ]);
  const events = eventRows ?? [];
  const eventDates = eventDateRows ?? [];
  const members: Member[] = memberRows ?? [];
  const videos: Video[] = videoRows ?? [];
  const posts: Post[] = postRows ?? [];
  const log: GroupDay[] = logRows ?? [];

  // --- This week ---
  const postedThisWeek = posts.filter((p) => p.posted_date && p.posted_date >= weekStart);
  const weekViews = postedThisWeek.reduce((sum, p) => sum + p.views, 0);
  const groupWeek = log.filter((l) => l.log_date >= weekStart);
  const groupDaysActive = groupWeek.filter((l) => l.posts_made + l.replies > 0).length;
  const growth = groupGrowth(log, today);
  const groupNewMembers = growth.newSince(weekStart);
  // Days in a row with something posted or something done in the group.
  const activeDays = new Set<string>([
    ...posts.flatMap((p) => (p.posted_date ? [p.posted_date] : [])),
    ...log.filter((l) => l.posts_made + l.replies > 0).map((l) => l.log_date),
  ]);
  let streak = 0;
  for (let d = activeDays.has(today) ? today : addDays(today, -1); activeDays.has(d); d = addDays(d, -1)) streak += 1;

  const titleById = new Map(videos.map((v) => [v.id, v.title]));

  const stat = (label: string, value: string, sub?: string) => (
    <div className="rounded-xl border border-border bg-surface p-4">
      <div className="text-xs font-semibold text-ink-soft">{label}</div>
      <div className="mt-1 font-display text-2xl font-bold text-ink">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-ink-faint">{sub}</div>}
    </div>
  );

  const tabLink = (key: string, label: string) => (
    <Link
      href={`/dashboard/socials?tab=${key}`}
      className={`border-b-2 px-1 pb-2 text-sm font-semibold ${
        tab === key ? "border-accent text-accent" : "border-transparent text-ink-soft hover:text-ink"
      }`}
    >
      {label}
    </Link>
  );

  // --- Facebook group ---
  const todayLog = log.find((l) => l.log_date === today);
  const groupWeekTotals = {
    posts: groupWeek.reduce((s, l) => s + l.posts_made, 0),
    replies: groupWeek.reduce((s, l) => s + l.replies, 0),
  };


  // --- Calendar: posts planned and posted, and events, by day, week or month ---
  const view = viewParam === "week" || viewParam === "month" ? viewParam : "day";
  const anchor = /^\d{4}-\d{2}-\d{2}$/.test(dayParam ?? "")
    ? (dayParam as string)
    : /^\d{4}-\d{2}$/.test(monthParam ?? "")
      ? `${monthParam}-01`
      : today;
  const month = anchor.slice(0, 7);
  const monthStart = `${month}-01`;
  const daysInMonth = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
  const weekFirst = addDays(anchor, -new Date(`${anchor}T12:00:00Z`).getUTCDay());
  const [rangeStart, rangeEnd] =
    view === "day" ? [anchor, anchor] : view === "week" ? [weekFirst, addDays(weekFirst, 6)] : [monthStart, `${month}-${daysInMonth}`];
  const shiftMonth = (delta: number) => {
    const d = new Date(`${monthStart}T12:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() + delta);
    return d.toISOString().slice(0, 10);
  };
  const step = (dir: 1 | -1) => (view === "day" ? addDays(anchor, dir) : view === "week" ? addDays(anchor, 7 * dir) : shiftMonth(dir));
  const calHref = (v: string, d: string) => `/dashboard/socials?tab=calendar&view=${v}&day=${d}`;
  const inRange = (d: string) => d >= rangeStart && d <= rangeEnd;

  // One thing on a day: a post (by platform, or an item's own posting date)
  // or an event (voting closes: red; upcoming: yellow; past: green).
  type CalItem = { key: string; label: string; short: string; href: string; cls: string; status: string; kind: string };
  const itemsByDay = new Map<string, CalItem[]>();
  const put = (date: string, it: CalItem) => {
    if (inRange(date)) itemsByDay.set(date, [...(itemsByDay.get(date) ?? []), it]);
  };
  const platformLabel = (p: Platform | null) => (p ? PLATFORM_LABELS[p] : "Posting date");
  const videoHref = (id: string) => `/dashboard/content?view=tracker&video=${id}#v-${id}`;
  for (const p of posts) {
    const date = p.posted_date ?? p.planned_date;
    if (!date) continue;
    const title = titleById.get(p.video_id) ?? "Video";
    put(date, {
      key: `p${p.id}`,
      label: `${platformLabel(p.platform as Platform)}: ${title}`,
      short: `${PLATFORM_LABELS[p.platform as Platform]?.slice(0, 2) ?? "\u2022"} ${title}`,
      href: videoHref(p.video_id),
      cls: p.posted_date ? "bg-accent text-white" : "border border-accent text-accent",
      status: p.posted_date ? "Posted" : "Planned",
      kind: platformLabel(p.platform as Platform),
    });
  }
  for (const v of videos) {
    const date = v.posting_date;
    if (!date || (itemsByDay.get(date) ?? []).some((it) => it.href === videoHref(v.id))) continue;
    put(date, {
      key: `v${v.id}`,
      label: `Posting date: ${v.title}`,
      short: `\u2022 ${v.title}`,
      href: videoHref(v.id),
      cls: "border border-accent text-accent",
      status: "Planned",
      kind: "Posting date",
    });
  }
  const nowIso = new Date().toISOString();
  for (const ev of events) {
    const href = `/dashboard/socials?tab=events&event=${ev.id}#event-${ev.id}`;
    const chosen = eventDates.find((d) => d.id === ev.chosen_date_id);
    if (!chosen) {
      if (ev.poll_closes_at)
        put(easternYmd(ev.poll_closes_at), {
          key: `e${ev.id}`,
          label: `Voting closes: ${ev.title}`,
          short: `Vote closes: ${ev.title}`,
          href,
          cls: "border border-danger bg-danger/10 text-danger",
          status: "Planned",
          kind: "Event (voting closes)",
        });
      continue;
    }
    const past = new Date(new Date(chosen.starts_at).getTime() + ev.duration_minutes * 60_000).toISOString() < nowIso;
    put(easternYmd(chosen.starts_at), {
      key: `e${ev.id}`,
      label: `${eventWhen(chosen.starts_at)}: ${ev.title}`,
      short: `${eventWhen(chosen.starts_at).replace(/^.*, (\d+:\d+ [AP]M) ET$/, "$1")} ${ev.title}`,
      href,
      cls: past ? "border border-success bg-success-soft text-success" : "border border-gold bg-gold/25 text-ink",
      status: past ? "Past" : "Upcoming",
      kind: "Event",
    });
  }
  const rangeList = [...itemsByDay.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .flatMap(([date, items]) => items.map((it) => ({ date, ...it })));
  const dayName = (d: string, opts: Intl.DateTimeFormatOptions) =>
    new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { ...opts, timeZone: "UTC" });
  const heading =
    view === "day"
      ? dayName(anchor, { weekday: "long", month: "long", day: "numeric", year: "numeric" })
      : view === "week"
        ? `${dayName(rangeStart, { month: "short", day: "numeric" })} – ${dayName(rangeEnd, { month: "short", day: "numeric", year: "numeric" })}`
        : dayName(monthStart, { month: "long", year: "numeric" });
  const navBtn = "rounded-lg border border-border px-3 py-1.5 text-sm font-semibold text-ink-soft hover:text-ink";
  const chip = (it: CalItem, big = false) => (
    <Link
      key={it.key}
      href={it.href}
      className={`truncate rounded px-1.5 py-0.5 font-semibold ${big ? "text-sm" : "text-[11px]"} ${it.cls}`}
      title={it.label}
    >
      {big ? it.label : it.short}
    </Link>
  );
  const dayCell = (date: string, tall: boolean) => (
    <div key={date} className={`${tall ? "min-h-[200px]" : "min-h-[88px]"} bg-surface p-1.5 ${date === today ? "ring-2 ring-inset ring-accent" : ""}`}>
      <Link href={calHref("day", date)} className="text-xs font-semibold text-ink-soft hover:text-accent">
        {tall ? dayName(date, { weekday: "short", month: "short", day: "numeric" }) : Number(date.slice(8))}
      </Link>
      <div className="mt-1 flex flex-col gap-1">{(itemsByDay.get(date) ?? []).map((it) => chip(it))}</div>
    </div>
  );
  const dayItems = itemsByDay.get(anchor) ?? [];
  const calendar = (
    <div className="mt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-lg font-bold text-ink">{heading}</h2>
        <div className="flex flex-wrap gap-2">
          <div className="flex overflow-hidden rounded-lg border border-border">
            {(["day", "week", "month"] as const).map((v) => (
              <Link
                key={v}
                href={calHref(v, anchor)}
                className={`px-3 py-1.5 text-sm font-semibold capitalize ${view === v ? "bg-accent text-white" : "text-ink-soft hover:text-ink"}`}
              >
                {v}
              </Link>
            ))}
          </div>
          <Link href={calHref(view, step(-1))} className={navBtn} aria-label="Previous">
            &larr;
          </Link>
          <Link href={calHref(view, today)} className={navBtn}>
            Today
          </Link>
          <Link href={calHref(view, step(1))} className={navBtn} aria-label="Next">
            &rarr;
          </Link>
        </div>
      </div>
      <form action={planPost} className="mt-3 flex flex-wrap items-end gap-3 rounded-xl border border-border bg-surface p-4">
        <label className={`${labelClass} min-w-[200px] flex-1`}>
          Add to the calendar
          <select name="video_id" required defaultValue="" className={inputClass}>
            <option value="" disabled>
              Pick an item
            </option>
            {videos.map((v) => (
              <option key={v.id} value={v.id}>
                {v.title}
              </option>
            ))}
          </select>
        </label>
        <fieldset className={labelClass}>
          <legend className="mb-1">Platforms</legend>
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-bg px-3 py-2">
            {PLATFORMS.map((pl) => (
              <label key={pl} className="flex items-center gap-1.5 text-sm font-normal text-ink">
                <input type="checkbox" name="platform" value={pl} defaultChecked={pl !== "instagram"} className="h-3.5 w-3.5" />
                {PLATFORM_LABELS[pl]}
              </label>
            ))}
          </div>
        </fieldset>
        <label className={labelClass}>
          Date
          <input name="planned_date" type="date" required defaultValue={anchor} className={inputClass} />
        </label>
        <button type="submit" className={buttonClass}>
          Add
        </button>
        {videos.length === 0 && <p className="basis-full text-xs text-ink-faint">Add an idea in Resources, Production first.</p>}
      </form>
      <p className="mt-2 text-xs text-ink-faint">
        Posts: solid is posted, outlined is planned. Events:{" "}
        <span className="font-semibold text-danger">red</span> is when voting closes,{" "}
        <span className="font-semibold text-ink">yellow</span> is upcoming,{" "}
        <span className="font-semibold text-success">green</span> is past. Click one to open it.
      </p>

      {view === "day" ? (
        <div className={`mt-3 rounded-xl border border-border bg-surface p-4 ${anchor === today ? "ring-2 ring-accent" : ""}`}>
          {dayItems.length === 0 ? (
            <p className="text-sm text-ink-soft">Nothing on this day.</p>
          ) : (
            <div className="flex flex-col gap-2">{dayItems.map((it) => chip(it, true))}</div>
          )}
        </div>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <div className="grid min-w-[700px] grid-cols-7 gap-px overflow-hidden rounded-xl border border-border bg-border">
            {view === "month" &&
              ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                <div key={d} className="bg-bg px-2 py-1.5 text-xs font-bold uppercase text-ink-faint">
                  {d}
                </div>
              ))}
            {view === "week"
              ? Array.from({ length: 7 }, (_, i) => dayCell(addDays(weekFirst, i), true))
              : [
                  ...Array.from({ length: new Date(`${monthStart}T12:00:00Z`).getUTCDay() }, (_, i) => (
                    <div key={`b${i}`} className="min-h-[88px] bg-bg" />
                  )),
                  ...Array.from({ length: daysInMonth }, (_, i) => dayCell(`${month}-${String(i + 1).padStart(2, "0")}`, false)),
                ]}
          </div>
        </div>
      )}

      {view !== "day" && (
        <>
          <h3 className="mt-8 font-display text-base font-bold text-ink">This {view} as a list</h3>
          {rangeList.length === 0 ? (
            <p className="mt-2 text-sm text-ink-soft">Nothing this {view}.</p>
          ) : (
            <div className="mt-3 overflow-x-auto rounded-xl border border-border bg-surface">
              <table className="w-full min-w-[480px] text-left text-sm">
                <thead>
                  <tr className="border-b border-border-soft bg-bg text-xs font-bold uppercase tracking-wide text-ink-faint">
                    <th className="px-4 py-2.5">Date</th>
                    <th className="px-4 py-2.5">What</th>
                    <th className="px-4 py-2.5">Item</th>
                    <th className="px-4 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {rangeList.map((it) => (
                    <tr key={it.key} className="border-b border-border-soft last:border-0">
                      <td className="whitespace-nowrap px-4 py-2.5 text-ink-soft">
                        {dayName(it.date, { weekday: "short", month: "short", day: "numeric" })}
                      </td>
                      <td className="px-4 py-2.5 text-ink-soft">{it.kind}</td>
                      <td className="px-4 py-2.5">
                        <Link href={it.href} className="font-semibold text-ink hover:text-accent">
                          {it.label.replace(/^[^:]*: /, "")}
                        </Link>
                      </td>
                      <td className="px-4 py-2.5">
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${it.cls.replace(/\bborder[^ ]*\b/g, "")}`}>
                          {it.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );

  return (
    <main className="px-4 py-7 sm:px-6 sm:py-9 lg:px-12">
      <h1 className="font-display text-2xl font-bold text-ink sm:text-[28px]">Social Media</h1>

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stat("Day streak", String(streak), "Days with a post or group activity")}
        {stat("Posted this week", String(postedThisWeek.length), `${num(weekViews)} views`)}
        {stat("Group days active", `${groupDaysActive} / 7`, `${groupWeekTotals.posts} posts, ${groupWeekTotals.replies} replies`)}
        {stat("New group members", String(groupNewMembers), "This week")}
      </div>

      <nav className="mt-6 flex gap-6 border-b border-border">
        {tabLink("calendar", "Social Calendar")}
        {tabLink("group", "Facebook Group")}
        {tabLink("events", "Events")}
      </nav>

      {tab === "calendar" ? (
        calendar
      ) : tab === "events" ? (
        <EventsSection openId={openEvent} />
      ) : (
        <div className="mt-6 flex flex-col gap-6">
          <section>
            <h2 className="font-display text-lg font-bold text-ink">Group growth</h2>
            <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {stat(
                "Members",
                growth.latest?.members != null ? num(growth.latest.members) : "–",
                growth.latest ? `As of ${shortDate(growth.latest.log_date)}` : "Log a day with the member count",
              )}
              {[7, 30, 90].map((days) => {
                const p = growth.period(days);
                const pct = p.gain !== null && p.start ? ` (${p.gain >= 0 ? "+" : ""}${Math.round((p.gain / p.start) * 1000) / 10}%)` : "";
                return (
                  <div key={days}>
                    {stat(
                      `Last ${days} days`,
                      p.gain === null ? "–" : `${fmtGain(p.gain)}${pct}`,
                      p.gain === null
                        ? "Needs a count from then"
                        : p.prevGain === null
                          ? `From ${num(p.start ?? 0)}`
                          : `vs ${fmtGain(p.prevGain)} the ${days} days before`,
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          <details className="rounded-xl border border-border bg-surface p-5">
            <summary className="cursor-pointer font-display text-lg font-bold text-ink">Log a day</summary>
            <p className="mt-1 text-sm text-ink-soft">
              Daily habit: post something, reply to comments, welcome new members. Members is the group&rsquo;s total; new members are worked out from it. Saving a date again updates it.
            </p>
            <form action={saveGroupDay} className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-6">
              <label className={`${labelClass} sm:col-span-2`}>
                Day
                <input name="log_date" type="date" required defaultValue={today} className={inputClass} />
              </label>
              <label className={labelClass}>
                Posts made
                <input name="posts_made" type="number" min={0} defaultValue={todayLog?.posts_made ?? 0} className={inputClass} />
              </label>
              <label className={labelClass}>
                Replies
                <input name="replies" type="number" min={0} defaultValue={todayLog?.replies ?? 0} className={inputClass} />
              </label>
              <label className={labelClass}>
                Members
                <input
                  name="members"
                  type="number"
                  min={0}
                  defaultValue={todayLog?.members ?? growth.latest?.members ?? ""}
                  placeholder="Total in the group"
                  className={inputClass}
                />
              </label>
              <div className="flex items-end">
                <button type="submit" className={buttonClass}>
                  Save day
                </button>
              </div>
              <label className={`${labelClass} col-span-2 sm:col-span-6`}>
                Notes (what worked, who to follow up with)
                <input name="notes" defaultValue={todayLog?.notes ?? ""} className={inputClass} />
              </label>
            </form>
          </details>

          <section>
            <h2 className="font-display text-lg font-bold text-ink">Recent days</h2>
            <div className="mt-2 overflow-x-auto rounded-xl border border-border bg-surface">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead>
                  <tr className="border-b border-border-soft bg-bg text-xs font-bold uppercase font-caption tracking-wide text-ink-faint">
                    <th className="px-5 py-3">Day</th>
                    <th className="px-5 py-3">Posts</th>
                    <th className="px-5 py-3">Replies</th>
                    <th className="px-5 py-3">Members</th>
                    <th className="px-5 py-3">New</th>
                    <th className="px-5 py-3">Notes</th>
                    <th className="px-5 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {log.slice(0, 21).map((l) => (
                    <tr key={l.id} className="border-b border-border-soft align-top last:border-0">
                      <td className="whitespace-nowrap px-5 py-3 font-semibold text-ink">{shortDate(l.log_date)}</td>
                      <td className="px-5 py-3 text-ink-soft">{l.posts_made}</td>
                      <td className="px-5 py-3 text-ink-soft">{l.replies}</td>
                      <td className="px-5 py-3 text-ink-soft">{l.members ?? "–"}</td>
                      <td className="px-5 py-3 text-ink-soft">{fmtGain(growth.newOn(l))}</td>
                      <td className="px-5 py-3 text-ink-soft">{l.notes ?? ""}</td>
                      <td className="px-5 py-3 text-right">
                        <form action={deleteGroupDay}>
                          <input type="hidden" name="id" value={l.id} />
                          <button type="submit" className="text-xs font-semibold text-danger">
                            Remove
                          </button>
                        </form>
                      </td>
                    </tr>
                  ))}
                  {log.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-5 py-6 text-sm text-ink-soft">
                        No days logged yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <details>
            <summary className="cursor-pointer font-display text-lg font-bold text-ink">
              Follow up <span className="text-sm font-normal text-ink-faint">({members.filter((m) => m.status === "to_follow_up").length})</span>
            </summary>
            <p className="mt-1 text-sm text-ink-soft">
              Group members worth a conversation. Make one a lead once you have their email.
            </p>
            <form action={addMember} className="mt-3 flex flex-wrap items-end gap-3 rounded-xl border border-border bg-surface p-4">
              <label className={`${labelClass} min-w-[160px] flex-1`}>
                Name
                <input name="name" required className={inputClass} />
              </label>
              <label className={`${labelClass} min-w-[200px] flex-1`}>
                Profile link
                <input name="profile_url" type="url" placeholder="https://" className={inputClass} />
              </label>
              <label className={`${labelClass} min-w-[200px] flex-1`}>
                Note
                <input name="note" className={inputClass} />
              </label>
              <button type="submit" className={buttonClass}>
                Add
              </button>
            </form>
            <ul className="mt-3 overflow-hidden rounded-xl border border-border bg-surface">
              {members.map((m) => (
                <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-border-soft px-5 py-3 last:border-0">
                  <div className="min-w-0">
                    <span className="font-semibold text-ink">
                      {m.profile_url ? (
                        <a href={m.profile_url} target="_blank" rel="noreferrer" className="hover:text-accent">
                          {m.name}
                        </a>
                      ) : (
                        m.name
                      )}
                    </span>
                    <span
                      className={`ml-2 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        m.status === "lead" ? "bg-success-soft text-success" : m.status === "followed_up" ? "bg-border-soft text-ink-soft" : "bg-accent-soft text-accent"
                      }`}
                    >
                      {m.status === "lead" ? "Lead" : m.status === "followed_up" ? "Followed up" : "To follow up"}
                    </span>
                    {m.note && <div className="text-xs text-ink-faint">{m.note}</div>}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {m.status !== "lead" && (
                      <form action={makeLeadFromMember} className="flex items-center gap-1.5">
                        <input type="hidden" name="id" value={m.id} />
                        <input name="email" type="email" required placeholder="Email" aria-label="Email" className="w-44 rounded-lg border border-border bg-bg px-2 py-1.5 text-xs text-ink" />
                        <button type="submit" className="rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold text-ink-soft hover:text-ink">
                          Make lead
                        </button>
                      </form>
                    )}
                    {m.status !== "lead" && (
                      <form action={setMemberStatus}>
                        <input type="hidden" name="id" value={m.id} />
                        <input type="hidden" name="status" value={m.status === "followed_up" ? "to_follow_up" : "followed_up"} />
                        <button type="submit" className="rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold text-ink-soft hover:text-ink">
                          {m.status === "followed_up" ? "Reopen" : "Followed up"}
                        </button>
                      </form>
                    )}
                    <form action={deleteMember}>
                      <input type="hidden" name="id" value={m.id} />
                      <button type="submit" className="text-xs font-semibold text-danger">
                        Remove
                      </button>
                    </form>
                  </div>
                </li>
              ))}
              {members.length === 0 && <li className="px-5 py-6 text-sm text-ink-soft">No one yet.</li>}
            </ul>
          </details>
        </div>
      )}
    </main>
  );
}

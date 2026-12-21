import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/supabase/types";
import { UrlDetails } from "@/components/UrlDetails";
import { ConfirmSubmitButton } from "@/components/ConfirmSubmitButton";
import { PickList } from "./PickList";
import { easternYmd } from "@/lib/audits";
import { PLATFORMS, PLATFORM_LABELS, STATUS_LABELS, VIDEO_STATUSES, type Platform, type VideoStatus } from "@/lib/socials";
import {
  addLeadFromPost,
  addMember,
  addVideo,
  deleteGroupDay,
  deleteMember,
  deletePost,
  deleteVideo,
  makeLeadFromMember,
  planPost,
  saveGroupDay,
  savePost,
  saveVideo,
  setMemberStatus,
  setVideoStatus,
} from "./actions";

export const metadata: Metadata = { title: "Socials | OTC Setup with Josie" };

type Video = Tables<"social_videos">;
type Post = Tables<"social_posts">;
type GroupDay = Tables<"social_group_log">;
type Snippet = Tables<"social_snippets">;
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

// Content > Socials: the video library (ideas through posted, with where
// each one went and its numbers) and the Facebook group's daily activity.
export default async function SocialsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; video?: string; posted?: string; month?: string }>;
}) {
  const { tab: tabParam, video: openVideo, posted: postedOpen, month: monthParam } = await searchParams;
  const tab = tabParam === "group" || tabParam === "calendar" ? tabParam : "videos";
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (profile?.role !== "dev") redirect("/dashboard");

  const today = easternYmd(new Date().toISOString());
  const weekStart = addDays(today, -6);

  const [{ data: videoRows }, { data: postRows }, { data: logRows }, { data: snippetRows }, { data: memberRows }, { data: socialLeads }] = await Promise.all([
    supabase.from("social_videos").select("*").order("created_at", { ascending: false }),
    supabase.from("social_posts").select("*"),
    supabase.from("social_group_log").select("*").order("log_date", { ascending: false }).limit(120),
    supabase.from("social_snippets").select("*").order("created_at", { ascending: false }),
    supabase.from("social_group_members").select("*").order("created_at", { ascending: false }),
    supabase.from("leads").select("id, social_post_id").not("social_post_id", "is", null),
  ]);
  const snippets: Snippet[] = snippetRows ?? [];
  // Captions and hashtags used before (and any saved in the old library), to
  // pick from on each video.
  const captionOptions = Array.from(
    new Set([
      ...(videoRows ?? []).flatMap((v) => v.captions ?? []),
      ...snippets.filter((sn) => sn.kind === "caption").map((sn) => sn.body.trim()),
    ]),
  ).filter(Boolean);
  const hashtagOptions = Array.from(
    new Set([
      ...(videoRows ?? []).flatMap((v) => v.hashtags ?? []),
      ...snippets
        .filter((sn) => sn.kind === "hashtags")
        .flatMap((sn) => sn.body.split(/[\s,]+/))
        .filter((t) => t.startsWith("#") && t.length > 1),
    ]),
  );
  const members: Member[] = memberRows ?? [];
  const leadsByPost = new Map<string, number>();
  for (const l of socialLeads ?? []) {
    if (l.social_post_id) leadsByPost.set(l.social_post_id, (leadsByPost.get(l.social_post_id) ?? 0) + 1);
  }
  const videos: Video[] = videoRows ?? [];
  const posts: Post[] = postRows ?? [];
  const log: GroupDay[] = logRows ?? [];
  const postsByVideo = new Map<string, Post[]>();
  for (const p of posts) postsByVideo.set(p.video_id, [...(postsByVideo.get(p.video_id) ?? []), p]);

  // --- This week ---
  const postedThisWeek = posts.filter((p) => p.posted_date && p.posted_date >= weekStart);
  const weekViews = postedThisWeek.reduce((sum, p) => sum + p.views, 0);
  const groupWeek = log.filter((l) => l.log_date >= weekStart);
  const groupDaysActive = groupWeek.filter((l) => l.posts_made + l.replies > 0).length;
  const groupNewMembers = groupWeek.reduce((sum, l) => sum + l.new_members, 0);
  // Days in a row with something posted or something done in the group.
  const activeDays = new Set<string>([
    ...posts.flatMap((p) => (p.posted_date ? [p.posted_date] : [])),
    ...log.filter((l) => l.posts_made + l.replies > 0).map((l) => l.log_date),
  ]);
  let streak = 0;
  for (let d = activeDays.has(today) ? today : addDays(today, -1); activeDays.has(d); d = addDays(d, -1)) streak += 1;

  const titleById = new Map(videos.map((v) => [v.id, v.title]));
  const topPosts = posts
    .filter((p) => p.posted_date && p.views > 0)
    .sort((a, b) => b.views - a.views)
    .slice(0, 3);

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

  // --- Videos ---
  const groups: { label: string; statuses: VideoStatus[]; empty: string }[] = [
    { label: "Ideas", statuses: ["idea"], empty: "No ideas yet. Add one above." },
    { label: "In production", statuses: ["scripted", "filmed", "edited"], empty: "Nothing in production." },
    { label: "Ready to post", statuses: ["ready"], empty: "Nothing ready." },
  ];

  function platformChips(v: Video) {
    const mine = postsByVideo.get(v.id) ?? [];
    return (
      <span className="flex flex-wrap gap-1.5">
        {mine.map((p) => (
          <span
            key={p.id}
            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
              p.posted_date ? "bg-success-soft text-success" : "bg-accent-soft text-accent"
            }`}
          >
            {PLATFORM_LABELS[p.platform as Platform]}
            {p.posted_date ? ` \u00b7 ${num(p.views)} views` : p.planned_date ? ` \u00b7 ${shortDate(p.planned_date)}` : ""}
          </span>
        ))}
      </span>
    );
  }

  function videoEditor(v: Video) {
    const mine = postsByVideo.get(v.id) ?? [];
    return (
      <div className="border-t border-border-soft bg-bg px-5 py-4">
        <form action={saveVideo} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input type="hidden" name="id" value={v.id} />
          <label className={`${labelClass} sm:col-span-2`}>
            Title
            <input name="title" required defaultValue={v.title} className={inputClass} />
          </label>
          <label className={labelClass}>
            Status
            <select name="status" defaultValue={v.status} className={inputClass}>
              {VIDEO_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABELS[s]}
                </option>
              ))}
            </select>
          </label>
          <label className={labelClass}>
            Topic or series
            <input name="topic" defaultValue={v.topic ?? ""} className={inputClass} />
          </label>
          <label className={`${labelClass} sm:col-span-2`}>
            Hook (the first line)
            <input name="hook" defaultValue={v.hook ?? ""} className={inputClass} />
          </label>
          <div className="grid grid-cols-1 gap-4 sm:col-span-2 sm:grid-cols-2">
            <PickList name="captions" label="Captions" options={captionOptions} selected={v.captions ?? []} />
            <PickList name="hashtags" label="Hashtags" options={hashtagOptions} selected={v.hashtags ?? []} hashtags />
          </div>
          <label className={`${labelClass} sm:col-span-2`}>
            Video file or folder link
            <input name="source_url" type="url" defaultValue={v.source_url ?? ""} placeholder="https://" className={inputClass} />
          </label>
          <label className={`${labelClass} sm:col-span-2`}>
            Notes
            <textarea name="notes" rows={2} defaultValue={v.notes ?? ""} className={inputClass} />
          </label>
          <div className="flex items-center gap-2 sm:col-span-2">
            <button type="submit" className={buttonClass}>
              Save video
            </button>
          </div>
        </form>
        <form action={deleteVideo} className="mt-2">
          <input type="hidden" name="id" value={v.id} />
          <ConfirmSubmitButton
            confirmMessage={`Delete "${v.title}" and its posts? This cannot be undone.`}
            className="text-xs font-semibold text-danger"
          >
            Delete video
          </ConfirmSubmitButton>
        </form>

        <h3 className="mt-5 text-[13px] font-bold text-ink">Where it goes</h3>
        <p className="text-xs text-ink-faint">
          One entry per platform. Add a posted date when it&rsquo;s live, then update the numbers whenever you check.
        </p>
        <div className="mt-3 flex flex-col gap-3">
          {PLATFORMS.map((platform) => {
            const p = mine.find((m) => m.platform === platform);
            return (
              <details key={platform} open={Boolean(p)} className="rounded-xl border border-border bg-surface">
                <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-ink">
                  {PLATFORM_LABELS[platform]}
                  <span className="ml-2 text-xs font-normal text-ink-faint">
                    {p?.posted_date
                      ? `Posted ${shortDate(p.posted_date)}`
                      : p?.planned_date
                        ? `Planned ${shortDate(p.planned_date)}`
                        : platform === "instagram"
                          ? "Optional: reuse it as a Reel"
                          : "Not planned"}
                  </span>
                </summary>
                <form action={savePost} className="grid grid-cols-2 gap-3 border-t border-border-soft px-4 py-3 sm:grid-cols-6">
                  <input type="hidden" name="video_id" value={v.id} />
                  <input type="hidden" name="platform" value={platform} />
                  <label className={`${labelClass} sm:col-span-2`}>
                    Planned
                    <input name="planned_date" type="date" defaultValue={p?.planned_date ?? ""} className={inputClass} />
                  </label>
                  <label className={`${labelClass} sm:col-span-2`}>
                    Posted
                    <input name="posted_date" type="date" defaultValue={p?.posted_date ?? ""} className={inputClass} />
                  </label>
                  <label className={`${labelClass} col-span-2`}>
                    Link to the post
                    <input name="post_url" type="url" defaultValue={p?.post_url ?? ""} placeholder="https://" className={inputClass} />
                  </label>
                  {(["views", "likes", "comments", "shares", "clicks"] as const).map((k) => (
                    <label key={k} className={labelClass}>
                      {k[0].toUpperCase() + k.slice(1)}
                      <input name={k} type="number" min={0} defaultValue={p?.[k] ?? 0} className={inputClass} />
                    </label>
                  ))}
                  <div className="flex items-end gap-2">
                    <button type="submit" className={buttonClass}>
                      Save
                    </button>
                  </div>
                </form>
                {p && (
                  <div className="border-t border-border-soft px-4 py-3">
                    <div className="text-xs font-semibold text-ink-soft">
                      Leads from this post: {leadsByPost.get(p.id) ?? 0}
                    </div>
                    <form action={addLeadFromPost} className="mt-2 flex flex-wrap items-end gap-2">
                      <input type="hidden" name="post_id" value={p.id} />
                      <label className={labelClass}>
                        Name
                        <input name="name" required className={inputClass} />
                      </label>
                      <label className={labelClass}>
                        Email
                        <input name="email" type="email" required className={inputClass} />
                      </label>
                      <label className={labelClass}>
                        Phone
                        <input name="phone" className={inputClass} />
                      </label>
                      <button type="submit" className={buttonClass}>
                        Add lead
                      </button>
                    </form>
                  </div>
                )}
                {p && (
                  <form action={deletePost} className="px-4 pb-3">
                    <input type="hidden" name="id" value={p.id} />
                    <button type="submit" className="text-xs font-semibold text-danger">
                      Remove from {PLATFORM_LABELS[platform]}
                    </button>
                  </form>
                )}
              </details>
            );
          })}
        </div>
      </div>
    );
  }

  function videoRow(v: Video) {
    const open = openVideo === v.id;
    return (
      <li key={v.id} id={`v-${v.id}`} className="border-b border-border-soft last:border-0">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
          <div className="min-w-0">
            <Link
              href={open ? `/dashboard/socials?tab=videos` : `/dashboard/socials?tab=videos&video=${v.id}#v-${v.id}`}
              className="font-semibold text-ink hover:text-accent"
            >
              {v.title}
            </Link>
            {v.topic && <span className="ml-2 text-xs text-ink-faint">{v.topic}</span>}
            <div className="mt-1">{platformChips(v)}</div>
          </div>
          <div className="flex items-center gap-2">
          <form action={setVideoStatus} className="flex items-center gap-2">
            <input type="hidden" name="id" value={v.id} />
            <select name="status" defaultValue={v.status} aria-label="Status" className="rounded-lg border border-border bg-bg px-2 py-1.5 text-xs font-semibold text-ink">
              {VIDEO_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABELS[s]}
                </option>
              ))}
            </select>
            <button type="submit" className="rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold text-ink-soft hover:text-ink">
              Move
            </button>
          </form>
          <form action={deleteVideo}>
            <input type="hidden" name="id" value={v.id} />
            <ConfirmSubmitButton
              confirmMessage={`Delete "${v.title}" and its posts? This cannot be undone.`}
              title="Delete video"
              className="flex h-[30px] w-[30px] items-center justify-center rounded-lg border border-border text-ink-faint hover:border-danger hover:text-danger"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M3 6h18" />
                <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                <path d="M10 11v6M14 11v6" />
              </svg>
              <span className="sr-only">Delete video</span>
            </ConfirmSubmitButton>
          </form>
          </div>
        </div>
        {open && videoEditor(v)}
      </li>
    );
  }

  const videoList = (list: Video[], empty: string) =>
    list.length === 0 ? (
      <p className="px-5 py-4 text-sm text-ink-soft">{empty}</p>
    ) : (
      <ul>{list.map(videoRow)}</ul>
    );

  const postedVideos = videos.filter((v) => v.status === "posted");

  // --- Facebook group ---
  const todayLog = log.find((l) => l.log_date === today);
  const groupWeekTotals = {
    posts: groupWeek.reduce((s, l) => s + l.posts_made, 0),
    replies: groupWeek.reduce((s, l) => s + l.replies, 0),
  };


  // --- Calendar: planned and posted dates for the month ---
  const month = /^\d{4}-\d{2}$/.test(monthParam ?? "") ? (monthParam as string) : today.slice(0, 7);
  const monthStart = `${month}-01`;
  const firstDow = new Date(`${monthStart}T12:00:00Z`).getUTCDay();
  const daysInMonth = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
  const shiftMonth = (delta: number) => {
    const d = new Date(`${monthStart}T12:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() + delta);
    return d.toISOString().slice(0, 7);
  };
  const itemsByDay = new Map<string, { id: string; video: string; platform: Platform; posted: boolean }[]>();
  for (const p of posts) {
    const date = p.posted_date ?? p.planned_date;
    if (!date || !date.startsWith(month)) continue;
    itemsByDay.set(date, [
      ...(itemsByDay.get(date) ?? []),
      { id: p.video_id, video: titleById.get(p.video_id) ?? "Video", platform: p.platform as Platform, posted: Boolean(p.posted_date) },
    ]);
  }
  const monthList = [...itemsByDay.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .flatMap(([date, items]) => items.map((it) => ({ date, ...it })));
  const calendar = (
    <div className="mt-6">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-lg font-bold text-ink">
          {new Date(`${monthStart}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })}
        </h2>
        <div className="flex gap-2">
          <Link href={`/dashboard/socials?tab=calendar&month=${shiftMonth(-1)}`} className="rounded-lg border border-border px-3 py-1.5 text-sm font-semibold text-ink-soft hover:text-ink">
            &larr;
          </Link>
          <Link href="/dashboard/socials?tab=calendar" className="rounded-lg border border-border px-3 py-1.5 text-sm font-semibold text-ink-soft hover:text-ink">
            Today
          </Link>
          <Link href={`/dashboard/socials?tab=calendar&month=${shiftMonth(1)}`} className="rounded-lg border border-border px-3 py-1.5 text-sm font-semibold text-ink-soft hover:text-ink">
            &rarr;
          </Link>
        </div>
      </div>
      <form action={planPost} className="mt-3 flex flex-wrap items-end gap-3 rounded-xl border border-border bg-surface p-4">
        <label className={`${labelClass} min-w-[200px] flex-1`}>
          Add to the calendar
          <select name="video_id" required defaultValue="" className={inputClass}>
            <option value="" disabled>
              Pick a video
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
          <input name="planned_date" type="date" required defaultValue={month === today.slice(0, 7) ? today : monthStart} className={inputClass} />
        </label>
        <button type="submit" className={buttonClass}>
          Add
        </button>
        {videos.length === 0 && <p className="basis-full text-xs text-ink-faint">Add a video idea on the Videos tab first.</p>}
      </form>
      <p className="mt-2 text-xs text-ink-faint">
        Solid is posted, outlined is planned. Click one to open the video. You can also set a planned date inside any video, under Where it goes.
      </p>
      <div className="mt-3 overflow-x-auto">
        <div className="grid min-w-[700px] grid-cols-7 gap-px overflow-hidden rounded-xl border border-border bg-border">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
            <div key={d} className="bg-bg px-2 py-1.5 text-xs font-bold uppercase text-ink-faint">
              {d}
            </div>
          ))}
          {Array.from({ length: firstDow }, (_, i) => (
            <div key={`b${i}`} className="min-h-[88px] bg-bg" />
          ))}
          {Array.from({ length: daysInMonth }, (_, i) => {
            const date = `${month}-${String(i + 1).padStart(2, "0")}`;
            const items = itemsByDay.get(date) ?? [];
            return (
              <div key={date} className={`min-h-[88px] bg-surface p-1.5 ${date === today ? "ring-2 ring-inset ring-accent" : ""}`}>
                <div className="text-xs font-semibold text-ink-soft">{i + 1}</div>
                <div className="mt-1 flex flex-col gap-1">
                  {items.map((it, n) => (
                    <Link
                      key={n}
                      href={`/dashboard/socials?tab=videos&video=${it.id}#v-${it.id}`}
                      className={`truncate rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                        it.posted ? "bg-accent text-white" : "border border-accent text-accent"
                      }`}
                      title={`${PLATFORM_LABELS[it.platform]}: ${it.video}`}
                    >
                      {PLATFORM_LABELS[it.platform].slice(0, 2)} {it.video}
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <h3 className="mt-8 font-display text-base font-bold text-ink">This month as a list</h3>
      {monthList.length === 0 ? (
        <p className="mt-2 text-sm text-ink-soft">Nothing planned or posted this month.</p>
      ) : (
        <div className="mt-3 overflow-x-auto rounded-xl border border-border bg-surface">
          <table className="w-full min-w-[480px] text-left text-sm">
            <thead>
              <tr className="border-b border-border-soft bg-bg text-xs font-bold uppercase tracking-wide text-ink-faint">
                <th className="px-4 py-2.5">Date</th>
                <th className="px-4 py-2.5">Platform</th>
                <th className="px-4 py-2.5">Video</th>
                <th className="px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody>
              {monthList.map((it, n) => (
                <tr key={n} className="border-b border-border-soft last:border-0">
                  <td className="whitespace-nowrap px-4 py-2.5 text-ink-soft">
                    {new Date(`${it.date}T12:00:00Z`).toLocaleDateString("en-US", {
                      weekday: "short",
                      month: "short",
                      day: "numeric",
                      timeZone: "UTC",
                    })}
                  </td>
                  <td className="px-4 py-2.5 text-ink-soft">{PLATFORM_LABELS[it.platform]}</td>
                  <td className="px-4 py-2.5">
                    <Link
                      href={`/dashboard/socials?tab=videos&video=${it.id}#v-${it.id}`}
                      className="font-semibold text-ink hover:text-accent"
                    >
                      {it.video}
                    </Link>
                  </td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        it.posted ? "bg-success-soft text-success" : "bg-accent-soft text-accent"
                      }`}
                    >
                      {it.posted ? "Posted" : "Planned"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );

  return (
    <main className="px-4 py-7 sm:px-6 sm:py-9 lg:px-12">
      <h1 className="font-display text-2xl font-bold text-ink sm:text-[28px]">Socials</h1>

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stat("Day streak", String(streak), "Days with a post or group activity")}
        {stat("Posted this week", String(postedThisWeek.length), `${num(weekViews)} views`)}
        {stat("Group days active", `${groupDaysActive} / 7`, `${groupWeekTotals.posts} posts, ${groupWeekTotals.replies} replies`)}
        {stat("New group members", String(groupNewMembers), "This week")}
      </div>

      <nav className="mt-6 flex gap-6 border-b border-border">
        {tabLink("videos", "Videos")}
        {tabLink("calendar", "Calendar")}
        {tabLink("group", "Facebook group")}
      </nav>

      {tab === "calendar" ? (
        calendar
      ) : tab === "videos" ? (
        <div className="mt-6 flex flex-col gap-6">
          <form action={addVideo} className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-surface p-4">
            <label className={`${labelClass} min-w-[220px] flex-1`}>
              New idea
              <input name="title" required placeholder="What's the video about?" className={inputClass} />
            </label>
            <label className={`${labelClass} min-w-[220px] flex-1`}>
              Notes (optional)
              <input name="notes" className={inputClass} />
            </label>
            <button type="submit" className={buttonClass}>
              Add idea
            </button>
          </form>

          {topPosts.length > 0 && (
            <div className="rounded-xl border border-border bg-surface px-5 py-4">
              <h2 className="text-[13px] font-bold text-ink">Top posts</h2>
              <ul className="mt-2 flex flex-col gap-1 text-sm">
                {topPosts.map((p) => (
                  <li key={p.id} className="flex justify-between gap-3">
                    <span className="min-w-0 truncate text-ink">
                      {titleById.get(p.video_id) ?? "Video"}{" "}
                      <span className="text-xs text-ink-faint">{PLATFORM_LABELS[p.platform as Platform]}</span>
                    </span>
                    <span className="shrink-0 font-semibold text-ink-soft">{num(p.views)} views</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {groups.map((g) => {
            const list = videos.filter((v) => g.statuses.includes(v.status as VideoStatus));
            return (
              <section key={g.label}>
                <h2 className="font-display text-lg font-bold text-ink">
                  {g.label} <span className="text-sm font-normal text-ink-faint">({list.length})</span>
                </h2>
                <div className="mt-2 rounded-xl border border-border bg-surface">{videoList(list, g.empty)}</div>
              </section>
            );
          })}

          <section>
            <UrlDetails param="posted" open={postedOpen === "open" || postedVideos.some((v) => v.id === openVideo)}>
              <summary className="cursor-pointer">
                <h2 className="inline font-display text-lg font-bold text-ink">
                  Posted <span className="text-sm font-normal text-ink-faint">({postedVideos.length})</span>
                </h2>
              </summary>
              <div className="mt-2 rounded-xl border border-border bg-surface">
                {videoList(postedVideos, "Nothing posted yet.")}
              </div>
            </UrlDetails>
          </section>
        </div>
      ) : (
        <div className="mt-6 flex flex-col gap-6">
          <section className="rounded-xl border border-border bg-surface p-5">
            <h2 className="font-display text-lg font-bold text-ink">Log a day</h2>
            <p className="mt-1 text-sm text-ink-soft">
              Daily habit: post something, reply to comments, welcome new members. Saving a date again updates it.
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
                New members
                <input name="new_members" type="number" min={0} defaultValue={todayLog?.new_members ?? 0} className={inputClass} />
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
          </section>

          <section>
            <h2 className="font-display text-lg font-bold text-ink">Recent days</h2>
            <div className="mt-2 overflow-x-auto rounded-xl border border-border bg-surface">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead>
                  <tr className="border-b border-border-soft bg-bg text-xs font-bold uppercase font-caption tracking-wide text-ink-faint">
                    <th className="px-5 py-3">Day</th>
                    <th className="px-5 py-3">Posts</th>
                    <th className="px-5 py-3">Replies</th>
                    <th className="px-5 py-3">New members</th>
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
                      <td className="px-5 py-3 text-ink-soft">{l.new_members}</td>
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
                      <td colSpan={6} className="px-5 py-6 text-sm text-ink-soft">
                        No days logged yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section>
            <h2 className="font-display text-lg font-bold text-ink">
              Follow up <span className="text-sm font-normal text-ink-faint">({members.filter((m) => m.status === "to_follow_up").length})</span>
            </h2>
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
          </section>
        </div>
      )}
    </main>
  );
}

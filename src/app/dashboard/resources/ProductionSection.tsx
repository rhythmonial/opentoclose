import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/supabase/types";
import { UrlDetails } from "@/components/UrlDetails";
import { ConfirmSubmitButton } from "@/components/ConfirmSubmitButton";
import { PLATFORMS, PLATFORM_LABELS, STATUS_LABELS, VIDEO_STATUSES, type Platform, type VideoStatus } from "@/lib/socials";
import { RESOURCE_CATEGORIES } from "@/lib/resourceCategories";
import { PickList } from "@/app/dashboard/socials/PickList";
import { FileUpload } from "./FileUpload";
import { downloadUrl, isS3Key, viewUrl } from "@/lib/s3";
import { youtubeConfigured, youtubeConnection } from "@/lib/youtube";
import { isFacebook } from "@/lib/ideaSources";
import { composePost } from "@/lib/postText";
import { PostKit } from "./PostKit";
import { YouTubeUpload } from "./YouTubeUpload";
import { SaveButton } from "./SaveButton";
import { siteOrigin } from "@/lib/site-origin";
import {
  addLeadFromPost,
  addVideo,
  deletePost,
  deleteVideo,
  savePost,
  saveVideo,
  setVideoStatus,
} from "@/app/dashboard/socials/actions";

type Video = Tables<"social_videos">;
type Post = Tables<"social_posts">;
type Snippet = Tables<"social_snippets">;

const inputClass =
  "w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm text-ink outline-none focus:border-accent";
const labelClass = "flex flex-col gap-1 text-xs font-semibold text-ink-soft";
const buttonClass = "rounded-lg bg-accent px-3.5 py-2 text-sm font-semibold text-white hover:opacity-90";
const shortDate = (ymd: string | null) =>
  ymd ? new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) : "";
const num = (n: number) => n.toLocaleString("en-US");

const KIND_LABELS: Record<string, string> = { video: "Video", document: "Document", link: "Link" };

// Resources > Production: videos, documents and links from idea to posted,
// with where each one went (and its numbers), its captions and hashtags, and
// whether it's published in the Resource Center.
export async function ProductionSection({
  openVideo,
  postedOpen,
  youtubeNotice,
}: {
  openVideo?: string;
  postedOpen?: string;
  youtubeNotice?: string;
}) {
  const supabase = await createClient();
  const [{ data: videoRows }, { data: postRows }, { data: snippetRows }, { data: socialLeads }, { data: resourceRows }, { data: accounts }] =
    await Promise.all([
      supabase.from("social_videos").select("*").order("created_at", { ascending: false }),
      supabase.from("social_posts").select("*"),
      supabase.from("social_snippets").select("*").order("created_at", { ascending: false }),
      supabase.from("leads").select("id, social_post_id").not("social_post_id", "is", null),
      supabase.from("resource_items").select("id, category, body, client_account_id"),
      supabase.from("client_accounts").select("id, name").order("name"),
    ]);
  const videos: Video[] = videoRows ?? [];
  // Private S3 uploads get a short-lived link so staff can check them.
  const fileLinks = new Map(
    await Promise.all(
      videos
        .filter((v) => v.file_path && isS3Key(v.file_path))
        .map(async (v) => [v.id, await viewUrl(v.file_path!)] as const),
    ),
  );
  // The uploaded file of each item, to download (post kit) and to send to
  // YouTube. Older uploads in the public bucket use their public link.
  const fileName = (path: string) => decodeURIComponent(path.split("/").pop() ?? "file");
  const files = new Map(
    await Promise.all(
      videos
        .filter((v) => v.file_path)
        .map(async (v) => {
          const name = fileName(v.file_path!);
          if (isS3Key(v.file_path!)) {
            return [v.id, { url: fileLinks.get(v.id)!, download: await downloadUrl(v.file_path!, name), name }] as const;
          }
          const url = v.source_url ?? "";
          return [v.id, { url, download: url ? `${url}${url.includes("?") ? "&" : "?"}download=${encodeURIComponent(name)}` : "", name }] as const;
        }),
    ),
  );
  const [ytConnection, { data: fbSources }] = await Promise.all([
    youtubeConfigured() ? youtubeConnection() : Promise.resolve(null),
    supabase.from("idea_sources").select("url").order("created_at"),
  ]);
  const groupUrl = (fbSources ?? []).find((s) => isFacebook(s.url))?.url ?? null;
  const posts: Post[] = postRows ?? [];
  const snippets: Snippet[] = snippetRows ?? [];
  const resourceById = new Map((resourceRows ?? []).map((r) => [r.id, r]));
  const captionOptions = Array.from(
    new Set([
      ...videos.flatMap((v) => v.captions ?? []),
      ...snippets.filter((sn) => sn.kind === "caption").map((sn) => sn.body.trim()),
    ]),
  ).filter(Boolean);
  // Calls to action: the services first, then any written by hand before.
  const origin = await siteOrigin();
  const ctaOptions = Array.from(
    new Set([
      `Book a $55 OTC Audit: ${origin}/audit`,
      `Get your new OTC account set up for you: ${origin}/new-setup`,
      `Get your existing OTC setup cleaned up: ${origin}/existing-setup`,
      ...videos.map((v) => v.cta ?? "").filter(Boolean),
    ]),
  );
  const hashtagOptions = Array.from(
    new Set([
      ...videos.flatMap((v) => v.hashtags ?? []),
      ...snippets
        .filter((sn) => sn.kind === "hashtags")
        .flatMap((sn) => sn.body.split(/[\s,]+/))
        .filter((t) => t.startsWith("#") && t.length > 1),
    ]),
  );
  const leadsByPost = new Map<string, number>();
  for (const l of socialLeads ?? []) {
    if (l.social_post_id) leadsByPost.set(l.social_post_id, (leadsByPost.get(l.social_post_id) ?? 0) + 1);
  }
  const postsByVideo = new Map<string, Post[]>();
  for (const p of posts) postsByVideo.set(p.video_id, [...(postsByVideo.get(p.video_id) ?? []), p]);
  const titleById = new Map(videos.map((v) => [v.id, v.title]));
  const topPosts = posts
    .filter((p) => p.posted_date && p.views > 0)
    .sort((a, b) => b.views - a.views)
    .slice(0, 3);

  // --- Items, by stage ---
  const groups: { label: string; statuses: VideoStatus[]; empty: string }[] = [
    { label: "Idea", statuses: ["idea"], empty: "No ideas yet. Add one above." },
    { label: "Planning", statuses: ["planning"], empty: "Nothing in planning." },
    { label: "Prepping", statuses: ["prepping"], empty: "Nothing in prep." },
    { label: "Finalizing", statuses: ["finalizing"], empty: "Nothing being finalized." },
  ];

  // One stage's fields in the expanded view; the item's current stage stands out.
  const stage = (v: Video, key: VideoStatus, blurb: string, fields: React.ReactNode) => {
    const n = VIDEO_STATUSES.indexOf(key) + 1;
    const here = v.status === key;
    return (
      // Only the current stage starts open; the others fold to their name
      // (their fields still save with the rest).
      <details open={here} className={`rounded-xl border bg-surface px-4 py-3 ${here ? "border-accent" : "border-border"}`}>
        <summary className="cursor-pointer text-[13px] font-bold text-ink">
          {n}. {STATUS_LABELS[key]}
          {here && <span className="ml-2 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent">Current</span>}
        </summary>
        <p className="mb-3 mt-2 text-xs text-ink-faint">{blurb}</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{fields}</div>
      </details>
    );
  };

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
    const published = v.resource_item_id ? resourceById.get(v.resource_item_id) : undefined;
    return (
      <div className="border-t border-border-soft bg-bg px-5 py-4">
        {/* Keyed by its last save, so after any change (here or under Posted)
            the fields show what's saved instead of what the page first had. */}
        <form key={v.updated_at} id={`video-form-${v.id}`} action={saveVideo} className="flex flex-col gap-3">
          <input type="hidden" name="id" value={v.id} />
          <input type="hidden" name="status_before" value={v.status} />
          <label className={`${labelClass} max-w-xs`}>
            Status
            <select name="status" defaultValue={v.status} className={inputClass}>
              {VIDEO_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABELS[s]}
                </option>
              ))}
            </select>
          </label>

          {stage(v, "idea", "What it is and when it goes out.", (
            <>
              <label className={labelClass}>
                Title
                <input name="title" required defaultValue={v.title} className={inputClass} />
              </label>
              <label className={labelClass}>
                Type
                <select name="kind" defaultValue={v.kind} className={inputClass}>
                  {Object.entries(KIND_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label className={labelClass}>
                Topic or series
                <input name="topic" defaultValue={v.topic ?? ""} className={inputClass} />
              </label>
              <label className={labelClass}>
                Posting date
                <input name="posting_date" type="date" defaultValue={v.posting_date ?? ""} className={inputClass} />
              </label>
              <label className={`${labelClass} sm:col-span-2`}>
                Notes
                <textarea name="notes" rows={2} defaultValue={v.notes ?? ""} className={inputClass} />
              </label>
            </>
          ))}

          {stage(v, "planning", "The hook, the script and the call to action.", (
            <>
              <label className={`${labelClass} sm:col-span-2`}>
                Hook (the first line)
                <input name="hook" defaultValue={v.hook ?? ""} className={inputClass} />
              </label>
              <label className={`${labelClass} sm:col-span-2`}>
                Script
                <textarea name="script" rows={8} defaultValue={v.script ?? ""} className={inputClass} />
              </label>
              <div className="sm:col-span-2">
                <PickList
                  name="cta"
                  label="Call to action"
                  options={ctaOptions}
                  selected={v.cta ? [v.cta] : []}
                  single
                  placeholder="Write your own call to action"
                />
              </div>
            </>
          ))}

          {stage(v, "prepping", "The file or link, and what goes with the post.", (
            <>
              <div className={`${labelClass} sm:col-span-2`}>
                {v.kind === "link" ? "Link" : v.kind === "document" ? "File or link" : "Video file or link"}
                <FileUpload url={v.source_url ?? ""} filePath={v.file_path ?? ""} viewLink={fileLinks.get(v.id)} accept={v.kind === "video" ? "video/*" : undefined} />
              </div>
              <PickList name="captions" label="Captions" options={captionOptions} selected={v.captions ?? []} />
              <PickList name="hashtags" label="Hashtags" options={hashtagOptions} selected={v.hashtags ?? []} hashtags />
            </>
          ))}

          {stage(v, "finalizing", "Whether clients see it in their Resource Center.", (
            <>
              <label className={labelClass}>
                Resource Center
                <select name="resource_category" defaultValue={published?.category ?? ""} className={inputClass}>
                  <option value="">Not published</option>
                  {RESOURCE_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className={labelClass}>
                Client (for Custom only)
                <select name="resource_client" defaultValue={published?.client_account_id ?? ""} className={inputClass}>
                  <option value="">Pick a client</option>
                  {(accounts ?? []).map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </label>
              <p className="text-xs font-normal text-ink-faint sm:col-span-2">
                Training, Replay or FAQ shows it to every client in their Resource Center right away. Custom shows it only to
                the client picked, under Your Videos.
              </p>
              <label className={`${labelClass} sm:col-span-2`}>
                Resource Center description (clients see this; for an FAQ, the answer)
                <textarea name="resource_body" rows={2} defaultValue={published?.body ?? ""} className={inputClass} />
              </label>
            </>
          ))}

        </form>

        {/* Posted has its own forms (one per platform), so it sits after the
            item's form; Save below still submits that form. */}
        <details
          open={v.status === "posted"}
          className={`mt-3 rounded-xl border bg-surface px-4 py-3 ${v.status === "posted" ? "border-accent" : "border-border"}`}
        >
          <summary className="cursor-pointer text-[13px] font-bold text-ink">
            5. {STATUS_LABELS.posted}
            {v.status === "posted" && (
              <span className="ml-2 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent">Current</span>
            )}
          </summary>
          <p className="mt-2 text-xs text-ink-faint">
            Where it goes: post it, then add one entry per platform with its posted date, and update the numbers whenever
            you check.
          </p>
        <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
          {v.kind === "video" && (
            <YouTubeUpload
              videoId={v.id}
              configured={youtubeConfigured()}
              channel={ytConnection ? (ytConnection.account_name ?? "Your channel") : null}
              connectHref={`/api/youtube/connect?back=${encodeURIComponent(`/dashboard/resources?view=production&video=${v.id}`)}`}
              file={files.get(v.id)?.url ? { url: files.get(v.id)!.url, name: files.get(v.id)!.name } : null}
              defaultTitle={v.title}
              defaultDescription={composePost(v.captions?.[0] ?? "", v.cta, v.hashtags ?? [])}
              hashtags={v.hashtags ?? []}
              defaultSchedule={v.posting_date && v.posting_date > new Date().toISOString().slice(0, 10) ? `${v.posting_date}T09:00` : ""}
              postedUrl={mine.find((p) => p.platform === "youtube")?.post_url ?? null}
            />
          )}
          <PostKit
            captions={v.captions ?? []}
            cta={v.cta}
            hashtags={v.hashtags ?? []}
            download={files.get(v.id)?.download ? { href: files.get(v.id)!.download, name: files.get(v.id)!.name } : null}
            groupUrl={groupUrl}
          />
        </div>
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
        </details>

        <div className="mt-4 flex items-center gap-2">
          <SaveButton formId={`video-form-${v.id}`} savedAt={v.updated_at} className={buttonClass} />
        </div>
        <form action={deleteVideo} className="mt-2">
          <input type="hidden" name="id" value={v.id} />
          <ConfirmSubmitButton
            confirmMessage={`Delete "${v.title}", its posts and any uploaded file? If it's published, it also comes out of the Resource Center. This cannot be undone.`}
            className="text-xs font-semibold text-danger"
          >
            Delete video
          </ConfirmSubmitButton>
        </form>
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
              href={open ? `/dashboard/resources?view=production` : `/dashboard/resources?view=production&video=${v.id}#v-${v.id}`}
              className="font-semibold text-ink hover:text-accent"
            >
              {v.title}
            </Link>
            <span className="ml-2 rounded-full bg-bg px-2 py-0.5 text-[11px] font-semibold text-ink-soft">{KIND_LABELS[v.kind] ?? v.kind}</span>
            {v.resource_item_id && resourceById.get(v.resource_item_id) && (
              <span className="ml-1.5 rounded-full bg-success-soft px-2 py-0.5 text-[11px] font-semibold text-success">
                Published:{" "}
                {RESOURCE_CATEGORIES.find((c) => c.value === resourceById.get(v.resource_item_id!)?.category)?.label}
              </span>
            )}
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
              confirmMessage={`Delete "${v.title}", its posts and any uploaded file? If it's published, it also comes out of the Resource Center. This cannot be undone.`}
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

  const notice =
    youtubeNotice === "connected"
      ? `YouTube is connected${ytConnection?.account_name ? ` (${ytConnection.account_name})` : ""}.`
      : youtubeNotice === "error"
        ? "Connecting YouTube didn't work. Try again, and check the Google keys and redirect link if it keeps failing."
        : youtubeNotice === "cancelled"
          ? "YouTube wasn't connected."
          : null;

  return (
    <div className="mt-6 flex flex-col gap-6">
      {notice && (
        <p
          className={`rounded-lg border px-4 py-2.5 text-sm font-semibold ${
            youtubeNotice === "connected" ? "border-success/40 bg-success-soft text-success" : "border-border bg-surface text-ink-soft"
          }`}
        >
          {notice}
        </p>
      )}
      <form action={addVideo} className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-surface p-4">
        <label className={`${labelClass} min-w-[220px] flex-1`}>
          New idea
          <input name="title" required placeholder="What's it about?" className={inputClass} />
        </label>
        <label className={labelClass}>
          Type
          <select name="kind" defaultValue="video" className={inputClass}>
            {Object.entries(KIND_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className={labelClass}>
          Posting date (optional)
          <input name="posting_date" type="date" className={inputClass} />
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
  );
}

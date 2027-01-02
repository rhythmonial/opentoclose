import { Fragment } from "react";
import { UrlDetails } from "@/components/UrlDetails";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { PLATFORMS, PLATFORM_LABELS } from "@/lib/socials";
import { ConfirmSubmitButton } from "@/components/ConfirmSubmitButton";
import { addLeadFromPost, deletePost, savePost } from "@/app/dashboard/socials/actions";

const cell = "w-full min-w-0 rounded-md border border-border bg-bg px-2 py-1 text-xs text-ink outline-none focus:border-accent";
const ROW_STATS = ["likes", "comments", "shares"] as const;
const MORE_STATS = ["views", "clicks"] as const;
const shortDate = (ymd: string | null) =>
  ymd ? new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }) : "";

// Published > Social Media Postings: one table per platform, a row per item
// with its numbers and leads. Clicking an item opens its planned date, views
// and clicks under the row (?post=<id>, so a reload keeps it open).
export async function PostsTables({ openPost, tab, open }: { openPost?: string; tab?: string; open?: boolean }) {
  const supabase = await createClient();
  const [{ data: posts }, { data: items }, { data: leads }] = await Promise.all([
    supabase.from("social_posts").select("*"),
    supabase.from("social_videos").select("id, title"),
    supabase.from("leads").select("id, name, social_post_id").not("social_post_id", "is", null).order("created_at"),
  ]);
  const titleById = new Map((items ?? []).map((i) => [i.id, i.title]));
  const leadsByPost = new Map<string, { id: string; name: string }[]>();
  for (const l of leads ?? []) {
    if (!l.social_post_id) continue;
    leadsByPost.set(l.social_post_id, [...(leadsByPost.get(l.social_post_id) ?? []), { id: l.id, name: l.name }]);
  }
  const sorted = (posts ?? []).sort((a, b) =>
    (b.posted_date ?? b.planned_date ?? "").localeCompare(a.posted_date ?? a.planned_date ?? ""),
  );
  const base = `/dashboard/content?view=published${tab ? `&tab=${encodeURIComponent(tab)}` : ""}`;

  return (
    <UrlDetails param="posts" defaultOpen open={Boolean(open || openPost)} className="mt-6 scroll-mt-4 rounded-xl border border-border bg-surface p-4">
      <summary id="posts" className="cursor-pointer font-display text-lg font-bold text-ink">Social Media Postings</summary>
      <p className="mt-1 text-sm text-ink-soft">
        Everything from Production that&rsquo;s posted or planned, by platform. Click an item for its planned date, views
        and clicks. Update the numbers whenever you check, then Save the row.
      </p>
      <div className="mt-4 flex flex-col gap-6">
        {PLATFORMS.map((platform) => {
          const list = sorted.filter((p) => p.platform === platform);
          return (
            <div key={platform}>
              <h3 className="text-sm font-bold text-ink">
                {PLATFORM_LABELS[platform]} <span className="font-normal text-ink-faint">({list.length})</span>
              </h3>
              {list.length === 0 ? (
                <p className="mt-2 rounded-xl border border-border bg-surface px-4 py-3 text-sm text-ink-faint">Nothing yet.</p>
              ) : (
                <div className="mt-2 rounded-xl border border-border bg-surface">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-border bg-bg text-[11px] uppercase tracking-wide text-ink-faint">
                      <tr>
                        <th className="px-3 py-2 font-semibold">Item</th>
                        <th className="px-2 py-2 font-semibold">Posted</th>
                        {ROW_STATS.map((k) => (
                          <th key={k} className="w-[80px] px-2 py-2 font-semibold">
                            {k}
                          </th>
                        ))}
                        <th className="px-2 py-2 font-semibold">Leads</th>
                        <th className="w-8 px-2 py-2">
                          <span className="sr-only">Link</span>
                        </th>
                        <th className="px-3 py-2" />
                      </tr>
                    </thead>
                    <tbody>
                      {list.map((p) => {
                        const form = `post-${p.id}`;
                        const open = openPost === p.id;
                        return (
                          <Fragment key={p.id}>
                            <tr id={`post-${p.id}`} className={`scroll-mt-4 align-middle ${open ? "" : "border-b border-border-soft last:border-b-0"}`}>
                              <td className="px-3 py-2">
                                <Link
                                  href={open ? `${base}#posts` : `${base}&post=${p.id}#post-${p.id}`}
                                  scroll={false}
                                  aria-expanded={open}
                                  className="flex items-center gap-1.5 text-sm font-semibold text-ink hover:text-accent"
                                >
                                  <span className={`text-[10px] text-ink-faint transition-transform ${open ? "rotate-90" : ""}`}>&#9654;</span>
                                  <span className="min-w-0 break-words">{titleById.get(p.video_id) ?? "Untitled"}</span>
                                </Link>
                              </td>
                              <td className="whitespace-nowrap px-2 py-2 text-ink-soft">
                                {p.posted_date ? shortDate(p.posted_date) : <span className="text-ink-faint">Not yet</span>}
                              </td>
                              {ROW_STATS.map((k) => (
                                <td key={k} className="px-2 py-2">
                                  <input form={form} name={k} type="number" min={0} defaultValue={p[k]} aria-label={k} className={cell} />
                                </td>
                              ))}
                              <td className="px-2 py-2">
                                <details className="relative">
                                  <summary className="cursor-pointer whitespace-nowrap font-semibold text-ink-soft">
                                    {(leadsByPost.get(p.id) ?? []).length} <span className="text-accent">+</span>
                                  </summary>
                                  <form
                                    action={addLeadFromPost}
                                    className="absolute right-0 z-10 mt-1 flex w-60 flex-col gap-2 rounded-lg border border-border bg-surface p-3 shadow-lg"
                                  >
                                    <input type="hidden" name="post_id" value={p.id} />
                                    <span className="text-xs font-semibold text-ink">Add a lead from this post</span>
                                    <input name="name" required placeholder="Name" className={cell} />
                                    <input name="email" type="email" required placeholder="Email" className={cell} />
                                    <input name="phone" placeholder="Phone" className={cell} />
                                    <button type="submit" className="rounded-md bg-accent px-2 py-1 text-xs font-semibold text-white">
                                      Add lead
                                    </button>
                                    {(leadsByPost.get(p.id) ?? []).length > 0 && (
                                      <ul className="mt-1 flex flex-col gap-1 border-t border-border-soft pt-2">
                                        {(leadsByPost.get(p.id) ?? []).map((l) => (
                                          <li key={l.id}>
                                            <Link href={`/dashboard/contacts/leads#lead-${l.id}`} className="text-xs font-semibold text-accent hover:underline">
                                              {l.name}
                                            </Link>
                                          </li>
                                        ))}
                                      </ul>
                                    )}
                                  </form>
                                </details>
                              </td>
                              <td className="px-2 py-2">
                                {p.post_url ? (
                                  <a
                                    href={p.post_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title="Open the post"
                                    className="flex h-[26px] w-[26px] items-center justify-center rounded-md border border-border text-accent hover:border-accent"
                                  >
                                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                                      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                                      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                                    </svg>
                                    <span className="sr-only">Open the post</span>
                                  </a>
                                ) : (
                                  <span className="text-ink-faint" title="No link logged">&ndash;</span>
                                )}
                              </td>
                              <td className="whitespace-nowrap px-3 py-2 text-right">
                                <form id={form} action={savePost} className="inline">
                                  <input type="hidden" name="video_id" value={p.video_id} />
                                  <input type="hidden" name="platform" value={platform} />
                                  <input type="hidden" name="posted_date" value={p.posted_date ?? ""} />
                                  <input type="hidden" name="post_url" value={p.post_url ?? ""} />
                                  {!open && (
                                    <>
                                      <input type="hidden" name="planned_date" value={p.planned_date ?? ""} />
                                      {MORE_STATS.map((k) => (
                                        <input key={k} type="hidden" name={k} value={p[k]} />
                                      ))}
                                    </>
                                  )}
                                  <button type="submit" className="rounded-md bg-accent px-2.5 py-1 text-xs font-semibold text-white">
                                    Save
                                  </button>
                                </form>
                                <form action={deletePost} className="ml-2 inline">
                                  <input type="hidden" name="id" value={p.id} />
                                  <ConfirmSubmitButton
                                    confirmMessage={`Remove this ${PLATFORM_LABELS[platform]} entry? Its numbers go with it.`}
                                    className="text-xs font-semibold text-danger"
                                  >
                                    Remove
                                  </ConfirmSubmitButton>
                                </form>
                              </td>
                            </tr>
                            {open && (
                              <tr className="border-b border-border-soft bg-bg last:border-b-0">
                                <td colSpan={8} className="px-3 py-3">
                                  <div className="flex flex-wrap items-end gap-3 pl-4">
                                    <label className="flex flex-col gap-1 text-[11px] font-semibold uppercase tracking-wide text-ink-faint">
                                      Planned
                                      <input form={form} name="planned_date" type="date" defaultValue={p.planned_date ?? ""} className={`${cell} w-40`} />
                                    </label>
                                    {MORE_STATS.map((k) => (
                                      <label key={k} className="flex flex-col gap-1 text-[11px] font-semibold uppercase tracking-wide text-ink-faint">
                                        {k}
                                        <input form={form} name={k} type="number" min={0} defaultValue={p[k]} className={`${cell} w-24`} />
                                      </label>
                                    ))}
                                    <span className="pb-1 text-xs text-ink-faint">Save on the row above keeps these too.</span>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </UrlDetails>
  );
}

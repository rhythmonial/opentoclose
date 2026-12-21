import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { PLATFORMS, PLATFORM_LABELS } from "@/lib/socials";
import { ConfirmSubmitButton } from "@/components/ConfirmSubmitButton";
import { addLeadFromPost, deletePost, savePost } from "@/app/dashboard/socials/actions";

const cell = "w-full min-w-0 rounded-md border border-border bg-bg px-2 py-1 text-xs text-ink outline-none focus:border-accent";
const STATS = ["views", "likes", "comments", "shares", "clicks"] as const;

// Published > Where it's posted: one table per platform, a row per item, with
// its dates, link and numbers to update whenever you check, and its leads.
export async function PostsTables() {
  const supabase = await createClient();
  const [{ data: posts }, { data: items }, { data: leads }] = await Promise.all([
    supabase.from("social_posts").select("*"),
    supabase.from("social_videos").select("id, title"),
    supabase.from("leads").select("social_post_id").not("social_post_id", "is", null),
  ]);
  const titleById = new Map((items ?? []).map((i) => [i.id, i.title]));
  const leadCount = new Map<string, number>();
  for (const l of leads ?? []) if (l.social_post_id) leadCount.set(l.social_post_id, (leadCount.get(l.social_post_id) ?? 0) + 1);
  const sorted = (posts ?? []).sort((a, b) =>
    (b.posted_date ?? b.planned_date ?? "").localeCompare(a.posted_date ?? a.planned_date ?? ""),
  );

  return (
    <section id="posts" className="mt-12 scroll-mt-4">
      <h2 className="font-display text-lg font-bold text-ink">Where it&rsquo;s posted</h2>
      <p className="mt-1 text-sm text-ink-soft">
        Everything from Production that&rsquo;s posted or planned, by platform. Update the numbers whenever you check, then
        Save the row.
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
                <div className="mt-2 overflow-x-auto rounded-xl border border-border bg-surface">
                  <table className="w-full min-w-[980px] text-left text-xs">
                    <thead className="border-b border-border bg-bg text-[11px] uppercase tracking-wide text-ink-faint">
                      <tr>
                        <th className="px-3 py-2 font-semibold">Item</th>
                        <th className="px-2 py-2 font-semibold">Planned</th>
                        <th className="px-2 py-2 font-semibold">Posted</th>
                        <th className="px-2 py-2 font-semibold">Link</th>
                        {STATS.map((k) => (
                          <th key={k} className="w-[70px] px-2 py-2 font-semibold">
                            {k}
                          </th>
                        ))}
                        <th className="px-2 py-2 font-semibold">Leads</th>
                        <th className="px-3 py-2" />
                      </tr>
                    </thead>
                    <tbody>
                      {list.map((p) => {
                        const form = `post-${p.id}`;
                        return (
                          <tr key={p.id} className="border-b border-border-soft align-middle last:border-b-0">
                            <td className="max-w-[220px] px-3 py-2">
                              <Link
                                href={`/dashboard/resources?view=production&video=${p.video_id}#v-${p.video_id}`}
                                className="block truncate text-sm font-semibold text-ink hover:text-accent"
                              >
                                {titleById.get(p.video_id) ?? "Untitled"}
                              </Link>
                            </td>
                            <td className="px-2 py-2">
                              <input form={form} name="planned_date" type="date" defaultValue={p.planned_date ?? ""} className={cell} />
                            </td>
                            <td className="px-2 py-2">
                              <input form={form} name="posted_date" type="date" defaultValue={p.posted_date ?? ""} className={cell} />
                            </td>
                            <td className="min-w-[180px] px-2 py-2">
                              <div className="flex items-center gap-1.5">
                                <input form={form} name="post_url" type="url" defaultValue={p.post_url ?? ""} placeholder="https://" className={cell} />
                                {p.post_url && (
                                  <a href={p.post_url} target="_blank" rel="noopener noreferrer" title="Open the post" className="shrink-0 text-accent">
                                    &#8599;
                                  </a>
                                )}
                              </div>
                            </td>
                            {STATS.map((k) => (
                              <td key={k} className="px-2 py-2">
                                <input form={form} name={k} type="number" min={0} defaultValue={p[k]} className={cell} />
                              </td>
                            ))}
                            <td className="px-2 py-2">
                              <details className="relative">
                                <summary className="cursor-pointer whitespace-nowrap font-semibold text-ink-soft">
                                  {leadCount.get(p.id) ?? 0} <span className="text-accent">+</span>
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
                                </form>
                              </details>
                            </td>
                            <td className="whitespace-nowrap px-3 py-2">
                              <form id={form} action={savePost} className="inline">
                                <input type="hidden" name="video_id" value={p.video_id} />
                                <input type="hidden" name="platform" value={platform} />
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
    </section>
  );
}

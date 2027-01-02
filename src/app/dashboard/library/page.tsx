import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import ReactMarkdown from "react-markdown";
import { createClient } from "@/lib/supabase/server";
import { viewUrl } from "@/lib/s3";
import { RESOURCE_CATEGORIES, type ResourceCategory } from "@/lib/resourceCategories";

export const metadata: Metadata = { title: "Library | OTC Setup with Josie" };

const markdown = `text-sm leading-relaxed text-ink-soft [&_p]:mt-1.5 [&_strong]:font-bold [&_strong]:text-ink [&_em]:italic
  [&_a]:font-semibold [&_a]:text-accent [&_a]:underline [&_ul]:mt-1.5 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:mt-1.5 [&_ol]:list-decimal [&_ol]:pl-5`;

// Content > Library: the Resource Center the way clients see it, a tab
// each for Training, Replays, FAQs and Custom (personal videos) (?tab=).
// Nothing is added here: everything comes from Production > Creation.
// Old Library links (?view=) go to Production.
export default async function LibraryPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  if (params.view) {
    const keep = Object.entries(params).filter((e): e is [string, string] => typeof e[1] === "string");
    redirect(`/dashboard/content?${new URLSearchParams(keep).toString()}`);
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (profile?.role !== "dev") redirect("/dashboard");
  const tab: ResourceCategory = RESOURCE_CATEGORIES.find((c) => c.value === params.tab)?.value ?? "training";

  const [{ data: items }, { data: videos }] = await Promise.all([
    supabase.from("resource_items").select("*").eq("category", tab).order("sort_order"),
    supabase.from("social_videos").select("id, resource_item_id").not("resource_item_id", "is", null),
  ]);
  const videoOf = new Map((videos ?? []).map((v) => [v.resource_item_id!, v.id]));
  const links = new Map(
    await Promise.all((items ?? []).filter((i) => i.file_key).map(async (i) => [i.id, await viewUrl(i.file_key!)] as const)),
  );
  const edit = (id: string) => {
    const vid = videoOf.get(id);
    return vid ? (
      <Link href={`/dashboard/content?view=tracker&video=${vid}#v-${vid}`} className="text-xs font-semibold text-accent hover:underline">
        Edit in Creation
      </Link>
    ) : null;
  };

  return (
    <main className="px-4 py-7 sm:px-6 sm:py-9 lg:px-12">
      <h1 className="font-display text-2xl font-bold text-ink sm:text-[28px]">Library</h1>
      <p className="mt-1 text-sm text-ink-soft">What clients see in their Resource Center. Add and change things in Production &rsaquo; Creation.</p>
      <nav className="mt-5 flex gap-6 border-b border-border">
        {RESOURCE_CATEGORIES.map((c) => (
          <Link
            key={c.value}
            href={`/dashboard/library?tab=${c.value}`}
            className={`border-b-2 px-1 pb-2 text-sm font-semibold ${
              tab === c.value ? "border-accent text-accent" : "border-transparent text-ink-soft hover:text-ink"
            }`}
          >
            {c.label}
          </Link>
        ))}
      </nav>

      {(items ?? []).length === 0 && <p className="mt-6 text-sm text-ink-faint">Nothing here yet.</p>}

      {tab === "faq" ? (
        <div className="mt-6 flex max-w-3xl flex-col gap-3">
          {(items ?? []).map((i) => (
            <details key={i.id} className="rounded-xl border border-border bg-surface p-5">
              <summary className="cursor-pointer text-[15px] font-bold text-ink">{i.title}</summary>
              {i.body && (
                <div className={`mt-3 ${markdown}`}>
                  <ReactMarkdown>{i.body}</ReactMarkdown>
                </div>
              )}
              <div className="mt-3 flex items-center gap-4">
                {i.url && (
                  <a href={i.url} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-accent">
                    Learn more &rarr;
                  </a>
                )}
                {edit(i.id)}
              </div>
            </details>
          ))}
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {(items ?? []).map((i) => {
            const link = links.get(i.id) ?? i.url;
            return (
              <article key={i.id} className="flex flex-col overflow-hidden rounded-xl border border-border bg-surface">
                <a
                  href={link ?? undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="relative flex aspect-video items-center justify-center bg-navy/5"
                >
                  {i.thumbnail_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={i.thumbnail_url} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <span className="font-display text-sm font-bold text-navy/40">{i.title}</span>
                  )}
                  {link && (
                    <span className="absolute flex h-11 w-11 items-center justify-center rounded-full bg-navy/80 text-white">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                        <path d="M8 5v14l11-7z" />
                      </svg>
                    </span>
                  )}
                </a>
                <div className="flex flex-1 flex-col p-4">
                  <h2 className="text-[15px] font-bold text-ink">{i.title}</h2>
                  {i.body && (
                    <div className={`mt-1 line-clamp-3 ${markdown}`}>
                      <ReactMarkdown>{i.body}</ReactMarkdown>
                    </div>
                  )}
                  <div className="mt-auto flex items-center justify-between gap-2 pt-3">
                    {tab === "custom" ? (
                      <span className="truncate text-xs text-ink-faint" title={i.viewer_emails.join(", ")}>
                        For {i.viewer_emails.join(", ") || "no one yet"}
                      </span>
                    ) : (
                      <span />
                    )}
                    {edit(i.id)}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}

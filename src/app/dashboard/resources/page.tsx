import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { PLATFORM_LABELS, type Platform } from "@/lib/socials";
import { ResourcesSection } from "./ResourcesSection";
import { ProductionSection } from "./ProductionSection";
import { SourcesSection } from "./SourcesSection";

export const metadata: Metadata = { title: "Resources | OTC Setup with Josie" };

const shortDate = (ymd: string | null) =>
  ymd ? new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }) : "";

// Content > Resources: Production (videos, documents and links from idea to
// posted), Published (the Resource Center editor, plus what's gone out on
// YouTube and Facebook) and Sources (places to get ideas from). The tab is in
// the address (?view=).
export default async function ResourcesEditorPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; tab?: string; video?: string; posted?: string } & Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const { view: viewParam, tab, video, posted } = params;
  // Old links to a Resource Center tab (?tab=faq) open Published.
  const view =
    viewParam === "published" || (!viewParam && tab)
      ? "published"
      : viewParam === "sources"
        ? "sources"
        : "production";
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (profile?.role !== "dev") redirect("/dashboard");
  // Ideas found since the Sources tab was last opened.
  const { count: newIdeas } =
    view === "sources"
      ? { count: 0 }
      : await supabase
          .from("idea_source_entries")
          .select("entry_key", { count: "exact", head: true })
          .eq("is_new", true)
          .is("dismissed_at", null);

  const tabLink = (key: "production" | "published" | "sources", label: string, badge = 0) => (
    <Link
      href={`/dashboard/resources?view=${key}`}
      className={`flex items-center gap-1.5 border-b-2 px-1 pb-2 text-sm font-semibold ${
        view === key ? "border-accent text-accent" : "border-transparent text-ink-soft hover:text-ink"
      }`}
    >
      {label}
      {badge > 0 && (
        <span
          title={`${badge} new idea${badge === 1 ? "" : "s"}`}
          className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-danger px-1 font-caption text-[10px] font-bold text-white"
        >
          {badge}
        </span>
      )}
    </Link>
  );

  return (
    <main className="px-4 py-7 sm:px-6 sm:py-9 lg:px-12">
      <h1 className="font-display text-2xl font-bold text-ink sm:text-[28px]">Resources</h1>
      <nav className="mt-5 flex gap-6 border-b border-border">
        {tabLink("production", "Production")}
        {tabLink("published", "Published")}
        {tabLink("sources", "Sources", newIdeas ?? 0)}
      </nav>
      {view === "production" ? (
        <ProductionSection openVideo={video} postedOpen={posted} youtubeNotice={params.youtube} />
      ) : view === "sources" ? (
        <SourcesSection openSources={Object.keys(params).filter((k) => (k.startsWith("source-") || k.startsWith("edit-")) && params[k] === "open")} />
      ) : (
        <div className="mt-6">
          <ResourcesSection tab={tab} />
          <SocialPostsList />
        </div>
      )}
    </main>
  );
}

// Everything that's gone out (or is planned) on YouTube and Facebook,
// grouped by platform.
async function SocialPostsList() {
  const supabase = await createClient();
  const [{ data: posts }, { data: items }] = await Promise.all([
    supabase
      .from("social_posts")
      .select("id, video_id, platform, planned_date, posted_date, post_url, views")
      .in("platform", ["youtube", "facebook"]),
    supabase.from("social_videos").select("id, title, kind"),
  ]);
  const byId = new Map((items ?? []).map((i) => [i.id, i]));
  const sorted = (posts ?? []).sort((a, b) =>
    (b.posted_date ?? b.planned_date ?? "").localeCompare(a.posted_date ?? a.planned_date ?? ""),
  );

  return (
    <section className="mt-12">
      <h2 className="font-display text-lg font-bold text-ink">On YouTube and Facebook</h2>
      <p className="mt-1 text-sm text-ink-soft">
        Everything from Production that&rsquo;s posted or planned there. Click one to open it in Production.
      </p>
      <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-2">
        {(["youtube", "facebook"] as Platform[]).map((platform) => {
          const list = sorted.filter((p) => p.platform === platform);
          return (
            <div key={platform} className="overflow-hidden rounded-xl border border-border bg-surface">
              <h3 className="border-b border-border bg-bg px-4 py-2.5 text-xs font-bold uppercase tracking-wide text-ink-faint">
                {PLATFORM_LABELS[platform]} ({list.length})
              </h3>
              {list.length === 0 ? (
                <p className="px-4 py-5 text-sm text-ink-faint">Nothing yet.</p>
              ) : (
                <ul>
                  {list.map((p) => {
                    const item = byId.get(p.video_id);
                    return (
                      <li
                        key={p.id}
                        className="flex flex-wrap items-center justify-between gap-2 border-b border-border-soft px-4 py-2.5 last:border-b-0"
                      >
                        <div className="min-w-0">
                          <Link
                            href={`/dashboard/resources?view=production&video=${p.video_id}#v-${p.video_id}`}
                            className="block truncate text-sm font-semibold text-ink hover:text-accent"
                          >
                            {item?.title ?? "Untitled"}
                          </Link>
                          <span className="text-xs text-ink-faint">
                            {p.posted_date ? `Posted ${shortDate(p.posted_date)}` : `Planned ${shortDate(p.planned_date)}`}
                            {p.posted_date && ` \u00b7 ${p.views.toLocaleString("en-US")} views`}
                          </span>
                        </div>
                        {p.post_url && (
                          <a
                            href={p.post_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="shrink-0 text-xs font-semibold text-accent"
                          >
                            Open post &#8599;
                          </a>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

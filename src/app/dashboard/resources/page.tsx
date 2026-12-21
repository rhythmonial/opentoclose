import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ResourcesSection } from "./ResourcesSection";
import { ProductionSection } from "./ProductionSection";
import { SourcesSection } from "./SourcesSection";
import { PostsTables } from "./PostsTables";

export const metadata: Metadata = { title: "Resources | OTC Setup with Josie" };

// Content > Resources: Production (videos, documents and links from idea to
// posted), Published (the Resource Center editor, plus a table per platform of
// what's gone out) and Sources (places to get ideas from). The tab is in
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
          <PostsTables openPost={params.post} tab={tab} />
        </div>
      )}
    </main>
  );
}

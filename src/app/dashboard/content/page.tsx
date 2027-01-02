import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { SourcesSection } from "../resources/SourcesSection";
import { PostsTables } from "../resources/PostsTables";
import { PublishedResources } from "../resources/PublishedResources";
import { ProductionSection } from "../resources/ProductionSection";

export const metadata: Metadata = { title: "Production | OTC Setup with Josie" };

// Content > Production: Published (a table per platform of what's gone
// out), Creation (the tracker) and Sources (places to get ideas from). The tab
// is in the address (?view=). The Resource Center is Content > Library.
export default async function ProductionPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; tab?: string } & Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const view = params.view === "sources" ? "sources" : params.view === "tracker" ? "tracker" : "published";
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

  return (
    <main className="px-4 py-7 sm:px-6 sm:py-9 lg:px-12">
      <h1 className="font-display text-2xl font-bold text-ink sm:text-[28px]">Production</h1>
      <nav className="mt-5 flex gap-6 border-b border-border">
        <PageTab href="/dashboard/content?view=published" active={view === "published"} label="Published" />
        <PageTab href="/dashboard/content?view=tracker" active={view === "tracker"} label="Creation" />
        <PageTab href="/dashboard/content?view=sources" active={view === "sources"} label="Sources" badge={newIdeas ?? 0} />
      </nav>
      {view === "tracker" ? (
        <ProductionSection openVideo={params.video} postedOpen={params.posted} youtubeNotice={params.youtube} />
      ) : view === "sources" ? (
        <SourcesSection openSources={Object.keys(params).filter((k) => (k.startsWith("source-") || k.startsWith("edit-")) && params[k] === "open")} />
      ) : (
        <div className="mt-6">
          <PublishedResources open={params.rc !== "closed"} />
          <PostsTables openPost={params.post} open={params.posts !== "closed"} />
        </div>
      )}
    </main>
  );
}

function PageTab({ href, active, label, badge = 0 }: { href: string; active: boolean; label: string; badge?: number }) {
  return (
    <Link
      href={href}
      className={`flex items-center gap-1.5 border-b-2 px-1 pb-2 text-sm font-semibold ${
        active ? "border-accent text-accent" : "border-transparent text-ink-soft hover:text-ink"
      }`}
    >
      {label}
      {badge > 0 && (
        <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-danger px-1 font-caption text-[10px] font-bold text-white">
          {badge}
        </span>
      )}
    </Link>
  );
}

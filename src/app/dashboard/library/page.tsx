import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ResourcesSection } from "../resources/ResourcesSection";

export const metadata: Metadata = { title: "Library | OTC Setup with Josie" };

const TABS = [
  ["training", "Training"],
  ["replay", "Replays"],
  ["faq", "FAQs"],
] as const;

// Content > Library: what clients see in their Resource Center, a tab each
// for training, replays and FAQs (?tab=). Old Library links (?view=) go to
// Content > Production.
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
  const tab = TABS.find(([key]) => key === params.tab)?.[0] ?? "training";

  return (
    <main className="px-4 py-7 sm:px-6 sm:py-9 lg:px-12">
      <h1 className="font-display text-2xl font-bold text-ink sm:text-[28px]">Library</h1>
      <nav className="mt-5 flex gap-6 border-b border-border">
        {TABS.map(([key, label]) => (
          <Link
            key={key}
            href={`/dashboard/library?tab=${key}`}
            className={`border-b-2 px-1 pb-2 text-sm font-semibold ${
              tab === key ? "border-accent text-accent" : "border-transparent text-ink-soft hover:text-ink"
            }`}
          >
            {label}
          </Link>
        ))}
      </nav>
      <div className="mt-4 max-w-4xl">
        <ResourcesSection tab={tab} />
      </div>
    </main>
  );
}

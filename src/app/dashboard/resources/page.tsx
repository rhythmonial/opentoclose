import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ResourcesSection } from "./ResourcesSection";

export const metadata: Metadata = { title: "Resources | OTC Setup with Josie" };

// Content > Resources: the Resource Center editor (training videos,
// replays, FAQs).
export default async function ResourcesEditorPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const { tab } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (profile?.role !== "dev") redirect("/dashboard");

  return (
    <main className="px-4 py-7 sm:px-6 sm:py-9 lg:px-12">
      <h1 className="font-display text-2xl font-bold text-ink sm:text-[28px]">Resources</h1>
      <div className="mt-6">
        <ResourcesSection tab={tab} />
      </div>
    </main>
  );
}

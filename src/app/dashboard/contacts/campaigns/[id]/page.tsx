import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { sesConfigured } from "@/lib/ses";
import { ContactsTabs } from "../../ContactsTabs";
import { CampaignEditor } from "./CampaignEditor";

export const metadata: Metadata = { title: "Campaign | OTC Setup with Josie" };

export default async function CampaignPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (profile?.role !== "dev") redirect("/dashboard");

  const { data: campaign } = await supabase.from("email_campaigns").select("*").eq("id", id).maybeSingle();
  if (!campaign) notFound();

  // Tags to choose from (with how many subscribed leads have each), and a
  // lead to preview the merge fields with.
  const tagCounts = new Map<string, number>();
  const stageCounts: Record<string, number> = {};
  let sample: { email: string; first_name: string | null; last_name: string | null; company: string | null } | null = null;
  for (let from = 0; ; from += 1000) {
    const { data } = await supabase
      .from("email_contacts")
      .select("email, first_name, last_name, company, tags, sources, imports, stage")
      .is("unsubscribed_at", null)
      .is("bounced_at", null)
      .is("complained_at", null)
      .order("created_at")
      .range(from, from + 999);
    for (const c of data ?? []) {
      for (const t of [...c.tags, ...c.sources.map((x) => `source:${x}`), ...c.imports.map((x) => `import:${x}`)])
        tagCounts.set(t, (tagCounts.get(t) ?? 0) + 1);
      stageCounts[c.stage] = (stageCounts[c.stage] ?? 0) + 1;
      if (!sample && c.first_name) sample = c;
    }
    if (!data || data.length < 1000) break;
  }

  // Where each send stands.
  const stats: Record<string, number> = {};
  if (campaign.status !== "draft") {
    for (const s of ["queued", "sent", "delivered", "bounced", "complained", "failed", "skipped"]) {
      const { count } = await supabase
        .from("email_sends")
        .select("id", { count: "exact", head: true })
        .eq("campaign_id", id)
        .eq("status", s);
      stats[s] = count ?? 0;
    }
    for (const col of ["opened_at", "clicked_at"] as const) {
      const { count } = await supabase
        .from("email_sends")
        .select("id", { count: "exact", head: true })
        .eq("campaign_id", id)
        .not(col, "is", null);
      stats[col] = count ?? 0;
    }
  }

  return (
    <main className="mx-auto w-full max-w-7xl px-4 py-8">
      <h1 className="font-display text-2xl font-bold text-navy">Contacts</h1>
      <ContactsTabs active="campaigns" />
      <CampaignEditor
        campaign={campaign}
        tagOptions={[...tagCounts.entries()].sort((a, b) => a[0].localeCompare(b[0]))}
        stageCounts={stageCounts}
        sample={sample ?? { email: "pam@example.com", first_name: "Pam", last_name: "Smith", company: "Smith Team" }}
        stats={stats}
        canSend={sesConfigured()}
      />
    </main>
  );
}

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/supabase/types";
import { ContactsList } from "./ContactsList";
import type { ContactSend } from "@/lib/contactDelivery";
import { ContactsTabs } from "./ContactsTabs";

export const metadata: Metadata = { title: "Contacts | OTC Setup with Josie" };

// Contacts: everyone on Josie's list (site sign-ups, audit requests and
// imports), with their stage, tags and subscription status.
export default async function LeadsPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    tag?: string;
    status?: string;
    stage?: string;
    source?: string;
    campaign?: string;
    delivery?: string;
    activity?: string;
  }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (profile?.role !== "dev") redirect("/dashboard");

  // All of them, a thousand at a time (the most one request returns).
  const contacts: Tables<"email_contacts">[] = [];
  for (let from = 0; ; from += 1000) {
    const { data } = await supabase
      .from("email_contacts")
      .select("*")
      .order("created_at", { ascending: false })
      .range(from, from + 999);
    contacts.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  const { data: links } = await supabase.from("email_contact_links").select("a, b, kind");
  // Campaigns sent, and each contact's sends (for Delivery and Activity).
  const { data: campaigns } = await supabase
    .from("email_campaigns")
    .select("id, name, started_at")
    .not("started_at", "is", null)
    .order("started_at", { ascending: false });
  const sends: ContactSend[] = [];
  for (let from = 0; ; from += 1000) {
    const { data } = await supabase
      .from("email_sends")
      .select("contact_id, campaign_id, status, sent_at, opened_at, clicked_at, open_count, click_count")
      .not("contact_id", "is", null)
      .order("created_at", { ascending: false })
      .range(from, from + 999);
    sends.push(...((data ?? []) as ContactSend[]));
    if (!data || data.length < 1000) break;
  }
  const sp = await searchParams;

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8">
      <h1 className="font-display text-2xl font-bold text-navy">Contacts</h1>
      <ContactsTabs active="contacts" />
      <p className="mt-4 text-sm text-ink-soft">
        Everyone on your list: subscribers, leads, clients and past clients.
      </p>
      <ContactsList
        contacts={contacts}
        links={links ?? []}
        campaigns={campaigns ?? []}
        sends={sends}
        initial={{
          q: sp.q ?? "",
          tag: sp.tag ?? "",
          status: sp.status ?? "",
          stage: sp.stage ?? "",
          source: sp.source ?? "",
          campaign: sp.campaign ?? "",
          delivery: sp.delivery ?? "",
          activity: sp.activity ?? "",
        }}
      />
    </main>
  );
}

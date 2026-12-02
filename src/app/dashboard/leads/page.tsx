import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/supabase/types";
import { LeadsList } from "./LeadsList";
import { LeadsTabs } from "./LeadsTabs";

export const metadata: Metadata = { title: "Leads | OTC Setup with Josie" };

// The email list: everyone Josie can send campaigns to (site leads, audit
// requests and imports), with tags and subscription status.
export default async function LeadsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; tag?: string; status?: string }>;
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
  const sp = await searchParams;

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8">
      <h1 className="font-display text-2xl font-bold text-navy">Leads</h1>
      <LeadsTabs active="leads" />
      <p className="mt-4 text-sm text-ink-soft">
        Everyone you can email: site sign-ups, audit requests and the lists you import.
      </p>
      <LeadsList contacts={contacts} initial={{ q: sp.q ?? "", tag: sp.tag ?? "", status: sp.status ?? "" }} />
    </main>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ContactsTabs } from "../../../ContactsTabs";
import { createCampaignForOpeners } from "../../actions";

export const metadata: Metadata = { title: "Opens | OTC Setup with Josie" };

// Who opened a campaign, with a button to start a new campaign for them.
export default async function CampaignOpensPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (profile?.role !== "dev") redirect("/dashboard");

  const { data: campaign } = await supabase.from("email_campaigns").select("id, name").eq("id", id).maybeSingle();
  if (!campaign) notFound();

  const opens: {
    contact_id: string | null;
    email: string;
    opened_at: string | null;
    open_count: number;
    click_count: number;
  }[] = [];
  for (let from = 0; ; from += 1000) {
    const { data } = await supabase
      .from("email_sends")
      .select("contact_id, email, opened_at, open_count, click_count")
      .eq("campaign_id", id)
      .not("opened_at", "is", null)
      .order("opened_at", { ascending: false })
      .range(from, from + 999);
    opens.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }

  // Names, for the ones who are on the list.
  const names = new Map<string, string>();
  const contactIds = opens.map((o) => o.contact_id).filter((x): x is string => Boolean(x));
  for (let i = 0; i < contactIds.length; i += 150) {
    const { data } = await supabase
      .from("email_contacts")
      .select("id, first_name, last_name")
      .in("id", contactIds.slice(i, i + 150));
    for (const c of data ?? []) names.set(c.id, [c.first_name, c.last_name].filter(Boolean).join(" "));
  }

  const when = (d: string | null) =>
    d
      ? new Date(d).toLocaleString("en-US", {
          timeZone: "America/New_York",
          month: "short",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
        })
      : "";

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8">
      <h1 className="font-display text-2xl font-bold text-navy">Contacts</h1>
      <ContactsTabs active="campaigns" />
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/dashboard/contacts/campaigns" className="text-xs font-semibold text-accent">
            &larr; Campaigns
          </Link>
          <h2 className="mt-1 font-display text-lg font-bold text-ink">
            Opened &ldquo;{campaign.name}&rdquo; ({opens.length})
          </h2>
        </div>
        {opens.length > 0 && (
          <form action={createCampaignForOpeners}>
            <input type="hidden" name="campaign_id" value={id} />
            <button type="submit" className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white">
              Create a campaign for these {opens.length}
            </button>
          </form>
        )}
      </div>
      <p className="mt-1 text-xs text-ink-faint">
        Some email apps open messages on their own, so a few of these may not have actually read it. The new campaign tags
        everyone here and goes to that tag; unsubscribed and bounced contacts are skipped when it sends.
      </p>
      <div className="mt-4 overflow-x-auto rounded-xl border border-border bg-surface">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border text-xs text-ink-faint">
            <tr>
              <th className="px-3 py-2 font-semibold">Name</th>
              <th className="px-3 py-2 font-semibold">Email</th>
              <th className="px-3 py-2 font-semibold">First opened</th>
              <th className="px-3 py-2 font-semibold">Opens</th>
              <th className="px-3 py-2 font-semibold">Clicks</th>
            </tr>
          </thead>
          <tbody>
            {opens.map((o, i) => (
              <tr key={`${o.email}-${i}`} className="border-b border-border-soft last:border-b-0">
                <td className="px-3 py-2 font-medium text-ink">{(o.contact_id && names.get(o.contact_id)) || "—"}</td>
                <td className="px-3 py-2 text-ink-soft">{o.email}</td>
                <td className="whitespace-nowrap px-3 py-2 text-xs text-ink-faint">{when(o.opened_at)}</td>
                <td className="px-3 py-2 text-ink">{o.open_count}</td>
                <td className="px-3 py-2 text-ink">{o.click_count}</td>
              </tr>
            ))}
            {opens.length === 0 && (
              <tr>
                <td colSpan={5} className="px-3 py-8 text-center text-sm text-ink-faint">
                  No opens yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </main>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { sesConfigured } from "@/lib/ses";
import { ContactsTabs } from "../ContactsTabs";
import { createCampaign } from "./actions";

export const metadata: Metadata = { title: "Campaigns | OTC Setup with Josie" };

const STATUS_STYLE: Record<string, string> = {
  draft: "bg-bg text-ink-soft",
  scheduled: "bg-accent-soft text-accent",
  sending: "bg-gold/20 text-navy",
  sent: "bg-success-soft text-success",
  canceled: "bg-danger/10 text-danger",
};

export default async function CampaignsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (profile?.role !== "dev") redirect("/dashboard");

  const { data: campaigns } = await supabase
    .from("email_campaigns")
    .select("id, name, subject, status, started_at, finished_at, updated_at")
    .order("created_at", { ascending: false });
  // How many each went to.
  const counts = new Map<string, number>();
  const opened = new Map<string, number>();
  await Promise.all(
    (campaigns ?? [])
      .filter((c) => c.status !== "draft")
      .map(async (c) => {
        const { count } = await supabase
          .from("email_sends")
          .select("id", { count: "exact", head: true })
          .eq("campaign_id", c.id)
          .in("status", ["sent", "delivered", "bounced", "complained"]);
        counts.set(c.id, count ?? 0);
        const { count: openCount } = await supabase
          .from("email_sends")
          .select("id", { count: "exact", head: true })
          .eq("campaign_id", c.id)
          .not("opened_at", "is", null);
        opened.set(c.id, openCount ?? 0);
      }),
  );
  const when = (d: string | null) =>
    d ? new Date(d).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }) : "";

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8">
      <h1 className="font-display text-2xl font-bold text-navy">Contacts</h1>
      <ContactsTabs active="campaigns" />
      {!sesConfigured() && (
        <p className="mt-4 rounded-lg border border-gold/50 bg-gold/10 px-3 py-2 text-sm text-navy">
          Amazon SES isn&rsquo;t connected yet, so campaigns can be written and previewed but not sent. Add the AWS_SES keys in Vercel to turn on sending.
        </p>
      )}
      <div className="mt-4 flex items-center justify-between">
        <p className="text-sm text-ink-soft">Write an email, pick who gets it by tag, send yourself a test, then send.</p>
        <form action={createCampaign}>
          <button type="submit" className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white">
            New campaign
          </button>
        </form>
      </div>
      <div className="mt-4 overflow-x-auto rounded-xl border border-border bg-surface">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border text-xs text-ink-faint">
            <tr>
              <th className="px-3 py-2 font-semibold">Campaign</th>
              <th className="px-3 py-2 font-semibold">Status</th>
              <th className="px-3 py-2 font-semibold">Sent to</th>
              <th className="px-3 py-2 font-semibold">Opens</th>
              <th className="px-3 py-2 font-semibold">Date</th>
            </tr>
          </thead>
          <tbody>
            {(campaigns ?? []).map((c) => (
              <tr key={c.id} className="border-b border-border-soft last:border-b-0 hover:bg-accent-soft/20">
                <td className="px-3 py-2">
                  <Link href={`/dashboard/contacts/campaigns/${c.id}`} className="font-medium text-ink hover:text-accent">
                    {c.name}
                  </Link>
                  {c.subject && <div className="text-xs text-ink-faint">{c.subject}</div>}
                </td>
                <td className="px-3 py-2">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${STATUS_STYLE[c.status] ?? ""}`}>{c.status}</span>
                </td>
                <td className="px-3 py-2 text-ink">{c.status === "draft" ? "" : (counts.get(c.id) ?? 0).toLocaleString()}</td>
                <td className="px-3 py-2">
                  {c.status === "draft" ? null : (opened.get(c.id) ?? 0) > 0 ? (
                    <Link
                      href={`/dashboard/contacts/campaigns/${c.id}/opens`}
                      className="font-semibold text-accent hover:underline"
                      title="See who opened it"
                    >
                      {(opened.get(c.id) ?? 0).toLocaleString()}
                    </Link>
                  ) : (
                    <span className="text-ink-faint">0</span>
                  )}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-xs text-ink-faint">
                  {c.status === "draft" ? `Edited ${when(c.updated_at)}` : when(c.finished_at ?? c.started_at)}
                </td>
              </tr>
            ))}
            {(campaigns ?? []).length === 0 && (
              <tr>
                <td colSpan={5} className="px-3 py-8 text-center text-sm text-ink-faint">
                  No campaigns yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </main>
  );
}

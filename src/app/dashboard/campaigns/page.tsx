import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { sesConfigured } from "@/lib/ses";
import { createCampaign } from "./actions";

export const metadata: Metadata = { title: "Campaigns | OTC Setup with Josie" };

const STATUS_STYLE: Record<string, string> = {
  draft: "bg-bg text-ink-soft",
  scheduled: "bg-accent-soft text-accent",
  sending: "bg-gold/20 text-navy",
  sent: "bg-success-soft text-success",
  canceled: "bg-danger/10 text-danger",
};

// Market > Campaigns: Management (write, test and send) and Tracking (how
// each sent campaign did). The tab is in the address (?view=).
export default async function CampaignsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const view = (await searchParams).view === "tracking" ? "tracking" : "management";
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (profile?.role !== "dev") redirect("/dashboard");

  if (view === "tracking") return <Tracking />;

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
      <h1 className="font-display text-2xl font-bold text-navy">Campaigns</h1>
      <CampaignTabs view="management" />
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
                  <Link href={`/dashboard/campaigns/${c.id}`} className="font-medium text-ink hover:text-accent">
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
                      href={`/dashboard/campaigns/${c.id}/opens`}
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

function CampaignTabs({ view }: { view: "management" | "tracking" }) {
  return (
    <nav className="mt-4 flex gap-6 border-b border-border">
      {(
        [
          ["management", "Management"],
          ["tracking", "Tracking"],
        ] as const
      ).map(([key, label]) => (
        <Link
          key={key}
          href={`/dashboard/campaigns?view=${key}`}
          className={`border-b-2 px-1 pb-2 text-sm font-semibold ${
            view === key ? "border-accent text-accent" : "border-transparent text-ink-soft hover:text-ink"
          }`}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}

type SendRow = { campaign_id: string; status: string; opened_at: string | null; clicked_at: string | null; bounced_at: string | null };

// How each sent campaign did: delivered, opened, clicked and bounced, with
// rates, and the totals across them.
async function Tracking() {
  const supabase = await createClient();
  const { data: campaigns } = await supabase
    .from("email_campaigns")
    .select("id, name, subject, status, started_at, finished_at")
    .neq("status", "draft")
    .order("started_at", { ascending: false, nullsFirst: false });
  const ids = (campaigns ?? []).map((c) => c.id);
  // Every send (in pages: the API returns at most 1,000 rows at a time).
  const sends: SendRow[] = [];
  for (let from = 0; ids.length > 0; from += 1000) {
    const { data } = await supabase
      .from("email_sends")
      .select("campaign_id, status, opened_at, clicked_at, bounced_at")
      .in("campaign_id", ids)
      .range(from, from + 999);
    sends.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  type Stats = { sent: number; bounced: number; complained: number; opened: number; clicked: number };
  const blank = (): Stats => ({ sent: 0, bounced: 0, complained: 0, opened: 0, clicked: 0 });
  const by = new Map<string, Stats>();
  const total = blank();
  for (const s of sends) {
    if (!["sent", "delivered", "bounced", "complained"].includes(s.status)) continue;
    const st = by.get(s.campaign_id) ?? blank();
    for (const t of [st, total]) {
      t.sent++;
      if (s.bounced_at || s.status === "bounced") t.bounced++;
      if (s.status === "complained") t.complained++;
      if (s.opened_at) t.opened++;
      if (s.clicked_at) t.clicked++;
    }
    by.set(s.campaign_id, st);
  }
  const pct = (n: number, of: number) => (of > 0 ? `${Math.round((n / of) * 1000) / 10}%` : "\u2014");
  const delivered = (t: Stats) => t.sent - t.bounced;
  const day = (d: string | null) =>
    d ? new Date(d).toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", year: "numeric" }) : "";
  const tile = (label: string, value: string, sub: string) => (
    <div className="rounded-xl border border-border bg-surface p-4">
      <div className="text-xs font-semibold text-ink-soft">{label}</div>
      <div className="mt-1 font-display text-2xl font-bold text-ink">{value}</div>
      <div className="mt-0.5 text-xs text-ink-faint">{sub}</div>
    </div>
  );

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8">
      <h1 className="font-display text-2xl font-bold text-navy">Campaigns</h1>
      <CampaignTabs view="tracking" />
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tile("Emails sent", total.sent.toLocaleString(), `${(campaigns ?? []).length} campaign${(campaigns ?? []).length === 1 ? "" : "s"}`)}
        {tile("Delivered", pct(delivered(total), total.sent), `${total.bounced.toLocaleString()} bounced`)}
        {tile("Opened", pct(total.opened, delivered(total)), `${total.opened.toLocaleString()} people`)}
        {tile("Clicked", pct(total.clicked, delivered(total)), `${total.clicked.toLocaleString()} people`)}
      </div>
      <div className="mt-5 overflow-x-auto rounded-xl border border-border bg-surface">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border text-xs text-ink-faint">
            <tr>
              <th className="px-3 py-2 font-semibold">Campaign</th>
              <th className="px-3 py-2 font-semibold">Sent</th>
              <th className="px-3 py-2 text-right font-semibold">Sent to</th>
              <th className="px-3 py-2 text-right font-semibold">Delivered</th>
              <th className="px-3 py-2 text-right font-semibold">Opened</th>
              <th className="px-3 py-2 text-right font-semibold">Clicked</th>
              <th className="px-3 py-2 text-right font-semibold">Bounced</th>
              <th className="px-3 py-2 text-right font-semibold">Complaints</th>
            </tr>
          </thead>
          <tbody>
            {(campaigns ?? []).map((c) => {
              const t = by.get(c.id) ?? blank();
              return (
                <tr key={c.id} className="border-b border-border-soft last:border-b-0">
                  <td className="px-3 py-2">
                    <Link href={`/dashboard/campaigns/${c.id}`} className="font-medium text-ink hover:text-accent">
                      {c.name}
                    </Link>
                    {c.status !== "sent" && <span className="ml-2 text-xs capitalize text-ink-faint">{c.status}</span>}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-xs text-ink-faint">{day(c.finished_at ?? c.started_at)}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-ink">{t.sent.toLocaleString()}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-ink">{pct(delivered(t), t.sent)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {t.opened > 0 ? (
                      <Link href={`/dashboard/campaigns/${c.id}/opens`} className="font-semibold text-accent hover:underline">
                        {pct(t.opened, delivered(t))} <span className="text-xs font-normal text-ink-faint">({t.opened})</span>
                      </Link>
                    ) : (
                      <span className="text-ink-faint">0</span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums text-ink">
                    {pct(t.clicked, delivered(t))} <span className="text-xs text-ink-faint">({t.clicked})</span>
                  </td>
                  <td className={`px-3 py-2 text-right tabular-nums ${t.bounced ? "text-danger" : "text-ink-faint"}`}>{t.bounced}</td>
                  <td className={`px-3 py-2 text-right tabular-nums ${t.complained ? "text-danger" : "text-ink-faint"}`}>{t.complained}</td>
                </tr>
              );
            })}
            {(campaigns ?? []).length === 0 && (
              <tr>
                <td colSpan={8} className="px-3 py-8 text-center text-sm text-ink-faint">
                  Nothing sent yet. Once a campaign goes out, how it did shows here.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-ink-faint">Opened and clicked count each person once, out of the emails delivered.</p>
    </main>
  );
}

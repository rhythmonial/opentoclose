import type { Metadata } from "next";
import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireStaffPage } from "@/lib/staff";
import { clientDirectory } from "@/lib/clientDirectory";
import { connectedEmails } from "@/lib/emailRecipients";
import type { DraftClient } from "./DraftEmail";
import { ValueDetails } from "@/components/ValueDetails";
import { DraftEmail } from "./DraftEmail";
import { addCannedEmail, deleteCannedEmail, updateCannedEmail } from "./actions";
import { CannedEditor, type LinkGroup } from "./CannedEditor";
import { sitePages } from "@/lib/sitePages";
import { MERGE_LINKS, siteUrl } from "@/lib/cannedFill";

export const metadata: Metadata = { title: "Emails | OTC Setup with Josie" };

const VIEWS = [
  ["drafting", "Drafting"],
  ["canned", "Canned responses"],
] as const;
// Sections in menu order; new ones you add go after these.
const ORDER = [
  "Audits",
  "New Setups",
  "Existing Setups",
  "Onboarding",
  "Intake Forms",
  "Events",
  "Support",
  "Offboarding",
  "Clients",
  "Payments",
  "Programs",
  "Other",
];
const SENT_NOTE: Record<string, string> = {
  client: "Sent automatically to clients. This is a copy to draft from; editing it doesn't change what the site sends.",
  you: "Sent automatically to you. A copy for reference; editing it doesn't change what the site sends.",
};

// HQ > Emails: Drafting (a canned response filled in for a client, sent from
// your email app) and Canned responses (every email the site uses, by
// section, to edit, plus your own). The tab and picks are in the address.
export default async function EmailsPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; template?: string; client?: string; person?: string; email?: string }>;
}) {
  await requireStaffPage();
  const sp = await searchParams;
  const view = sp.view === "canned" ? "canned" : "drafting";
  const db = createAdminClient();
  const { data: rows } = await db.from("canned_emails").select("*").order("sort_order").order("label");
  const emails = rows ?? [];
  const categories = [...ORDER.filter((c) => emails.some((e) => e.category === c)), ...new Set(emails.map((e) => e.category).filter((c) => !ORDER.includes(c)))];
  const sections = [...new Set([...categories, "Other"])];

  // Links to insert: the merge links, the client portal, open events'
  // pages, and every page of the site.
  let links: LinkGroup[] = [];
  if (view === "canned") {
    const [{ data: eventRows }, { data: eventDates }] = await Promise.all([
      db.from("events").select("slug, title, chosen_date_id, duration_minutes"),
      db.from("event_dates").select("id, starts_at"),
    ]);
    const nowMs = Date.parse(new Date().toISOString());
    const openEvents = (eventRows ?? []).filter((e) => {
      const at = (eventDates ?? []).find((d) => d.id === e.chosen_date_id)?.starts_at;
      return !at || Date.parse(at) + e.duration_minutes * 60_000 > nowMs;
    });
    const site = sitePages();
    links = [
      { group: "Filled in for each email", links: MERGE_LINKS.map((l) => ({ url: `{{${l.key}}}`, label: l.label, depth: 0 })) },
      {
        group: "Client portal",
        links: [
          { url: siteUrl("/portal"), label: "Portal home", depth: 0 },
          { url: siteUrl("/portal/initiation"), label: "Setup Initiation", depth: 1 },
          { url: siteUrl("/portal/forms"), label: "Intake forms", depth: 1 },
          { url: siteUrl("/portal/feedback"), label: "Feedback", depth: 1 },
          { url: siteUrl("/support"), label: "Support", depth: 1 },
        ],
      },
      ...(openEvents.length ? [{ group: "Events", links: openEvents.map((e) => ({ url: siteUrl(`/events/${e.slug}`), label: e.title, depth: 0 })) }] : []),
      ...[...site.slice(-1), ...site.slice(0, -1)].map((g) => ({ group: g.group, links: g.pages.map((p) => ({ url: siteUrl(p.href), label: p.label, depth: p.depth })) })),
    ];
  }

  let clients: DraftClient[] = [];
  if (view === "drafting") {
    const [directory, { data: accounts }, { data: members }, { data: log }] = await Promise.all([
      clientDirectory(),
      db.from("client_accounts").select("id, hours_purchased"),
      db.from("profiles").select("id, client_account_id").not("client_account_id", "is", null),
      db.from("hours_log").select("client_id, hours"),
    ]);
    const bought = new Map((accounts ?? []).map((a) => [a.id, Number(a.hours_purchased)]));
    const accountOf = new Map((members ?? []).map((m) => [m.id, m.client_account_id!]));
    const used = new Map<string, number>();
    for (const h of log ?? []) {
      const a = accountOf.get(h.client_id);
      if (a) used.set(a, (used.get(a) ?? 0) + Number(h.hours));
    }
    const live = directory.filter((a) => a.status !== "churned");
    const connected = await connectedEmails(db, live.flatMap((a) => a.people.map((p) => p.email)));
    clients = live
      .map((a) => ({
        id: a.id,
        name: a.name,
        people: a.people.map((p) => {
          const me = p.email.toLowerCase();
          const cc = [...a.people.map((o) => o.email.toLowerCase()), ...(connected.get(me) ?? [])].filter((e) => e && e !== me);
          return { ...p, cc: [...new Set(cc)] };
        }),
        hours_used: `${(used.get(a.id) ?? 0).toFixed(1)} hours`,
        hours_purchased: `${(bought.get(a.id) ?? 0).toFixed(1)} hours`,
      }));
  }
  const drafting = emails.filter((e) => e.sent_to !== "you");

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <h1 className="font-display text-2xl font-bold text-navy">Emails</h1>

      <nav className="mt-6 flex gap-6 border-b border-border">
        {VIEWS.map(([key, label]) => (
          <Link
            key={key}
            href={`/dashboard/emails?view=${key}`}
            className={`border-b-2 px-1 pb-2 text-sm font-semibold ${
              view === key ? "border-accent text-accent" : "border-transparent text-ink-soft hover:text-ink"
            }`}
          >
            {label}
          </Link>
        ))}
      </nav>

      {view === "drafting" && (
        <DraftEmail
          templates={[...drafting].sort((a, b) => categories.indexOf(a.category) - categories.indexOf(b.category))}
          clients={clients}
          initial={{ template: sp.template ?? "", client: sp.client ?? "", person: sp.person ?? "" }}
        />
      )}

      {view === "canned" && (
        <div className="mt-5 flex flex-col gap-6">
          <details className="rounded-xl border border-border bg-surface p-4">
            <summary className="cursor-pointer text-sm font-semibold text-accent">+ New canned response</summary>
            <div className="mt-3">
              <CannedEditor sections={sections} category="Other" links={links} action={addCannedEmail} submitLabel="Add" />
            </div>
          </details>

          {categories.map((c) => (
            <section key={c}>
              <h2 className="font-display text-base font-bold text-ink">{c}</h2>
              {c === "Audits" && <p className="mt-0.5 text-xs text-ink-faint">The audit emails here are the ones on each audit&rsquo;s page; edits show up there.</p>}
              <div className="mt-2 flex flex-col gap-2">
                {emails
                  .filter((e) => e.category === c)
                  .map((e) => (
                    <ValueDetails
                      key={e.id}
                      id={`email-${e.id}`}
                      param="email"
                      value={e.id}
                      defaultOpen={sp.email === e.id}
                      className="scroll-mt-24 rounded-xl border border-border bg-surface"
                      summaryClassName="flex cursor-pointer list-none items-center gap-3 px-4 py-2.5 [&::-webkit-details-marker]:hidden"
                      summary={
                        <>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold text-ink">{e.label}</span>
                            <span className="block truncate text-xs text-ink-faint">{e.subject}</span>
                          </span>
                          {e.sent_to && (
                            <span className="shrink-0 rounded-full bg-border-soft px-2 py-0.5 text-[11px] font-semibold text-ink-soft">
                              {e.sent_to === "you" ? "Automatic to you" : "Automatic"}
                            </span>
                          )}
                        </>
                      }
                    >
                      <div className="border-t border-border-soft px-4 py-3">
                        {e.sent_to && <p className="mb-2 text-xs text-ink-faint">{SENT_NOTE[e.sent_to]}</p>}
                        <CannedEditor
                          id={e.id}
                          label={e.label}
                          category={e.category}
                          subject={e.subject}
                          body={e.body}
                          sections={sections}
                          links={links}
                          action={updateCannedEmail}
                          onDelete={e.key ? undefined : deleteCannedEmail}
                          submitLabel="Save"
                          extra={
                            e.sent_to !== "you" ? (
                              <Link href={`/dashboard/emails?view=drafting&template=${e.id}`} className="text-xs font-semibold text-accent hover:underline">
                                Draft with it
                              </Link>
                            ) : null
                          }
                        />
                      </div>
                    </ValueDetails>
                  ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </main>
  );
}

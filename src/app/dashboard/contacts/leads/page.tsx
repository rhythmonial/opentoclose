import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/supabase/types";
import { LeadStatusSelect } from "@/components/LeadStatusSelect";
import { AddLeadDialog } from "@/components/AddLeadDialog";
import { ConfirmSubmitButton } from "@/components/ConfirmSubmitButton";
import { deleteLead, setLeadArchived } from "../../leads/actions";
import { SubscriptionStatus } from "@/components/SubscriptionStatus";
import { LeadRow } from "./LeadRow";

export const metadata: Metadata = { title: "Leads | OTC Setup with Josie" };

type Lead = Tables<"leads">;

const SOURCE_LABEL: Record<string, string> = {
  request_info: "Request Info",
  founding: "Founding application",
  signup: "Free signup",
  social: "Social media",
  facebook_group: "Facebook group",
  audit: "Audit request",
  alumni: "Alumni early access",
  consultant: "Consultant early access",
};
const sourceLabel = (source: string) => SOURCE_LABEL[source] ?? "Manual";

// Contacts > Leads: everyone who's requested info or been added as a
// prospect, before they become a client.
export default async function LeadsTabPage({ searchParams }: { searchParams: Promise<{ lead?: string }> }) {
  const { lead: openLead } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: me } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (me?.role !== "dev") redirect("/dashboard");

  const [
    { data: leads },
    { data: profiles },
    { data: initiations },
    { data: payments },
    { data: steps },
    { data: endedAccounts },
    { data: statuses },
    { data: subscriptions },
    { data: hoursLog },
    { data: audits },
    { data: followUpRows },
  ] = await Promise.all([
    supabase.from("leads").select("*").order("created_at", { ascending: false }),
    supabase.from("profiles").select("id, role, client_account_id, name, first_name, last_name").in("role", ["client_owner", "client_admin"]),
    supabase.from("setup_initiation").select("client_id, engagement_type"),
    supabase.from("payments").select("client_id, kind, step_id"),
    supabase.from("setup_steps").select("id, title, path, is_published"),
    supabase
      .from("client_accounts")
      .select("*")
      .in("status", ["completed", "churned"])
      .order("created_at", { ascending: false }),
    supabase.from("client_step_status").select("client_id, step_id, status, updated_at"),
    supabase
      .from("subscriptions")
      .select("client_account_id, status, cancel_at_period_end, current_period_end, cancel_reason")
      .order("created_at", { ascending: false }),
    supabase.from("hours_log").select("client_id, hours"),
    supabase.from("audit_requests").select("id, email, team_name, created_at").order("created_at", { ascending: false }),
    supabase.from("contact_followups").select("id, email, channel, body, occurred_at").order("occurred_at", { ascending: false }),
  ]);

  // A lead counts as won once marked won or once its linked account is on a
  // paid plan; won leads list what that account has bought.
  const engagementByClientId = new Map((initiations ?? []).map((i) => [i.client_id, i.engagement_type]));
  const engagementByAccountId = new Map<string, string>();
  for (const p of profiles ?? []) {
    if (!p.client_account_id) continue;
    const owner = (profiles ?? []).filter((m) => m.client_account_id === p.client_account_id).find((m) => m.role === "client_owner");
    const who = owner ?? p;
    engagementByAccountId.set(p.client_account_id, engagementByClientId.get(who.id) ?? "free");
  }
  // Clients who finished their setup (won) or unsubscribed (lost).
  const approved = new Set(
    (statuses ?? []).filter((st) => st.status === "approved").map((st) => `${st.client_id}:${st.step_id}`),
  );
  const hoursByClient = new Map<string, number>();
  for (const h of hoursLog ?? []) {
    hoursByClient.set(h.client_id, (hoursByClient.get(h.client_id) ?? 0) + Number(h.hours));
  }
  const endedRows = (endedAccounts ?? []).map((account) => {
    const members = (profiles ?? []).filter((p) => p.client_account_id === account.id);
    const owner = members.find((m) => m.role === "client_owner") ?? members[0];
    const pathSteps = (steps ?? []).filter(
      (st) => st.path === (account.setup_path ?? "custom") && st.is_published,
    );
    const done = owner ? pathSteps.filter((st) => approved.has(`${owner.id}:${st.id}`)).length : 0;
    const engagement = owner ? (engagementByClientId.get(owner.id) ?? "free") : "free";
    const used = members.reduce((sum, m) => sum + (hoursByClient.get(m.id) ?? 0), 0);
    const subscription = (subscriptions ?? []).find((sub) => sub.client_account_id === account.id) ?? null;
    let days: number | null = null;
    if (owner && pathSteps.length > 0 && done === pathSteps.length) {
      const last = (statuses ?? [])
        .filter((st) => st.client_id === owner.id && st.status === "approved")
        .map((st) => st.updated_at)
        .sort()
        .pop();
      if (last) {
        days = Math.max(
          1,
          Math.round((new Date(last).getTime() - new Date(account.created_at).getTime()) / 86400000),
        );
      }
    }
    return {
      id: account.id,
      name: account.name,
      status: account.status,
      comped: account.comped,
      contactName: owner
        ? owner.name?.trim() || [owner.first_name, owner.last_name].filter(Boolean).join(" ").trim()
        : "",
      progress:
        engagement === "custom" || Number(account.hours_purchased) > 0
          ? `${used.toFixed(1)} used / ${Math.max(0, Number(account.hours_purchased) - used).toFixed(1)} left`
          : `${done} / ${pathSteps.length} lessons`,
      subscription,
      why:
        subscription?.cancel_reason ??
        (days !== null ? `Completed in ${days} day${days === 1 ? "" : "s"}` : account.outcome || "\u2014"),
    };
  });
  const wonClients = endedRows.filter((r) => r.status === "completed");
  const lostClients = endedRows.filter((r) => r.status === "churned");

  const accountByProfileId = new Map((profiles ?? []).map((p) => [p.id, p.client_account_id]));
  const stepTitleById = new Map((steps ?? []).map((s) => [s.id, s.title]));
  const purchasesByAccount = new Map<string, string[]>();
  for (const pay of payments ?? []) {
    const accountId = accountByProfileId.get(pay.client_id);
    if (!accountId) continue;
    const label =
      pay.kind === "setup"
        ? "Setup"
        : pay.kind === "diy"
          ? "DIY"
          : `Step: ${(pay.step_id && stepTitleById.get(pay.step_id)) ?? "removed step"}`;
    const list = purchasesByAccount.get(accountId) ?? [];
    if (!list.includes(label)) list.push(label);
    purchasesByAccount.set(accountId, list);
  }

  function leadPlan(lead: Lead) {
    return lead.converted_client_account_id
      ? engagementByAccountId.get(lead.converted_client_account_id)
      : undefined;
  }
  // Won once marked won or once they've signed up (linked to an account).
  function isWon(lead: Lead) {
    return lead.status === "won" || !!lead.converted_client_account_id;
  }
  function purchasedFor(lead: Lead) {
    const accountId = lead.converted_client_account_id;
    const bought = accountId ? (purchasesByAccount.get(accountId) ?? []) : [];
    if (bought.length > 0) return bought.join(", ");
    const plan = leadPlan(lead);
    if (plan === "custom") return "Setup";
    if (plan === "diy") return "DIY";
    return "Marked won";
  }

  // Sign-ups aren't leads (they pay to join), so the old free-signup rows
  // stay hidden.
  const shownLeads = (leads ?? []).filter((l) => l.source !== "signup");
  const activeLeads = shownLeads.filter((l) => !l.archived_at);
  const openLeads = activeLeads.filter((l) => !isWon(l));
  const archivedLeads = shownLeads.filter((l) => l.archived_at);
  const newLeadCount = openLeads.filter((l) => l.status === "new").length;

  // The follow-up popup: what's going on, the service it's about, and what's
  // been logged with them (matched by email).
  const lower = (e: string) => e.trim().toLowerCase();
  const auditByEmail = new Map<string, { id: string; team_name: string }>();
  for (const a of audits ?? []) if (!auditByEmail.has(lower(a.email))) auditByEmail.set(lower(a.email), a);
  const followUpsOf = (email: string) => (followUpRows ?? []).filter((f) => lower(f.email) === lower(email));
  const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" });
  function serviceOf(lead: Lead) {
    if (lead.converted_client_account_id) return { href: `/dashboard/clients/${lead.converted_client_account_id}`, label: "Their setup" };
    const audit = auditByEmail.get(lower(lead.email));
    if (audit) return { href: `/admin/audits/${audit.id}`, label: `Their audit${audit.team_name ? ` (${audit.team_name})` : ""}` };
    if (lead.social_post_id) return { href: `/dashboard/content?view=published&posts=open&post=${lead.social_post_id}#posts`, label: "The post they came from" };
    return null;
  }
  function summaryOf(lead: Lead) {
    const d =
      lead.details && typeof lead.details === "object" && !Array.isArray(lead.details) ? (lead.details as Record<string, string | null>) : {};
    return {
      name: lead.name,
      email: lead.email,
      phone: lead.phone,
      source: sourceLabel(lead.source),
      status: (isWon(lead) ? "won" : lead.status).replace(/_/g, " "),
      added: shortDate(lead.created_at),
      updated: shortDate(lead.updated_at),
      quietDays: Math.floor((Date.parse(new Date().toISOString()) - Date.parse(lead.updated_at)) / 86400000),
      notes: lead.notes,
      lines: [
        [d.business_name, d.company_structure].filter(Boolean).join(" · "),
        d.states_serviced ? `States: ${d.states_serviced}` : "",
        lead.heard_about ? `Heard about us: ${lead.heard_about}${lead.heard_about_detail ? ` (${lead.heard_about_detail})` : ""}` : "",
      ].filter(Boolean),
    };
  }

  function leadRow(lead: Lead) {
    return (
      <LeadRow
        key={lead.id}
        id={lead.id}
        initialOpen={openLead === lead.id}
        summary={summaryOf(lead)}
        service={serviceOf(lead)}
        followUps={followUpsOf(lead.email)}
      >
        <td className="px-5 py-3.5 font-semibold text-ink">
          {lead.converted_client_account_id ? (
            <Link
              href={`/dashboard/clients/${lead.converted_client_account_id}`}
              className="hover:text-accent"
            >
              {lead.name}
            </Link>
          ) : (
            lead.name
          )}
        </td>
        <td className="px-5 py-3.5 text-ink-soft">
          <div>{lead.email}</div>
          {lead.phone && (
            <div className="text-xs text-ink-faint">{lead.phone}</div>
          )}
        </td>
        <td className="px-5 py-3.5 text-ink-soft">
          <div>{sourceLabel(lead.source)}</div>
          {/* What they filled out (plan, setups a month, audit, their note). */}
          {lead.notes && <div className="mt-1 whitespace-pre-line text-xs text-ink-faint">{lead.notes}</div>}
          {/* A founding application's setup initiation answers. */}
          {lead.details && typeof lead.details === "object" && !Array.isArray(lead.details) && (
            <div className="mt-1 flex flex-col text-xs text-ink-faint">
              {(() => {
                const d = lead.details as Record<string, string | null>;
                return [
                  [d.business_name, d.company_structure].filter(Boolean).join(" · "),
                  d.states_serviced
                    ? `States: ${d.states_serviced}${d.priority_state ? ` (priority: ${d.priority_state})` : ""}`
                    : "",
                  [d.tms && `TMS: ${d.tms}`, d.email_provider && `Email: ${d.email_provider}`, d.esign_platform && `E-sign: ${d.esign_platform}`]
                    .filter(Boolean)
                    .join(" · "),
                ]
                  .filter(Boolean)
                  .map((line) => <span key={line}>{line}</span>);
              })()}
            </div>
          )}
          {lead.heard_about && (
            <div className="text-xs text-ink-faint">
              {lead.heard_about}
              {lead.heard_about_detail ? ` \u2014 ${lead.heard_about_detail}` : ""}
            </div>
          )}
        </td>
        <td className="px-5 py-3.5 text-xs text-ink-faint">
          {new Date(lead.created_at).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
          })}
        </td>
        <td className="px-5 py-3.5">
          <LeadStatusSelect
            leadId={lead.id}
            leadName={lead.name}
            status={isWon(lead) ? "won" : lead.status}
          />
          {isWon(lead) && (
            <div className="mt-1 text-xs text-ink-soft">
              Purchased: {purchasedFor(lead)}
            </div>
          )}
        </td>
        {leadActions(lead)}
      </LeadRow>
    );
  }

  function leadActions(lead: Lead) {
    return (
      <td className="px-5 py-3.5">
        <div className="flex flex-col items-end gap-1.5">
          <form action={setLeadArchived}>
            <input type="hidden" name="lead_id" value={lead.id} />
            <input
              type="hidden"
              name="archived"
              value={lead.archived_at ? "false" : "true"}
            />
            <button
              type="submit"
              title={lead.archived_at ? "Restore lead" : "Archive lead"}
              aria-label={lead.archived_at ? "Restore lead" : "Archive lead"}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-border text-ink-soft hover:text-ink"
            >
              {lead.archived_at ? (
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                  <path d="M3 3v5h5" />
                </svg>
              ) : (
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="2" y="3" width="20" height="5" rx="1" />
                  <path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8" />
                  <path d="M10 12h4" />
                </svg>
              )}
            </button>
          </form>
          <form action={deleteLead}>
            <input type="hidden" name="lead_id" value={lead.id} />
            <ConfirmSubmitButton
              confirmMessage={`Delete the lead "${lead.name}"? This cannot be undone.`}
              title="Delete lead"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-border text-danger"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 6h18" />
                <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                <path d="M10 11v6" />
                <path d="M14 11v6" />
              </svg>
            </ConfirmSubmitButton>
          </form>
        </div>
      </td>
    );
  }

  // Archived leads: who, where, when added and lost, and why.
  function archivedRow(lead: Lead) {
    const d =
      lead.details && typeof lead.details === "object" && !Array.isArray(lead.details)
        ? (lead.details as Record<string, string | null>)
        : {};
    const fmt = (iso: string | null) =>
      iso
        ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
        : "\u2014";
    return (
      <tr key={lead.id} className="border-b border-border-soft align-top last:border-0">
        <td className="px-5 py-3.5">
          <div className="font-semibold text-ink">{lead.name}</div>
          {d.business_name && <div className="text-xs text-ink-faint">{d.business_name}</div>}
        </td>
        <td className="px-5 py-3.5 text-ink-soft">
          <div>{d.states_serviced ?? "\u2014"}</div>
          {d.company_structure && <div className="text-xs text-ink-faint">{d.company_structure}</div>}
        </td>
        <td className="whitespace-nowrap px-5 py-3.5 text-xs text-ink-faint">{fmt(lead.created_at)}</td>
        <td className="whitespace-nowrap px-5 py-3.5 text-xs text-ink-faint">{fmt(lead.lost_at)}</td>
        <td className="max-w-xs whitespace-pre-wrap px-5 py-3.5 text-ink-soft">{lead.lost_reason ?? "\u2014"}</td>
        <td className="px-5 py-3.5">
          <LeadStatusSelect leadId={lead.id} leadName={lead.name} status={lead.status} />
        </td>
        {leadActions(lead)}
      </tr>
    );
  }

  const archivedTableHead = (
    <thead>
      <tr className="border-b border-border-soft bg-bg text-xs font-bold uppercase font-caption tracking-wide text-ink-faint">
        <th className="px-5 py-3">Name</th>
        <th className="px-5 py-3">State &amp; structure</th>
        <th className="px-5 py-3">Added</th>
        <th className="px-5 py-3">Lost</th>
        <th className="px-5 py-3">Lost reason</th>
        <th className="px-5 py-3">Status</th>
        <th className="px-5 py-3" />
      </tr>
    </thead>
  );

  const leadTableHead = (
    <thead>
      <tr className="border-b border-border-soft bg-bg text-xs font-bold uppercase font-caption tracking-wide text-ink-faint">
        <th className="px-5 py-3">Name</th>
        <th className="px-5 py-3">Contact</th>
        <th className="px-5 py-3">Source</th>
        <th className="px-5 py-3">Added</th>
        <th className="px-5 py-3">Status</th>
        <th className="px-5 py-3" />
      </tr>
    </thead>
  );

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold text-navy">
          Leads
          {newLeadCount > 0 && (
            <span className="ml-2 rounded-full bg-accent px-2 py-0.5 align-middle text-xs font-bold text-white">{newLeadCount} new</span>
          )}
        </h1>
        <AddLeadDialog />
      </div>
      <p className="mt-1 text-sm text-ink-soft">Click a lead for what&rsquo;s going on and to log a follow-up.</p>
      <section className="mt-2">

          <div className="mt-3 flex flex-col gap-4">
            <div className="min-w-0 overflow-x-auto rounded-xl border border-border bg-surface">
              <table className="w-full min-w-[640px] text-left text-sm">
                {leadTableHead}
                <tbody>
                  {openLeads.map(leadRow)}
                  {openLeads.length === 0 && (
                    <tr>
                      <td className="px-5 py-4 text-sm text-ink-soft" colSpan={6}>
                        No open leads.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {[
              { label: "Won clients", rows: wonClients, empty: "No clients have completed their setup yet.", reason: "Outcome" },
              { label: "Lost clients", rows: lostClients, empty: "No clients have unsubscribed.", reason: "Reason" },
            ].map((g) => (
              <details key={g.label} className="rounded-xl border border-border bg-surface">
                <summary className="cursor-pointer px-5 py-3.5 font-caption text-xs font-bold uppercase tracking-wide text-ink-faint">
                  {g.label} ({g.rows.length})
                </summary>
                <div className="overflow-x-auto border-t border-border-soft">
                  <table className="w-full min-w-[640px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-border-soft bg-bg text-xs font-bold uppercase font-caption tracking-wide text-ink-faint">
                        <th className="px-5 py-3">Name</th>
                        <th className="px-5 py-3">Progress</th>
                        <th className="px-5 py-3">{g.reason}</th>
                        <th className="px-5 py-3">Subscription</th>
                      </tr>
                    </thead>
                    <tbody>
                      {g.rows.map((row) => (
                        <tr key={row.id} className="border-b border-border-soft align-top last:border-0">
                          <td className="p-0">
                            <Link href={`/dashboard/clients/${row.id}`} className="block px-5 py-3.5 hover:text-accent">
                              <span className="font-semibold text-ink">{row.contactName || row.name}</span>
                              {row.contactName && <span className="block text-xs text-ink-faint">{row.name}</span>}
                            </Link>
                          </td>
                          <td className="px-5 py-3.5 text-ink-soft">{row.progress}</td>
                          <td className="px-5 py-3.5 text-ink-soft">{row.why}</td>
                          <td className="px-5 py-3.5">
                            <SubscriptionStatus
                              accountId={row.id}
                              accountName={row.name}
                              subscription={row.subscription}
                              freeUntil={null}
                              comped={row.comped}
                            />
                          </td>
                        </tr>
                      ))}
                      {g.rows.length === 0 && (
                        <tr>
                          <td className="px-5 py-6 text-sm text-ink-soft" colSpan={4}>
                            {g.empty}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </details>
            ))}

            <details className="rounded-xl border border-border bg-surface">
              <summary className="cursor-pointer px-5 py-3.5 font-caption text-xs font-bold uppercase tracking-wide text-ink-faint">
                Archived ({archivedLeads.length})
              </summary>
              <div className="overflow-x-auto border-t border-border-soft">
                <table className="w-full min-w-[640px] text-left text-sm">
                  {archivedTableHead}
                  <tbody>
                    {archivedLeads.map(archivedRow)}
                    {archivedLeads.length === 0 && (
                      <tr>
                        <td
                          className="px-5 py-4 text-sm text-ink-soft"
                          colSpan={7}
                        >
                          No archived leads.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </details>
          </div>
      </section>

    </main>
  );
}

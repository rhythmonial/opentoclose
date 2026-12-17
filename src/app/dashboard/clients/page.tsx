import Link from "next/link";
import { FoundingMembers } from "@/components/FoundingMembers";
import { AuditsTable } from "@/components/AuditsTable";
import { UrlDetails } from "@/components/UrlDetails";
import { easternDate, easternYmd, formatYmd } from "@/lib/audits";
import { CopyIcon } from "@/components/CopyButton";
import { siteOrigin } from "@/lib/site-origin";
import { createClient } from "@/lib/supabase/server";
import { SubscriptionStatus } from "@/components/SubscriptionStatus";
import { LeadStatusSelect } from "@/components/LeadStatusSelect";
import { startSandbox } from "../sandbox-actions";
import { deleteLead, setLeadArchived } from "../leads/actions";
import { ConfirmSubmitButton } from "@/components/ConfirmSubmitButton";
import type { Tables } from "@/lib/supabase/types";
import { AddLeadDialog } from "@/components/AddLeadDialog";
import type { SandboxTier } from "@/lib/devSandbox";

type Lead = Tables<"leads">;

export default async function ClientsPage({ searchParams }: { searchParams: Promise<{ audits?: string }> }) {
  const { audits: auditsOpen } = await searchParams;
  const supabase = await createClient();

  const [
    { data: accounts },
    { data: profiles },
    { data: steps },
    { data: statuses },
    { data: hoursLog },
    { data: initiations },
    { data: leads },
    { data: payments },
    { data: openTickets },
    { data: subscriptions },
    { data: openRequests },
    { data: freeMonths },
  ] = await Promise.all([
    supabase
      .from("client_accounts")
      .select("*")
      .order("created_at", { ascending: false }),
    supabase
      .from("profiles")
      .select("id, role, client_account_id, name, first_name, last_name")
      .in("role", ["client_owner", "client_admin"]),
    supabase
      .from("setup_steps")
      .select("id, path, title, phase, section, sort_order, is_published"),
    supabase.from("client_step_status").select("client_id, step_id, status, updated_at"),
    supabase.from("hours_log").select("client_id, hours"),
    supabase.from("setup_initiation").select("client_id, engagement_type"),
    supabase
      .from("leads")
      .select("*")
      .order("created_at", { ascending: false }),
    supabase.from("payments").select("client_id, kind, step_id"),
    // Client questions waiting on our team.
    supabase
      .from("support_tickets")
      .select("id, client_id, subject, step_id, created_at")
      .eq("status", "open")
      .order("created_at"),
    // Each account's latest monthly subscription.
    supabase
      .from("subscriptions")
      .select("client_account_id, status, cancel_at_period_end, current_period_end, cancel_reason")
      .order("created_at", { ascending: false }),
    // Lessons clients asked our team to set up, still to do.
    supabase
      .from("setup_requests")
      .select("id, client_account_id, step_id, created_at")
      .is("done_at", null)
      .order("created_at"),
    // Coupon free months still running.
    supabase
      .from("coupon_redemptions")
      .select("client_account_id, access_ends_at")
      .is("ended_at", null)
      .gt("access_ends_at", new Date().toISOString()),
  ]);

  // --- Clients table ---
  const hoursByClient = new Map<string, number>();
  for (const h of hoursLog ?? []) {
    hoursByClient.set(
      h.client_id,
      (hoursByClient.get(h.client_id) ?? 0) + Number(h.hours),
    );
  }

  const statusByClientStep = new Map<string, string>();
  for (const s of statuses ?? []) {
    statusByClientStep.set(`${s.client_id}:${s.step_id}`, s.status);
  }

  const engagementByClientId = new Map(
    (initiations ?? []).map((i) => [i.client_id, i.engagement_type]),
  );

  const STAGE_LABEL: Record<string, string> = {
    "Getting Started": "Not Started",
  };

  const clientRows = (accounts ?? []).map((account) => {
    const members = (profiles ?? []).filter(
      (p) => p.client_account_id === account.id,
    );
    const owner = members.find((m) => m.role === "client_owner") ?? members[0];

    const memberIds = new Set(members.map((m) => m.id));
    const openQuestions = (openTickets ?? []).filter((t) => memberIds.has(t.client_id)).length;
    const setUpRequests = (openRequests ?? []).filter(
      (r) => r.client_account_id === account.id,
    ).length;

    const hoursUsed = members.reduce(
      (sum, m) => sum + (hoursByClient.get(m.id) ?? 0),
      0,
    );

    const path = account.setup_path ?? "custom";
    // Only lessons that are on count toward where they are.
    const pathSteps = (steps ?? [])
      .filter((s) => s.path === path && s.is_published)
      .sort((a, b) => a.sort_order - b.sort_order);

    const lessonsTotal = pathSteps.length;
    const lessonsDone = owner
      ? pathSteps.filter((s) => statusByClientStep.get(`${owner.id}:${s.id}`) === "approved").length
      : 0;
    const contactName = owner
      ? owner.name?.trim() || [owner.first_name, owner.last_name].filter(Boolean).join(" ").trim()
      : "";

    let stage = "Not Started";
    let section = "—";
    if (owner) {
      const nextStep = pathSteps.find(
        (s) => statusByClientStep.get(`${owner.id}:${s.id}`) !== "approved",
      );
      if (nextStep) {
        const phase = nextStep.phase ?? "General";
        stage = STAGE_LABEL[phase] ?? phase;
        section = nextStep.section;
      } else if (pathSteps.length > 0) {
        stage = "Complete";
        section = "—";
      }
    }

    const engagementType = owner
      ? (engagementByClientId.get(owner.id) ?? "free")
      : "free";

    // For completed / churned clients: why they cancelled, or how long they
    // took to finish (from signing up to their last step's approval).
    const subscription =
      (subscriptions ?? []).find((sub) => sub.client_account_id === account.id) ?? null;
    let daysToComplete: number | null = null;
    if (owner && stage === "Complete") {
      const last = (statuses ?? [])
        .filter((st) => st.client_id === owner.id && st.status === "approved")
        .map((st) => st.updated_at)
        .sort()
        .pop();
      if (last) {
        daysToComplete = Math.max(
          1,
          Math.round((new Date(last).getTime() - new Date(account.created_at).getTime()) / 86400000),
        );
      }
    }

    return {
      id: account.id,
      name: account.name,
      contactName,
      comped: account.comped,
      lessonsDone,
      lessonsTotal,
      engagementType,
      status: account.status,
      stage,
      section,
      hoursUsed,
      hoursPurchased: Number(account.hours_purchased),
      outcome: account.outcome,
      openQuestions,
      setUpRequests,
      freeUntil:
        (freeMonths ?? []).find((f) => f.client_account_id === account.id)?.access_ends_at ??
        null,
      subscription,
      cancelReason: subscription?.cancel_reason ?? null,
      daysToComplete,
    };
  });

  const activeRows = clientRows.filter(
    (r) => r.status !== "completed" && r.status !== "churned",
  );
  // Won: finished their setup. Lost: unsubscribed.
  const wonRows = clientRows.filter((r) => r.status === "completed");
  const lostRows = clientRows.filter((r) => r.status === "churned");

  const allClientGroups: {
    label: string;
    tier: SandboxTier;
    rows: typeof clientRows;
  }[] = [
    {
      label: "Setup ($1,111 + $111/mo)",
      tier: "custom",
      rows: activeRows.filter((r) => r.engagementType === "custom" || r.hoursPurchased > 0),
    },
    {
      label: "DIY ($111/mo)",
      tier: "diy",
      rows: activeRows.filter((r) => r.engagementType === "diy"),
    },
    {
      label: "Free",
      tier: "free",
      rows: activeRows.filter((r) => r.engagementType === "free" && r.hoursPurchased <= 0),
    },
  ];
  // Free only shows while someone's still on it.
  const clientGroups = allClientGroups.filter((g) => g.tier !== "free" || g.rows.length > 0);

  // Free signups are linked to their client account. A lead counts as won
  // once marked won or once its linked account is on a paid plan; won leads
  // list what that account has bought.
  const engagementByAccountId = new Map(
    clientRows.map((r) => [r.id, r.engagementType]),
  );
  const accountByProfileId = new Map(
    (profiles ?? []).map((p) => [p.id, p.client_account_id]),
  );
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

  // Open questions, oldest first, each linked to its client's page, with
  // the client's question (the ticket's first message).
  const { data: questionMessages } = (openTickets ?? []).length
    ? await supabase
        .from("support_messages")
        .select("ticket_id, body, created_at")
        .in(
          "ticket_id",
          (openTickets ?? []).map((t) => t.id),
        )
        .order("created_at")
    : { data: [] };
  const questionByTicket = new Map<string, string>();
  for (const m of questionMessages ?? []) {
    if (!questionByTicket.has(m.ticket_id)) questionByTicket.set(m.ticket_id, m.body);
  }
  const accountNameById = new Map(clientRows.map((r) => [r.id, r.name]));
  const techSupport = (openTickets ?? []).flatMap((t) => {
    const accountId = accountByProfileId.get(t.client_id);
    if (!accountId) return [];
    return [
      {
        ...t,
        accountId,
        accountName: accountNameById.get(accountId) ?? "Client",
        stepTitle: t.step_id ? stepTitleById.get(t.step_id) : undefined,
        question: questionByTicket.get(t.id) ?? "",
      },
    ];
  });

  // Set ups clients have requested, oldest first.
  const setUpRequestRows = (openRequests ?? []).map((r) => ({
    ...r,
    accountName: accountNameById.get(r.client_account_id) ?? "Client",
    stepTitle: stepTitleById.get(r.step_id) ?? "Removed lesson",
  }));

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

  // OTC Audit requests, newest first: the ones still in play (not
  // delivered, upsold or closed) in the table, and every one in the counts
  // and revenue under it.
  const { data: allAudits } = await supabase
    .from("audit_requests")
    .select("id, created_at, name, team_name, audit_date, status, paid_at, fee, upsell_amount, delivered_at, report_completed_at, report_link, video_link")
    .order("created_at", { ascending: false });
  // Open until they're upsold or lost; then they're closed (like archived
  // leads).
  const audits = (allAudits ?? []).filter((a) => !["upsold", "lost"].includes(a.status));
  const closedAudits = (allAudits ?? []).filter((a) => ["upsold", "lost"].includes(a.status));
  const auditRow = (a: (typeof audits)[number]) => ({
    id: a.id,
    name: a.name,
    team_name: a.team_name,
    requested: easternDate(a.created_at),
    audit_date: a.audit_date,
    status: a.status,
    paid: Boolean(a.paid_at),
    delivered: a.delivered_at ? formatYmd(easternYmd(a.delivered_at)) : null,
    reportComplete: Boolean(a.report_completed_at),
    reportLink: a.report_link || `/audit/report/${a.id}`,
    presentationLink: a.video_link || `/audit/slides/${a.id}`,
  });
  const auditCount = (s: string) => (allAudits ?? []).filter((a) => a.status === s).length;
  const auditRevenue =
    (allAudits ?? []).filter((a) => a.paid_at).reduce((sum, a) => sum + a.fee, 0) +
    (allAudits ?? []).reduce((sum, a) => sum + Number(a.upsell_amount ?? 0), 0);
  const auditTiles = [
    ["Received", String(auditCount("received"))],
    ["Paid", String((allAudits ?? []).filter((a) => a.paid_at).length)],
    ["In progress", String(auditCount("in_progress"))],
    ["Delivered", String(auditCount("delivered"))],
    ["Upsold", String(auditCount("upsold"))],
    ["Revenue", auditRevenue.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 })],
  ];

  // Founding group applications, newest first.
  const { data: foundingApps } = await supabase
    .from("founding_applications")
    .select("id, created_at, first_name, last_name, email, phone, business_name, company_structure, states_serviced, priority_state, tms, answers, status")
    .not("status", "in", "(won,lost)")
    .order("created_at", { ascending: false });

  // Sign-ups aren't leads (they pay to join), so the old free-signup rows
  // stay hidden.
  const shownLeads = (leads ?? []).filter((l) => l.source !== "signup");
  const activeLeads = shownLeads.filter((l) => !l.archived_at);
  const openLeads = activeLeads.filter((l) => !isWon(l));
  const wonLeads = activeLeads.filter(isWon);
  const archivedLeads = shownLeads.filter((l) => l.archived_at);
  const newLeadCount = openLeads.filter((l) => l.status === "new").length;

  type ClientRow = (typeof clientRows)[number];
  function clientNameCell(row: ClientRow) {
    return (
      <td className="p-0">
        <Link href={`/dashboard/clients/${row.id}`} className="block px-5 py-3.5 hover:text-accent">
          <span className="font-semibold text-ink">{row.contactName || row.name}</span>
          <QuestionBubble count={row.openQuestions} />
          <SetUpStar count={row.setUpRequests} />
          {row.contactName && <span className="block text-xs text-ink-faint">{row.name}</span>}
        </Link>
      </td>
    );
  }
  function stageCell(row: ClientRow) {
    return (
      <td className="px-5 py-3.5">
        <span
          className={`rounded-full px-2.5 py-1 text-[11px] font-bold font-caption tracking-wide ${
            row.stage === "Complete" ? "bg-success-soft text-success" : "bg-accent-soft text-accent"
          }`}
        >
          {row.stage.toUpperCase()}
        </span>
        {row.section !== "\u2014" && <div className="mt-1.5 text-xs text-ink-soft">{row.section}</div>}
      </td>
    );
  }
  const hoursText = (row: ClientRow) =>
    `${row.hoursUsed.toFixed(1)} used / ${Math.max(0, row.hoursPurchased - row.hoursUsed).toFixed(1)} left`;
  const lessonsText = (row: ClientRow) => `${row.lessonsDone} / ${row.lessonsTotal} lessons`;

  function leadRow(lead: Lead) {
    return (
      <tr key={lead.id} className="border-b border-border-soft last:border-0">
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
          <div>
            {lead.source === "request_info"
              ? "Request Info"
              : lead.source === "founding"
                ? "Founding application"
                : lead.source === "signup"
                  ? "Free signup"
                  : lead.source === "audit"
                    ? "Audit request"
                    : lead.source === "alumni"
                      ? "Alumni early access"
                      : lead.source === "consultant"
                        ? "Consultant early access"
                        : "Manual"}
          </div>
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
        <td className="px-5 py-3.5 text-xs text-ink-faint">
          {new Date(lead.created_at).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
          })}
        </td>
        {leadActions(lead)}
      </tr>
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
        <th className="px-5 py-3">Status</th>
        <th className="px-5 py-3">Added</th>
        <th className="px-5 py-3" />
      </tr>
    </thead>
  );

  return (
    <main className="px-4 py-7 sm:px-6 sm:py-9 lg:px-12">
      {setUpRequestRows.length > 0 && (
        <section className="mb-9">
          <h2 className="font-display text-lg font-bold text-ink">
            Set up requests
            <span className="ml-2 rounded-full bg-gold px-2 py-0.5 align-middle font-caption text-xs font-bold text-navy">
              {setUpRequestRows.length}
            </span>
          </h2>
          <p className="mt-1 text-sm text-ink-soft">
            Lessons clients asked our team to set up with their setup hours. They clear once
            the lesson is marked complete.
          </p>
          <div className="mt-4 overflow-x-auto rounded-xl border border-border bg-surface">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead>
                <tr className="border-b border-border-soft bg-bg text-xs font-bold uppercase font-caption tracking-wide text-ink-faint">
                  <th className="px-5 py-3">Client</th>
                  <th className="px-5 py-3">Lesson</th>
                  <th className="px-5 py-3">Requested</th>
                  <th className="px-5 py-3" />
                </tr>
              </thead>
              <tbody>
                {setUpRequestRows.map((r) => (
                  <tr key={r.id} className="border-b border-border-soft last:border-0 hover:bg-bg">
                    <td className="whitespace-nowrap px-5 py-3.5 font-semibold text-ink">
                      <Link href={`/dashboard/clients/${r.client_account_id}`}>{r.accountName}</Link>
                    </td>
                    <td className="px-5 py-3.5 text-ink">
                      <span className="mr-1.5 text-gold" aria-hidden>
                        &#9733;
                      </span>
                      {r.stepTitle}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-xs text-ink-faint">
                      {new Date(r.created_at).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                      })}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right">
                      <Link
                        href={`/dashboard/clients/${r.client_account_id}`}
                        className="font-semibold text-accent"
                      >
                        Open &rarr;
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {techSupport.length > 0 && (
        <section className="mb-9">
          <h2 className="font-display text-lg font-bold text-ink">
            Tech support
            <span className="ml-2 rounded-full bg-danger px-2 py-0.5 align-middle font-caption text-xs font-bold text-white">
              {techSupport.length}
            </span>
          </h2>
          <p className="mt-1 text-sm text-ink-soft">
            Questions waiting on a reply. Open one to answer it.
          </p>
          <div className="mt-4 overflow-x-auto rounded-xl border border-border bg-surface">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead>
                <tr className="border-b border-border-soft bg-bg text-xs font-bold uppercase font-caption tracking-wide text-ink-faint">
                  <th className="px-5 py-3">Client</th>
                  <th className="px-5 py-3">Subject</th>
                  <th className="px-5 py-3">Question</th>
                  <th className="px-5 py-3">Asked</th>
                  <th className="px-5 py-3" />
                </tr>
              </thead>
              <tbody>
                {techSupport.map((t) => {
                  const href = `/dashboard/clients/${t.accountId}?ticket=${t.id}`;
                  return (
                    <tr key={t.id} className="border-b border-border-soft align-top last:border-0 hover:bg-bg">
                      <td className="whitespace-nowrap px-5 py-3.5 font-semibold text-ink">
                        <Link href={href}>{t.accountName}</Link>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="font-semibold text-ink">{t.subject}</div>
                        {t.stepTitle && (
                          <div className="text-xs text-ink-faint">{t.stepTitle}</div>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-ink-soft">
                        <span className="line-clamp-3 whitespace-pre-line">
                          {t.question || "—"}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-xs text-ink-faint">
                        {new Date(t.created_at).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                        })}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-right">
                        <Link href={href} className="font-semibold text-accent">
                          Answer &rarr;
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <section className="mb-9">
        <UrlDetails param="audits" open={auditsOpen === "open"}>
          <summary className="cursor-pointer">
            <h2 className="inline font-display text-lg font-bold text-ink">
              OTC Audits ({audits.length})
            </h2>
            {/* Copies the audit page's link (to send people). */}
            <span className="ml-1.5 inline-block align-middle" title="Copy the audit page link">
              <CopyIcon text={`${await siteOrigin()}/audit`} />
            </span>
            <p className="mt-1 text-sm text-ink-soft">
              Requests from the $55 audit page. Set the audit date and status here, or click a row
              to open it. Upsold and lost audits move to Closed.
            </p>
          </summary>
          <AuditsTable
            key={audits.map((a) => `${a.id}:${a.status}:${a.audit_date}`).join("|")}
            rows={audits.map(auditRow)}
          />
          <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
            {auditTiles.map(([label, value]) => (
              <div key={label} className="rounded-lg border border-border bg-surface px-3 py-2">
                <div className="font-caption text-[10px] font-semibold uppercase tracking-wide text-ink-faint">{label}</div>
                <div className="font-display text-lg font-bold leading-tight text-ink">{value}</div>
              </div>
            ))}
          </div>
          <details className="mt-3 rounded-xl border border-border bg-surface">
            <summary className="cursor-pointer px-5 py-3.5 font-caption text-xs font-bold uppercase tracking-wide text-ink-faint">
              Closed ({closedAudits.length})
            </summary>
            <div className="border-t border-border-soft px-3 pb-3">
              <AuditsTable
                key={closedAudits.map((a) => `${a.id}:${a.status}:${a.audit_date}`).join("|")}
                rows={closedAudits.map(auditRow)}
                emptyText="No upsold or lost audits yet."
              />
            </div>
          </details>
        </UrlDetails>
      </section>

      <section className="mb-9">
        <details open={(foundingApps?.length ?? 0) > 0}>
          <summary className="cursor-pointer">
            <h2 className="inline font-display text-lg font-bold text-ink">
              Founding members ({foundingApps?.length ?? 0})
            </h2>
            <p className="mt-1 text-sm text-ink-soft">
              Applications from the founding group form. Click one to see their answers. Won
              moves them to won leads (and Clients once they sign up); Lost files them under
              archived leads.
            </p>
          </summary>
          <FoundingMembers
            apps={(foundingApps ?? []).map((a) => ({ ...a, answers: (a.answers ?? {}) as Record<string, string> }))}
          />
        </details>
      </section>

      <section className="relative">
        <details>
          <summary className="cursor-pointer pr-14">
            <h2 className="inline font-display text-lg font-bold text-ink">
              Leads ({openLeads.length})
            </h2>
            {newLeadCount > 0 && (
              <span className="ml-2 rounded-full bg-danger px-2 py-0.5 align-middle font-caption text-xs font-bold text-white">
                {newLeadCount} new
              </span>
            )}
            <p className="mt-1 text-sm text-ink-soft">
              Everyone who&rsquo;s requested info or been added as a prospect,
              before they become a client.
            </p>
          </summary>

          <div className="mt-4 flex flex-col gap-4">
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

            <details className="rounded-xl border border-border bg-surface">
              <summary className="cursor-pointer px-5 py-3.5 font-caption text-xs font-bold uppercase tracking-wide text-ink-faint">
                Won ({wonLeads.length})
              </summary>
              <div className="overflow-x-auto border-t border-border-soft">
                <table className="w-full min-w-[640px] text-left text-sm">
                  {leadTableHead}
                  <tbody>
                    {wonLeads.map(leadRow)}
                    {wonLeads.length === 0 && (
                      <tr>
                        <td className="px-5 py-4 text-sm text-ink-soft" colSpan={6}>
                          No won leads yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </details>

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
        </details>
        <div className="absolute right-0 top-0">
          <AddLeadDialog />
        </div>
      </section>

      <section id="clients" className="mt-9">
        <details open>
          <summary className="cursor-pointer">
            <h2 className="inline font-display text-lg font-bold text-ink">
              Clients ({activeRows.length})
            </h2>
            <p className="mt-1 text-sm text-ink-soft">
              Active and paused clients by plan. Won and Lost below.
            </p>
          </summary>
          <div className="mt-4 flex flex-col gap-6">
            {clientGroups.map((group) => (
              <div key={group.label}>
                <div className="mb-2 flex items-center gap-2">
                  <h3 className="text-xs font-bold uppercase font-caption tracking-wide text-ink-faint">
                    {group.label} ({group.rows.length})
                  </h3>
                  <form action={startSandbox}>
                    <input type="hidden" name="tier" value={group.tier} />
                    <button
                      type="submit"
                      title={`View as ${group.label}`}
                      aria-label={`View as ${group.label}`}
                      className="flex h-6 w-6 items-center justify-center rounded-lg border border-border text-ink-soft hover:text-accent"
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z" />
                        <circle cx="12" cy="12" r="3" />
                      </svg>
                    </button>
                  </form>
                </div>
                <div className="overflow-x-auto rounded-xl border border-border bg-surface">
                  <table className="w-full min-w-[640px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-border-soft bg-bg text-xs font-bold uppercase font-caption tracking-wide text-ink-faint">
                        <th className="px-5 py-3">Name</th>
                        <th className="px-5 py-3">Stage &amp; section</th>
                        <th className="px-5 py-3">{group.tier === "custom" ? "Hours" : "Lessons"}</th>
                        <th className="px-5 py-3">Subscription</th>
                      </tr>
                    </thead>
                    <tbody>
                      {group.rows.map((row) => (
                        <tr key={row.id} className="border-b border-border-soft align-top last:border-0">
                          {clientNameCell(row)}
                          {stageCell(row)}
                          <td className="px-5 py-3.5 text-ink-soft">
                            {group.tier === "custom" ? hoursText(row) : lessonsText(row)}
                          </td>
                          <td className="px-5 py-3.5">
                            <SubscriptionStatus
                              accountId={row.id}
                              accountName={row.name}
                              subscription={row.subscription}
                              freeUntil={row.freeUntil}
                              comped={row.comped}
                            />
                          </td>
                        </tr>
                      ))}
                      {group.rows.length === 0 && (
                        <tr>
                          <td className="px-5 py-6 text-sm text-ink-soft" colSpan={4}>
                            No clients yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}

            {[
              { label: "Won", rows: wonRows, empty: "No clients have completed their setup yet." },
              { label: "Lost", rows: lostRows, empty: "No clients have unsubscribed." },
            ].map((g) => (
              <details key={g.label} className="rounded-xl border border-border bg-surface">
                <summary className="cursor-pointer px-5 py-3.5 text-xs font-bold uppercase font-caption tracking-wide text-ink-faint">
                  {g.label} ({g.rows.length})
                </summary>
                <div className="overflow-x-auto border-t border-border-soft">
                  <table className="w-full min-w-[640px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-border-soft bg-bg text-xs font-bold uppercase font-caption tracking-wide text-ink-faint">
                        <th className="px-5 py-3">Name</th>
                        <th className="px-5 py-3">Stage &amp; section</th>
                        <th className="px-5 py-3">Progress</th>
                        <th className="px-5 py-3">{g.label === "Won" ? "Outcome" : "Reason"}</th>
                        <th className="px-5 py-3">Subscription</th>
                      </tr>
                    </thead>
                    <tbody>
                      {g.rows.map((row) => (
                        <tr key={row.id} className="border-b border-border-soft align-top last:border-0">
                          {clientNameCell(row)}
                          {stageCell(row)}
                          <td className="px-5 py-3.5 text-ink-soft">
                            {row.engagementType === "custom" || row.hoursPurchased > 0
                              ? hoursText(row)
                              : lessonsText(row)}
                          </td>
                          <td className="px-5 py-3.5 text-ink-soft">
                            {row.cancelReason ? (
                              <span title="Cancellation reason">{row.cancelReason}</span>
                            ) : row.daysToComplete !== null ? (
                              `Completed in ${row.daysToComplete} day${row.daysToComplete === 1 ? "" : "s"}`
                            ) : (
                              row.outcome || "\u2014"
                            )}
                          </td>
                          <td className="px-5 py-3.5">
                            <SubscriptionStatus
                              accountId={row.id}
                              accountName={row.name}
                              subscription={row.subscription}
                              freeUntil={row.freeUntil}
                              comped={row.comped}
                            />
                          </td>
                        </tr>
                      ))}
                      {g.rows.length === 0 && (
                        <tr>
                          <td className="px-5 py-6 text-sm text-ink-soft" colSpan={5}>
                            {g.empty}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </details>
            ))}
          </div>
        </details>
      </section>
    </main>
  );
}

// A red bubble with how many questions a client has waiting on our team.
function QuestionBubble({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span
      title={`${count} question${count === 1 ? "" : "s"} waiting for a reply`}
      className="ml-2 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-danger px-1 align-middle font-caption text-[10px] font-bold text-white"
    >
      {count}
    </span>
  );
}

// A gold star with how many lessons a client asked our team to set up.
function SetUpStar({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span
      title={`${count} set up${count === 1 ? "" : "s"} requested`}
      className="ml-2 inline-flex h-[18px] items-center gap-0.5 rounded-full bg-gold px-1.5 align-middle font-caption text-[10px] font-bold text-navy"
    >
      &#9733; {count}
    </span>
  );
}

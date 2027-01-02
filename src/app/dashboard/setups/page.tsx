import type { Metadata } from "next";
import Link from "next/link";
import { FoundingMembers } from "@/components/FoundingMembers";
import { AuditsTable } from "@/components/AuditsTable";
import { UrlDetails } from "@/components/UrlDetails";
import { easternDate, easternYmd, formatYmd } from "@/lib/audits";
import { CopyIcon } from "@/components/CopyButton";
import { siteOrigin } from "@/lib/site-origin";
import { createClient } from "@/lib/supabase/server";
import { SubscriptionStatus } from "@/components/SubscriptionStatus";
import { startSandbox } from "../sandbox-actions";
import { OffboardingSection } from "../offboarding/OffboardingSection";
import { FeedbackSection } from "../offboarding/FeedbackSection";
import type { SandboxTier } from "@/lib/devSandbox";

export const metadata: Metadata = { title: "Setups | OTC Setup with Josie" };

const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

const VIEWS = [
  ["projects", "Projects"],
  ["deliverables", "Deliverables"],
  ["feedback", "Feedback"],
] as const;

// Setups, in tabs (?view=): Projects (every setup: what's waiting on us,
// the audits, existing setups by plan, new setups with their
// applications, and the finished or cancelled ones), Deliverables (each
// offboarding client's deliverable and checklist; an open one is ?client=)
// and Feedback.
export default async function SetupsPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; client?: string; audits?: string; existing?: string; new?: string; finished?: string }>;
}) {
  const sp = await searchParams;
  const view = sp.view === "deliverables" || sp.view === "feedback" ? sp.view : "projects";
  const tabs = (
    <nav className="mb-7 flex gap-6 border-b border-border">
      {VIEWS.map(([key, label]) => (
        <Link
          key={key}
          href={`/dashboard/setups?view=${key}`}
          className={`border-b-2 px-1 pb-2 text-sm font-semibold ${
            view === key ? "border-accent text-accent" : "border-transparent text-ink-soft hover:text-ink"
          }`}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
  if (view !== "projects") {
    return (
      <main className="px-4 py-7 sm:px-6 sm:py-9 lg:px-12">
        <h1 className="mb-5 font-display text-2xl font-bold text-navy">Setups</h1>
        {tabs}
        <div className="max-w-5xl">{view === "deliverables" ? <OffboardingSection openId={sp.client} /> : <FeedbackSection />}</div>
      </main>
    );
  }
  const { audits: auditsOpen, existing: existingOpen, new: newOpen, finished: finishedOpen } = sp;
  const supabase = await createClient();

  const [
    { data: accounts },
    { data: profiles },
    { data: steps },
    { data: statuses },
    { data: hoursLog },
    { data: initiations },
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
      .select("id, role, client_account_id, name, first_name, last_name, email")
      .in("role", ["client_owner", "client_admin"]),
    supabase
      .from("setup_steps")
      .select("id, path, title, phase, section, sort_order, is_published"),
    supabase.from("client_step_status").select("client_id, step_id, status, updated_at"),
    supabase.from("hours_log").select("client_id, hours"),
    supabase.from("setup_initiation").select("client_id, engagement_type"),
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
  // Each person's latest lesson change, for Last activity.
  const lastActivity = new Map<string, string>();
  for (const s of statuses ?? []) {
    statusByClientStep.set(`${s.client_id}:${s.step_id}`, s.status);
    const prev = lastActivity.get(s.client_id);
    if (!prev || s.updated_at > prev) lastActivity.set(s.client_id, s.updated_at);
  }

  const engagementByClientId = new Map(
    (initiations ?? []).map((i) => [i.client_id, i.engagement_type]),
  );

  const STAGE_LABEL: Record<string, string> = {
    "Getting Started": "Not Started",
  };

  // Founding group applications, newest first.
  const { data: foundingApps } = await supabase
    .from("founding_applications")
    .select("id, created_at, first_name, last_name, email, phone, business_name, company_structure, states_serviced, priority_state, tms, answers, status")
    .not("status", "in", "(won,lost)")
    .order("created_at", { ascending: false });

  // An account whose owner still has an open application is a new OTC Setup
  // (listed there), not an existing one, until the application is won.
  const pendingFounderEmails = new Set((foundingApps ?? []).map((a) => a.email.trim().toLowerCase()));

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

    const lastActive = members.reduce<string | null>((latest, m) => {
      const t = lastActivity.get(m.id);
      return t && (!latest || t > latest) ? t : latest;
    }, null);

    return {
      id: account.id,
      name: account.name,
      type: account.setup_path === "existing" ? ("existing" as const) : ("new" as const),
      createdAt: account.created_at,
      lastActive,
      contactName,
      comped: account.comped,
      ownerEmail: owner?.email?.trim().toLowerCase() ?? "",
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
      unassigned: account.unassigned,
    };
  });

  const isFinished = (r: (typeof clientRows)[number]) => r.status === "completed" || r.status === "churned";
  const activeRows = clientRows.filter((r) => !isFinished(r) && !pendingFounderEmails.has(r.ownerEmail));
  // Existing setups came from an audit; unassigned ones (from a payment we
  // couldn't match) wait here until they're picked New or Existing.
  const existingRows = activeRows.filter((r) => r.unassigned || r.type === "existing");
  const newRows = activeRows.filter((r) => !r.unassigned && r.type === "new");
  const finishedRows = clientRows
    .filter(isFinished)
    .sort((a, b) => (b.lastActive ?? b.createdAt).localeCompare(a.lastActive ?? a.createdAt));

  const allClientGroups: {
    label: string;
    tier: SandboxTier | "unassigned";
    rows: typeof clientRows;
  }[] = [
    {
      // Made from a payment we couldn't match: pick New or Existing setup.
      label: "Unassigned",
      tier: "unassigned",
      rows: existingRows.filter((r) => r.unassigned),
    },
    {
      label: "Setup",
      tier: "custom",
      rows: existingRows.filter((r) => !r.unassigned && (r.engagementType === "custom" || r.hoursPurchased > 0)),
    },
    {
      label: "No plan",
      tier: "free",
      // (Accounts left on the old monthly-only plan show here too.)
      rows: existingRows.filter((r) => !r.unassigned && r.engagementType !== "custom" && r.hoursPurchased <= 0),
    },
  ];
  // Unassigned and No plan only show while someone's in them.
  const clientGroups = allClientGroups.filter((g) => g.tier === "custom" || g.rows.length > 0);

  const accountByProfileId = new Map(
    (profiles ?? []).map((p) => [p.id, p.client_account_id]),
  );
  const stepTitleById = new Map((steps ?? []).map((s) => [s.id, s.title]));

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

  // OTC Audit requests, newest first: the ones still in play (not
  // delivered, upsold or closed) in the table, and every one in the counts
  // and revenue under it.
  const { data: allAudits } = await supabase
    .from("audit_requests")
    .select("id, created_at, name, team_name, audit_date, status, paid_at, fee, upsell_amount, delivered_at, report_completed_at, report_link, video_link, client_account_id")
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
  // Revenue tile's popup: what each audit brought in (fee if paid, plus upsell).
  const revenueByAudit = (allAudits ?? [])
    .map((a) => ({
      id: a.id,
      name: a.team_name ? `${a.name} (${a.team_name})` : a.name,
      amount: (a.paid_at ? a.fee : 0) + Number(a.upsell_amount ?? 0),
    }))
    .filter((r) => r.amount > 0)
    .sort((x, y) => y.amount - x.amount);
  const usd = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  const auditTiles = [
    ["Received", String(auditCount("received"))],
    ["Paid", String((allAudits ?? []).filter((a) => a.paid_at).length)],
    ["In progress", String(auditCount("in_progress"))],
    ["Delivered", String(auditCount("delivered"))],
    ["Upsold", String(auditCount("upsold"))],
    ["Revenue", usd(auditRevenue)],
  ];

  const auditByAccount = new Map(
    (allAudits ?? []).filter((a) => a.client_account_id).map((a) => [a.client_account_id as string, a.id]),
  );

  type ClientRow = (typeof clientRows)[number];
  // The red and gold bubbles are what's waiting on us.
  function clientNameCell(row: ClientRow) {
    const auditId = auditByAccount.get(row.id);
    return (
      <td className="px-5 py-3.5">
        <Link href={`/dashboard/clients/${row.id}`} className="hover:text-accent">
          <span className="font-semibold text-ink">{row.contactName || row.name}</span>
          <QuestionBubble count={row.openQuestions} />
          <SetUpStar count={row.setUpRequests} />
          {row.contactName && <span className="block text-xs text-ink-faint">{row.name}</span>}
        </Link>
        {auditId && (
          <Link href={`/admin/audits/${auditId}`} className="mt-0.5 block text-xs text-accent hover:underline">
            Their audit
          </Link>
        )}
      </td>
    );
  }
  function progressCell(row: ClientRow) {
    return (
      <td className="px-5 py-3.5">
        <div className="h-1.5 w-24 overflow-hidden rounded-full bg-border-soft">
          <div
            className="h-full rounded-full bg-accent"
            style={{ width: `${row.lessonsTotal ? Math.round((row.lessonsDone / row.lessonsTotal) * 100) : 0}%` }}
          />
        </div>
        <div className="mt-1 text-xs text-ink-soft">{lessonsText(row)}</div>
      </td>
    );
  }
  const activityCell = (row: ClientRow) => (
    <td className="whitespace-nowrap px-5 py-3.5 text-xs text-ink-faint">
      {row.lastActive ? day(row.lastActive) : `Started ${day(row.createdAt)}`}
    </td>
  );
  const headCells = (cols: string[]) => (
    <thead>
      <tr className="border-b border-border-soft bg-bg text-xs font-bold uppercase font-caption tracking-wide text-ink-faint">
        {cols.map((c) => (
          <th key={c} className="px-5 py-3">
            {c}
          </th>
        ))}
      </tr>
    </thead>
  );
  // One setup table: the active ones show their hours (when they have a
  // plan) and subscription.
  function setupTable(rows: ClientRow[], withHours: boolean, empty: string) {
    const cols = ["Name", "Stage & section", "Progress", ...(withHours ? ["Hours"] : []), "Subscription", "Last activity"];
    return (
      <div className="overflow-x-auto rounded-xl border border-border bg-surface">
        <table className="w-full min-w-[760px] text-left text-sm">
          {headCells(cols)}
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b border-border-soft align-top last:border-0">
                {clientNameCell(row)}
                {stageCell(row)}
                {progressCell(row)}
                {withHours && <td className="px-5 py-3.5 text-ink-soft">{hoursText(row)}</td>}
                <td className="px-5 py-3.5">
                  <SubscriptionStatus
                    accountId={row.id}
                    accountName={row.name}
                    subscription={row.subscription}
                    freeUntil={row.freeUntil}
                    comped={row.comped}
                  />
                </td>
                {activityCell(row)}
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td className="px-5 py-6 text-sm text-ink-soft" colSpan={cols.length}>
                  {empty}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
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

  return (
    <main className="px-4 py-7 sm:px-6 sm:py-9 lg:px-12">
      <h1 className="mb-5 font-display text-2xl font-bold text-navy">Setups</h1>
      {tabs}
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
            {auditTiles.map(([label, value]) =>
              label === "Revenue" ? (
                <details key={label} className="relative">
                  <summary className="cursor-pointer list-none rounded-lg border border-border bg-surface px-3 py-2 hover:border-accent [&::-webkit-details-marker]:hidden">
                    <div className="font-caption text-[10px] font-semibold uppercase tracking-wide text-ink-faint">{label}</div>
                    <div className="font-display text-lg font-bold leading-tight text-ink">{value}</div>
                  </summary>
                  <div className="absolute right-0 z-20 mt-1 w-72 rounded-lg border border-border bg-surface p-3 shadow-lg">
                    <div className="mb-2 text-xs font-semibold text-ink">Revenue by client</div>
                    {revenueByAudit.length === 0 ? (
                      <p className="text-xs text-ink-faint">Nothing paid yet.</p>
                    ) : (
                      <ul className="flex flex-col gap-1.5 text-sm">
                        {revenueByAudit.map((r) => (
                          <li key={r.id} className="flex justify-between gap-3">
                            <Link href={`/admin/audits/${r.id}`} className="min-w-0 truncate text-ink hover:text-accent">
                              {r.name}
                            </Link>
                            <span className="shrink-0 font-semibold text-ink">{usd(r.amount)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    <p className="mt-2 border-t border-border-soft pt-2 text-[11px] text-ink-faint">Audit fee (if paid) plus any upsell.</p>
                  </div>
                </details>
              ) : (
                <div key={label} className="rounded-lg border border-border bg-surface px-3 py-2">
                  <div className="font-caption text-[10px] font-semibold uppercase tracking-wide text-ink-faint">{label}</div>
                  <div className="font-display text-lg font-bold leading-tight text-ink">{value}</div>
                </div>
              ),
            )}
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

      <section id="existing" className="mt-9">
        <UrlDetails param="existing" open={existingOpen === "open"}>
          <summary className="cursor-pointer">
            <h2 className="inline font-display text-lg font-bold text-ink">
              Existing OTC Setups ({existingRows.length})
            </h2>
            {/* Copies the Existing OTC Setup page's link (to send people). */}
            <span className="ml-1.5 inline-block align-middle" title="Copy the Existing OTC Setup page link">
              <CopyIcon text={`${await siteOrigin()}/existing-setup`} />
            </span>
            <p className="mt-1 text-sm text-ink-soft">
              Clients who signed up from the audit, by plan. Finished and cancelled ones are at the bottom.
            </p>
          </summary>
          <div className="mt-4 flex flex-col gap-6">
            {clientGroups.map((group) => (
              <div key={group.label}>
                <div className="mb-2 flex items-center gap-2">
                  <h3 className="text-xs font-bold uppercase font-caption tracking-wide text-ink-faint">
                    {group.label} ({group.rows.length})
                  </h3>
                  {(group.tier === "custom" || group.tier === "diy") && (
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
                  )}
                </div>
                {setupTable(group.rows, group.tier !== "free", "No clients yet.")}
              </div>
            ))}
          </div>
        </UrlDetails>
      </section>

      <section className="mt-9">
        <UrlDetails param="new" open={newOpen === "open"}>
          <summary className="cursor-pointer">
            <h2 className="inline font-display text-lg font-bold text-ink">
              New OTC Setups ({newRows.length})
            </h2>
            {/* Copies the New OTC Setup page's link (to send people). */}
            <span className="ml-1.5 inline-block align-middle" title="Copy the New OTC Setup page link">
              <CopyIcon text={`${await siteOrigin()}/new-setup`} />
            </span>
            <p className="mt-1 text-sm text-ink-soft">
              Founding members being set up, with the applications still to decide on above them.
            </p>
          </summary>
          <div className="mt-4 flex flex-col gap-6">
            <div>
              <h3 className="mb-2 text-xs font-bold uppercase font-caption tracking-wide text-ink-faint">
                Applications ({foundingApps?.length ?? 0})
              </h3>
              <p className="mb-2 text-xs text-ink-soft">
                From the founding group form. Click one to see their answers. Won moves them to won leads (and here once
                they sign up); Lost files them under archived leads.
              </p>
              <FoundingMembers
                apps={(foundingApps ?? []).map((a) => ({ ...a, answers: (a.answers ?? {}) as Record<string, string> }))}
              />
            </div>
            <div>
              <h3 className="mb-2 text-xs font-bold uppercase font-caption tracking-wide text-ink-faint">
                Being set up ({newRows.length})
              </h3>
              {setupTable(newRows, true, "No new setups in progress.")}
            </div>
          </div>
        </UrlDetails>
      </section>

      <section className="mt-9">
        <UrlDetails param="finished" open={finishedOpen === "open"}>
          <summary className="cursor-pointer">
            <h2 className="inline font-display text-lg font-bold text-ink">Finished or cancelled ({finishedRows.length})</h2>
            <p className="mt-1 text-sm text-ink-soft">Setups that were completed or cancelled, most recent first.</p>
          </summary>
          <div className="mt-4 overflow-x-auto rounded-xl border border-border bg-surface">
            <table className="w-full min-w-[760px] text-left text-sm">
              {headCells(["Name", "Type", "Progress", "Hours", "How it ended", "Last activity"])}
              <tbody>
                {finishedRows.map((row) => (
                  <tr key={row.id} className="border-b border-border-soft align-top last:border-0">
                    {clientNameCell(row)}
                    <td className="px-5 py-3.5">
                      <span
                        className={`rounded-full px-2.5 py-1 text-[11px] font-bold font-caption tracking-wide ${
                          row.type === "new" ? "bg-accent-soft text-accent" : "bg-gold/20 text-navy"
                        }`}
                      >
                        {row.type === "new" ? "NEW" : "EXISTING"}
                      </span>
                    </td>
                    {progressCell(row)}
                    <td className="px-5 py-3.5 text-ink-soft">{hoursText(row)}</td>
                    <td className="px-5 py-3.5 text-xs text-ink-soft">
                      {row.status === "churned" ? "Cancelled" : "Completed"}
                      {row.daysToComplete !== null && row.status !== "churned" && ` in ${row.daysToComplete} days`}
                      {(row.outcome || row.cancelReason) && (
                        <span className="mt-0.5 block text-ink-faint">{row.outcome || row.cancelReason}</span>
                      )}
                    </td>
                    {activityCell(row)}
                  </tr>
                ))}
                {finishedRows.length === 0 && (
                  <tr>
                    <td className="px-5 py-6 text-sm text-ink-soft" colSpan={6}>
                      None yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </UrlDetails>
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

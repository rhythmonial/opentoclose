import Link from "next/link";
import { PRICE_OFFER_LABELS } from "@/lib/pricing";
import { ABBREVIATION_TO_FULL } from "@/lib/usStates";
import { formatPhone } from "@/lib/phone";
import { notFound } from "next/navigation";
import ReactMarkdown from "react-markdown";
import { createClient } from "@/lib/supabase/server";
import { LogHoursButton } from "@/components/LogHoursButton";
import { TechSupportButton } from "@/components/TechSupportButton";
import { StepOwnerIcon } from "@/components/StepOwnerIcon";
import { TimerButton } from "@/components/TimerButton";
import {
  effectiveOwner,
  type EngagementType,
  type PlanType,
} from "@/lib/stepOwnership";
import {
  approveSubmission,
  returnSubmission,
  markStaffStepComplete,
  markUpgraded,
  updatePriceOffer,
  updateSetupPath,
} from "../../actions";
import { ConfirmDeleteButton } from "@/components/ConfirmDeleteButton";
import { FitText } from "@/components/FitText";
import { OffboardingSection } from "@/app/dashboard/offboarding/OffboardingSection";
import { logHours, logTimedHours, deleteClientAccount, deleteHoursLog, markOnboarded } from "./actions";
import { AddTeamMemberButton } from "./AddTeamMemberButton";
import { UrlDetails } from "@/components/UrlDetails";
import { addAuditMembers } from "@/lib/auditClient";
import { loadAuditChecklist } from "@/lib/auditChecklistServer";
import { reportTodos, type ReportTodo, type ReportTodoStep } from "@/lib/reportChecklist";
import { INITIATION_STEP_KEY } from "@/lib/existingInitiation";
import { CopyAccessLink } from "@/components/CopyAccessLink";
import { accountLots, nextExpiring } from "@/lib/hourLots";
import { welcomeLinkUserIds } from "@/lib/accessLinks";
import { HEALTH_LESSON_KEY, HEALTH_STEP_KEY, healthFields, healthProgress, type HealthField } from "@/lib/healthNumbers";
import { HealthNumbers } from "./HealthNumbers";
import { ReportTodoItem } from "@/app/configurator/report_checklist/ReportTodoItem";
import { cleanReport } from "@/lib/auditReport";
import { createAdminClient } from "@/lib/supabase/admin";
import { diffBlanks, matchDocs } from "@/lib/docMatch";
import type { ContractBlank } from "@/lib/contractBlanks";
import { applyLibraryDoc, promoteToLibrary, startFromLibraryDoc, updateAccountDetails } from "@/app/dashboard/documents/actions";
import { LIBRARY_CATEGORIES } from "@/lib/documentLibrary";
import { ConfirmSubmitButton } from "@/components/ConfirmSubmitButton";
import { InitiationSummary } from "@/components/InitiationSummary";
import { inUploadOrder } from "@/lib/docOrder";
import { fieldsLeft } from "@/app/configurator/upload_your_contract_docs/load";
import { signSupportAttachments } from "@/lib/signSupportAttachments";
import {
  AttachmentList,
  SupportStatusBadge,
  SupportThread,
  type SupportMessage,
} from "@/components/SupportThread";

const STEP_STATUS_LABEL: Record<string, string> = {
  not_started: "Not Started",
  in_progress: "In Progress",
  submitted: "Submitted",
  returned: "Needs Changes",
  approved: "Complete",
  locked: "Locked",
};

const ROLE_LABEL: Record<string, string> = {
  client_owner: "Owner",
  client_admin: "Admin",
};

export default async function ClientDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; ticket?: string; libmsg?: string; libok?: string } & Record<string, string | undefined>>;
}) {
  const { id } = await params;
  const allParams = await searchParams;
  const { error, ticket: openedTicket, libmsg, libok } = allParams;
  // Which collapsible parts are open (?<param>=open), so a reload keeps them.
  const isOpen = (k: string) => allParams[k] === "open";
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: viewer } = user
    ? await supabase.from("profiles").select("role").eq("id", user.id).single()
    : { data: null };
  const canDelete = viewer?.role === "dev";

  const { data: account } = await supabase
    .from("client_accounts")
    .select("*")
    .eq("id", id)
    .single();

  if (!account) {
    notFound();
  }

  const [{ data: loadedMembers }, { data: allSteps }, { data: auditChoices }] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, role, email, name, first_name, last_name, phone, first_login_at")
      .eq("client_account_id", id)
      .order("created_at"),
    supabase
      .from("setup_steps")
      .select("*")
      .eq("path", account.setup_path ?? "custom")
      .order("sort_order"),
    // Audits this account could be the result of.
    supabase
      .from("audit_requests")
      .select("id, name, team_name, client_account_id, created_at")
      .or(`client_account_id.is.null,client_account_id.eq.${id}`)
      .order("created_at", { ascending: false }),
  ]);
  const linkedAudit = (auditChoices ?? []).find((a) => a.client_account_id === id) ?? null;

  // An existing setup with no one on its team yet: bring in the audit's
  // people (whoever asked for it, and the team owner).
  let members = loadedMembers;
  if (canDelete && account.setup_path === "existing" && linkedAudit && (members ?? []).length === 0) {
    await addAuditMembers(createAdminClient(), id, linkedAudit.id);
    ({ data: members } = await supabase
      .from("profiles")
      .select("id, role, email, name, first_name, last_name, phone, first_login_at")
      .eq("client_account_id", id)
      .order("created_at"));
  }

  // An existing setup's lessons show what their audit report says for that
  // part of the setup (struck through when it's off the plan), and Health
  // Analysis its Start and End numbers.
  type ReportItem = { todo: ReportTodo; checked: boolean; skipped: boolean; note: string };
  const reportByLesson = new Map<string, ReportItem[]>();
  let health: HealthField[] = [];
  let reportSteps: ReportTodoStep[] = [];
  let reportAuditId: string | null = null;
  const initiationAnswers: Record<string, "confirm" | "deny"> = {};
  let initiatedAt: string | null = null;
  let healthValues: Record<string, string> = {};
  if (account.setup_path === "existing" && linkedAudit) {
    const admin = createAdminClient();
    const [{ data: auditRow }, { data: planChecks }, checklist] = await Promise.all([
      admin.from("audit_requests").select("report").eq("id", linkedAudit.id).single(),
      admin
        .from("client_setup_checks")
        .select("step_key, checked, skipped, notes")
        .eq("client_account_id", id)
        .in("step_key", ["report_checklist", HEALTH_STEP_KEY, INITIATION_STEP_KEY]),
      loadAuditChecklist(),
    ]);
    const plan = (planChecks ?? []).find((c) => c.step_key === "report_checklist");
    const skipped = new Set(plan?.skipped ?? []);
    const ticked = new Set(plan?.checked ?? []);
    const notes = (plan?.notes ?? {}) as Record<string, string>;
    const values = cleanReport(auditRow?.report).checklist;
    reportSteps = reportTodos(values, checklist);
    reportAuditId = linkedAudit.id;
    for (const step of reportSteps)
      for (const sec of step.sections) {
        const list = reportByLesson.get(sec.lessonKey) ?? [];
        list.push(
          ...sec.todos.map((t) => ({ todo: t, checked: ticked.has(t.key), skipped: skipped.has(t.key), note: notes[t.key] ?? "" })),
        );
        reportByLesson.set(sec.lessonKey, list);
      }
    health = healthFields(checklist, values);
    const init = (planChecks ?? []).find((c) => c.step_key === INITIATION_STEP_KEY);
    for (const k of init?.checked ?? []) initiationAnswers[k] = "confirm";
    for (const k of init?.skipped ?? []) initiationAnswers[k] = "deny";
    initiatedAt = ((init?.notes ?? {}) as Record<string, string>).submitted_at ?? null;
    healthValues = ((planChecks ?? []).find((c) => c.step_key === HEALTH_STEP_KEY)?.notes ?? {}) as Record<string, string>;
  }
  const reportFor = (st: { key: string }) => reportByLesson.get(st.key) ?? [];
  const healthFor = (st: { key: string }) => (st.key === HEALTH_LESSON_KEY ? health : []);
  // An existing setup skips lessons with nothing in them yet (no
  // instructions, report items or health numbers).
  const steps = (allSteps ?? []).filter(
    (st) =>
      account.setup_path !== "existing" ||
      st.step_type !== "lesson" ||
      Boolean(st.instructions?.trim()) ||
      reportFor(st).length > 0 ||
      healthFor(st).length > 0,
  );

  const owner = (members ?? []).find((m) => m.role === "client_owner") ?? members?.[0];
  // Who's signed up (has signed in), and who's been sent an invite or a
  // sign-up link (people added from our end haven't).
  const invitedIds = new Set<string>();
  const signedUpIds = new Set<string>();
  if (canDelete) {
    const admin = createAdminClient();
    const linked = await welcomeLinkUserIds(admin, (members ?? []).map((m) => m.id));
    await Promise.all(
      (members ?? []).map(async (m) => {
        const { data } = await admin.auth.admin.getUserById(m.id);
        if (m.first_login_at || data.user?.last_sign_in_at) signedUpIds.add(m.id);
        else if (data.user?.invited_at || linked.has(m.id)) invitedIds.add(m.id);
      }),
    );
  }
  const memberIds = (members ?? []).map((m) => m.id);

    // Lessons they asked our team to set up: open ones are starred below;
  // every one they've requested is what hours get logged against.
  const { data: setUpRequests } = await supabase
    .from("setup_requests")
    .select("step_id, done_at")
    .eq("client_account_id", id);
  const requestedStepIds = new Set(
    (setUpRequests ?? []).filter((r) => !r.done_at).map((r) => r.step_id),
  );
  const everRequestedStepIds = new Set((setUpRequests ?? []).map((r) => r.step_id));

  const { data: ticketRows } = memberIds.length
    ? await supabase
        .from("support_tickets")
        .select("id, client_id, subject, status, step_id, created_at")
        .in("client_id", memberIds)
        .order("created_at")
    : { data: [] };
  // Their questions still in play (waiting on us, or answered and waiting
  // on them), plus the one opened from the Clients page; waiting first.
  const supportTickets = (ticketRows ?? [])
    .filter((t) => t.status !== "closed" || t.id === openedTicket)
    .sort((a, b) => Number(b.status === "open") - Number(a.status === "open"));
  const openQuestionCount = supportTickets.filter((t) => t.status === "open").length;
  const { data: supportMessages } = supportTickets.length
    ? await supabase
        .from("support_messages")
        .select("id, ticket_id, author_id, body, created_at, attachments")
        .in(
          "ticket_id",
          supportTickets.map((t) => t.id),
        )
        .order("created_at")
    : { data: [] };
  const attachmentsByMessage = await signSupportAttachments(supportMessages ?? []);

  const [
    { data: statuses },
    { data: submissions },
    { data: hoursLog },
    { data: initiation },
    { data: stepPurchases },
    { data: otcCredentials },
  ] =
    await Promise.all([
      owner
        ? supabase
            .from("client_step_status")
            .select("step_id, status, updated_at")
            .eq("client_id", owner.id)
        : Promise.resolve({ data: [] }),
      owner
        ? supabase
            .from("submissions")
            .select("*")
            .eq("client_id", owner.id)
            .order("submitted_at", { ascending: false })
        : Promise.resolve({ data: [] }),
      memberIds.length > 0
        ? supabase
            .from("hours_log")
            .select("*")
            .in("client_id", memberIds)
            .order("logged_date", { ascending: false })
        : Promise.resolve({ data: [] }),
      owner
        ? supabase
            .from("setup_initiation")
            .select("*")
            .eq("client_id", owner.id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      owner
        ? supabase
            .from("payments")
            .select("step_id")
            .eq("client_id", owner.id)
            .eq("kind", "step")
        : Promise.resolve({ data: [] }),
      owner
        ? supabase
            .from("otc_credentials")
            .select("password")
            .eq("client_id", owner.id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

  // Contract PDFs the client uploaded, with links that work for an hour.
  const { data: contractDocs } = await supabase
    .from("contract_documents")
    .select("*")
    .eq("client_account_id", account.id)
    .order("created_at");
  const { data: contractUrls } =
    contractDocs && contractDocs.length > 0
      ? await supabase.storage
          .from("contract-docs")
          .createSignedUrls(
            contractDocs.map((d) => d.storage_path),
            60 * 60,
          )
      : { data: [] };
  const contractUrlByPath = new Map(
    (contractUrls ?? []).map((u) => [u.path, u.signedUrl] as const),
  );

  // Library forms that could apply to this account: its state's association
  // forms and its brokerage's forms.
  const brokerageKey = (account.brokerage ?? "").trim().toLowerCase();
  const { data: libraryAll } = canDelete
    ? await supabase.from("document_library").select("id, scope, state, brokerage, name, version, page_count, blank_count, file_hash, blanks").order("name")
    : { data: [] };
  const libraryForAccount = (libraryAll ?? []).filter((l) =>
    l.scope === "state"
      ? !!account.state && l.state === account.state.toUpperCase()
      : !!brokerageKey && (l.brokerage ?? "").trim().toLowerCase() === brokerageKey,
  );

  // Brokerages to pick from: every one on an account or a saved form.
  const { data: brokerageRows } = canDelete
    ? await supabase.from("client_accounts").select("brokerage").not("brokerage", "is", null)
    : { data: [] };
  const brokerageOptions = [
    ...new Map(
      [...(brokerageRows ?? []).map((r) => r.brokerage), ...(libraryAll ?? []).map((l) => l.brokerage)]
        .map((b) => (b ?? "").trim())
        .filter(Boolean)
        .map((b) => [b.toLowerCase(), b] as const),
    ).values(),
  ].sort((a, b) => a.localeCompare(b));

  const purchasedStepIds = new Set(
    (stepPurchases ?? []).map((p) => p.step_id).filter(Boolean),
  );

  const statusByStepId = new Map((statuses ?? []).map((s) => [s.step_id, s.status]));
  // What's done out of what's to do: for an existing setup, each report
  // item on the plan counts (a lesson without any counts as one); otherwise
  // each lesson.
  const progressOf = (list: { id: string; key: string }[]) => {
    let done = 0;
    let total = 0;
    for (const st of list) {
      const items = account.setup_path === "existing" ? reportFor(st).filter((r) => !r.skipped) : [];
      const nums = account.setup_path === "existing" ? healthProgress(healthFor(st), healthValues) : { done: 0, total: 0 };
      if (items.length || nums.total) {
        total += items.length + nums.total;
        done += items.filter((r) => r.checked).length + nums.done;
      } else {
        total += 1;
        if (statusByStepId.get(st.id) === "approved") done += 1;
      }
    }
    return { done, total };
  };
  // The tile: an existing setup counts its report items, as the checklist's
  // progress bar does; other setups count lessons.
  const tasksProgress = (() => {
    if (account.setup_path !== "existing") return progressOf(steps ?? []);
    const items = [...reportByLesson.values()].flat().filter((r) => !r.skipped);
    return { done: items.filter((r) => r.checked).length, total: items.length };
  })();
  const latestSubmissionByStep = new Map(
    (submissions ?? []).map((s) => [s.step_id, s]),
  );

  const stepTitleById = new Map((steps ?? []).map((st) => [st.id, st.title]));
  // A teammate's name and phone: from the invite form, else (for the
  // owner) their setup form, else their profile's full name split at the
  // first space.
  const memberDetails = (m: {
    id: string;
    name: string | null;
    first_name: string | null;
    last_name: string | null;
    phone: string | null;
  }) => {
    const [first = "", ...rest] = (m.name ?? "").trim().split(/\s+/);
    const fromForm = m.id === owner?.id ? initiation : null;
    return {
      first: m.first_name?.trim() || fromForm?.first_name?.trim() || first,
      last: m.last_name?.trim() || fromForm?.last_name?.trim() || rest.join(" "),
      phone: m.phone?.trim() || fromForm?.cell_phone?.trim() || "",
    };
  };
  const hoursUsed = (hoursLog ?? []).reduce((sum, h) => sum + Number(h.hours), 0);
  const engagementType = (initiation?.engagement_type ?? "free") as EngagementType;
  const hoursExpiring = nextExpiring(await accountLots(createAdminClient(), account.id));
  // The title: the person (owner, else whoever the audit was for), with the
  // business after it.
  const ownerPerson = owner ? memberDetails(owner) : null;
  const clientName =
    [ownerPerson?.first, ownerPerson?.last].filter(Boolean).join(" ").trim() || linkedAudit?.name?.trim() || "";
  // Under the title: the team, owner first.
  const teamNames = [owner, ...(members ?? []).filter((m) => m !== owner)]
    .filter((m): m is NonNullable<typeof m> => Boolean(m))
    .map((m) => {
      const d = memberDetails(m);
      return [d.first, d.last].filter(Boolean).join(" ").trim() || m.email;
    })
    .filter(Boolean);
  // Onboarding: when they paid (their first hours or subscription), the
  // owner signed up, and their setup initiation came in.
  const adminDb = createAdminClient();
  const [{ data: firstLot }, { data: firstSub }, ownerAuth] = await Promise.all([
    adminDb.from("hour_lots").select("purchased_at").eq("client_account_id", account.id).order("purchased_at").limit(1).maybeSingle(),
    adminDb.from("subscriptions").select("created_at").eq("client_account_id", account.id).order("created_at").limit(1).maybeSingle(),
    owner && !owner.first_login_at ? adminDb.auth.admin.getUserById(owner.id) : Promise.resolve(null),
  ]);
  const paidAt = [firstLot?.purchased_at, firstSub?.created_at].filter((x): x is string => Boolean(x)).sort()[0] ?? null;
  const registeredAt = owner?.first_login_at ?? ownerAuth?.data.user?.last_sign_in_at ?? null;
  const setupInitiatedAt = account.setup_path === "existing" ? initiatedAt : (initiation?.created_at ?? null);
  const longDate = (iso: string) =>
    new Date(iso).toLocaleDateString("en-US", { month: "2-digit", day: "2-digit", year: "numeric", timeZone: "America/New_York" });
  const trim2 = (n: number) => String(Number(n.toFixed(2)));
  // Staff always see the full task list for a client regardless of plan;
  // free clients follow the DIY rules.
  const ownershipPlan: PlanType = engagementType === "custom" ? "custom" : "diy";

  const phases = Array.from(new Set((steps ?? []).map((s) => s.phase ?? "General")));
  const sortedSteps = (steps ?? [])
    .slice()
    .sort((a, b) => a.sort_order - b.sort_order);

  // Only the pillars they've reached: everything up to the one they're on
  // (the first with an unfinished step), plus any later pillar where
  // they've already finished or sent in a step (just opening a lesson
  // doesn't count). Later pillars show once they get there.
  // Lessons that are off don't count toward where they are.
  const nextStep = sortedSteps.find(
    (st) => st.is_published && statusByStepId.get(st.id) !== "approved",
  );
  const currentIndex = nextStep
    ? phases.indexOf(nextStep.phase ?? "General")
    : phases.length - 1;
  const progressed = new Set(["approved", "submitted", "returned"]);
  const startedPhases = new Set(
    sortedSteps
      .filter(
        (st) => progressed.has(statusByStepId.get(st.id) ?? "") || requestedStepIds.has(st.id),
      )
      .map((st) => st.phase ?? "General"),
  );
  const visiblePhases = phases.filter(
    (phase, i) => i <= currentIndex || startedPhases.has(phase),
  );
  const hiddenPhaseCount = phases.length - visiblePhases.length;

  return (
    <main className="px-4 py-7 sm:px-6 sm:py-9 lg:px-12">
      <Link href="/dashboard/setups" className="text-sm font-medium text-accent">
        &larr; Back to setups
      </Link>

      {error && (
        <div className="mt-4 rounded-lg border border-danger/30 bg-danger/5 px-4 py-2.5 text-sm text-danger">
          {error}
        </div>
      )}

      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-3">
            <FitText text={account.name} className="font-display font-bold text-ink" />
            {canDelete && (members ?? []).length > 0 && (
              <a
                href={`/portal?as=${account.id}`}
                target="_blank"
                rel="noopener noreferrer"
                title="View as the client sees it"
                aria-label="View as the client sees it"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface text-ink-soft hover:text-accent"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
              </a>
            )}
            <TechSupportButton
              openCount={openQuestionCount}
              defaultOpen={Boolean(openedTicket)}
            >
              {supportTickets.length === 0 ? (
                <p className="px-5 py-6 text-sm text-ink-soft">
                  No questions from this client right now.
                </p>
              ) : (
            <div className="divide-y divide-border">
              {supportTickets.map((t) => {
                const asker = (members ?? []).find((m) => m.id === t.client_id);
                const stepTitle = t.step_id
                  ? (steps ?? []).find((s) => s.id === t.step_id)?.title
                  : undefined;
                const messages: SupportMessage[] = (supportMessages ?? [])
                  .filter((m) => m.ticket_id === t.id)
                  .map((m) => ({
                    id: m.id,
                    body: m.body,
                    created_at: m.created_at,
                    fromStaff: m.author_id !== t.client_id,
                    attachments: attachmentsByMessage.get(m.id),
                  }));
                // Their question up top; the thread below is the replies.
                const [question, ...replies] = messages;
                return (
                  <div key={t.id} className="px-5 py-4">
                    <div className="mb-3 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-bold uppercase font-caption tracking-wide text-ink-faint">
                          Subject
                        </div>
                        <div className="font-semibold text-ink">{t.subject}</div>
                        <div className="mt-0.5 text-xs text-ink-faint">
                          {asker?.email ?? "Client"}
                          {stepTitle && <> &middot; {stepTitle}</>} &middot; asked{" "}
                          {new Date(t.created_at).toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                          })}
                        </div>
                      </div>
                      <SupportStatusBadge status={t.status} />
                    </div>
                    {question && (
                      <div className="mb-3">
                        <div className="text-xs font-bold uppercase font-caption tracking-wide text-ink-faint">
                          Question
                        </div>
                        <p className="mt-1 whitespace-pre-wrap rounded-lg border border-border-soft bg-bg px-4 py-3 text-sm text-ink">
                          {question.body}
                        </p>
                        <AttachmentList attachments={question.attachments} />
                      </div>
                    )}
                    <SupportThread
                      ticketId={t.id}
                      status={t.status}
                      messages={replies}
                      viewerIsStaff
                      clientLabel={asker?.email ?? account.name}
                    />
                  </div>
                );
              })}
            </div>
              )}
            </TechSupportButton>
          </div>
          {(teamNames.length > 0 || clientName) && (
            <p className="mt-0.5 text-xs text-ink-soft">{teamNames.length > 0 ? teamNames.join(", ") : clientName}</p>
          )}
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-border bg-surface p-4 sm:p-5">
          <div className="text-sm text-ink-soft">
            {Math.max(0, Number(account.hours_purchased) - hoursUsed).toFixed(2)} Hours
          </div>
          <div className="mt-1 font-display text-xl font-bold text-ink">
            {trim2(hoursUsed)}/{trim2(Number(account.hours_purchased))}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-surface p-4 sm:p-5">
          <div className="text-sm text-ink-soft">Tasks complete</div>
          <div className="mt-1 font-display text-xl font-bold text-ink">
            {tasksProgress.done}
            {" / "}
            {tasksProgress.total}
          </div>
        </div>
      </div>

      {/* Everything about the client, out of the way of their setup. */}
      {account.unassigned && (
        <form action={updateSetupPath} className="mt-6 flex flex-wrap items-center gap-2 rounded-xl border border-danger/30 bg-danger/5 px-5 py-3 text-sm">
          <input type="hidden" name="account_id" value={account.id} />
          <span className="font-semibold text-danger">Unassigned:</span>
          <span className="text-ink-soft">they paid through a payment link and weren&rsquo;t on the site yet. Pick their setup:</span>
          <select name="setup_path" required defaultValue="" className="rounded-md border border-border bg-surface px-2 py-1 text-sm text-ink">
            <option value="" disabled>
              Choose one
            </option>
            <option value="custom">New Setup</option>
            <option value="existing">Existing Setup</option>
          </select>
          <button type="submit" className="rounded-md bg-accent px-3 py-1 text-xs font-semibold text-white">
            Save
          </button>
        </form>
      )}

      <UrlDetails param="client-details" open={isOpen("client-details") || Boolean(libmsg || libok)} className="mt-9">
        <summary className="cursor-pointer font-display text-lg font-bold text-ink">Client Details</summary>

      {initiation?.upgrade_requested_at && owner && (
        <div className="mt-5 flex flex-col items-start gap-3 rounded-xl border border-accent-soft bg-accent-soft/40 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div>
            <div className="text-sm font-bold text-ink">
              Wants to upgrade to Setup
            </div>
            <div className="text-xs text-ink-soft">
              Requested{" "}
              {new Date(initiation.upgrade_requested_at).toLocaleDateString(
                "en-US",
                { month: "short", day: "numeric", year: "numeric" },
              )}
            </div>
          </div>
          <form action={markUpgraded}>
            <input type="hidden" name="client_id" value={owner.id} />
            <button
              type="submit"
              className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white"
            >
              Mark as Upgraded
            </button>
          </form>
        </div>
      )}

      <details open={Boolean(libmsg || libok) || undefined} className="mt-4 rounded-xl border border-border bg-surface">
        <summary className="flex cursor-pointer flex-wrap items-baseline justify-between gap-2 px-5 py-3.5">
          <span className="text-[15px] font-bold text-ink">
            Contract Documents ({contractDocs?.length ?? 0})
          </span>
          <span className="text-xs text-ink-faint">
            {contractDocs && contractDocs.length > 0
              ? `${contractDocs.filter((d) => fieldsLeft(d) === 0).length} of ${contractDocs.length} completed`
              : "None uploaded yet"}
          </span>
        </summary>
        {(libmsg || libok) && (
          <div
            className={`border-t border-border-soft px-5 py-3 text-sm font-semibold ${
              libmsg ? "bg-danger/10 text-danger" : "bg-success-soft text-success"
            }`}
          >
            {libmsg ?? libok}
          </div>
        )}
      {canDelete && (
        <form
          action={updateAccountDetails}
          className="flex flex-wrap items-center gap-2 border-t border-border-soft px-5 py-3 text-sm"
        >
          <input type="hidden" name="account_id" value={account.id} />
          <label htmlFor="acct_state" className="font-semibold text-ink">
            State
          </label>
          <select
            id="acct_state"
            name="state"
            defaultValue={(account.state ?? "").toUpperCase()}
            className="rounded-md border border-border bg-bg px-2 py-1 text-sm text-ink"
          >
            <option value="">Choose a state</option>
            {Object.entries(ABBREVIATION_TO_FULL)
              .sort((a, b) => a[1].localeCompare(b[1]))
              .map(([code, name]) => (
                <option key={code} value={code}>
                  {name}
                </option>
              ))}
          </select>
          <label htmlFor="acct_brokerage" className="font-semibold text-ink">
            Brokerage
          </label>
          <input
            id="acct_brokerage"
            name="brokerage"
            defaultValue={account.brokerage ?? ""}
            list="brokerage-options"
            autoComplete="off"
            placeholder="Type to search or add one"
            className="w-56 rounded-md border border-border bg-bg px-2 py-1 text-sm text-ink"
          />
          <datalist id="brokerage-options">
            {brokerageOptions.map((b) => (
              <option key={b} value={b} />
            ))}
          </datalist>
          <button type="submit" className="rounded-md bg-accent px-3 py-1 text-xs font-semibold text-white">
            Save
          </button>
          <span className="text-xs text-ink-faint">Picks which saved documents apply to their contracts.</span>
        </form>
      )}
        {contractDocs && contractDocs.length > 0 && (
          <div className="flex flex-col gap-3 border-t border-border-soft px-5 py-4">
            {/* Each opens on its page in Upload Your Contracts (/doc1, /doc2…). */}
            {inUploadOrder(contractDocs).map((doc, i) => {
              const url = contractUrlByPath.get(doc.storage_path);
              return (
                <div
                  key={doc.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3"
                >
                  <Link
                    href={`/configurator/upload_your_contract_docs/doc${i + 1}?client=${account.id}`}
                    className="min-w-0 hover:text-accent"
                  >
                    <span className="block truncate text-sm font-semibold text-ink">{doc.file_name}</span>
                    <span className="block text-xs text-ink-faint">
                      {doc.page_count ?? 0} page{doc.page_count === 1 ? "" : "s"} &middot; Uploaded{" "}
                      {new Date(doc.created_at).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </span>
                  </Link>
                  <span className="flex items-center gap-3">
                    {doc.is_scanned ? (
                      <span className="rounded-full bg-warning-soft px-2.5 py-0.5 text-xs font-semibold text-warning">
                        Scanned copy
                      </span>
                    ) : fieldsLeft(doc) === 0 ? (
                      <span className="rounded-full bg-success-soft px-2.5 py-0.5 text-xs font-semibold text-success">
                        Completed
                      </span>
                    ) : (
                      <span className="rounded-full bg-danger/10 px-2.5 py-0.5 text-xs font-semibold text-danger">
                        {fieldsLeft(doc)} field{fieldsLeft(doc) === 1 ? " needs" : "s need"} a field type
                      </span>
                    )}
                    {url && (
                      <a href={url} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-accent">
                        Open PDF
                      </a>
                    )}
                    <Link
                      href={`/configurator/upload_your_contract_docs/doc${i + 1}?client=${account.id}`}
                      className="text-xs font-semibold text-accent"
                    >
                      Review &rsaquo;
                    </Link>
                  </span>
                  {canDelete && !doc.is_scanned && (
                    <div className="flex basis-full flex-wrap items-center gap-x-4 gap-y-2 border-t border-border-soft pt-2">
                      {libraryForAccount
                        .map((l) => ({
                          l,
                          m: matchDocs(
                            { blanks: (doc.blanks ?? []) as ContractBlank[], page_count: doc.page_count, file_hash: doc.file_hash },
                            { blanks: (l.blanks ?? []) as ContractBlank[], page_count: l.page_count, file_hash: l.file_hash },
                          ),
                        }))
                        .filter((x) => x.m)
                        .sort((p, q) => q.m!.score - p.m!.score)
                        .slice(0, 2)
                        .map(({ l, m }) => (
                          <form
                            key={l.id}
                            action={m!.kind === "same" ? applyLibraryDoc : startFromLibraryDoc}
                            className="flex flex-wrap items-center gap-2"
                          >
                            <input type="hidden" name="document_id" value={doc.id} />
                            <input type="hidden" name="library_id" value={l.id} />
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                m!.kind === "same" ? "bg-success-soft text-success" : "bg-warning-soft text-warning"
                              }`}
                            >
                              {m!.kind === "same"
                                ? `Matches saved form: ${l.name}${l.version ? ` (${l.version})` : ""}`
                                : `Close to ${l.name}${l.version ? ` (${l.version})` : ""}, ${Math.round(m!.score * 100)}% of fields match`}
                            </span>
                            {m!.kind === "close" && m!.changedPages.length > 0 && (
                              <span className="text-xs text-ink-faint">
                                Differs on page{m!.changedPages.length === 1 ? "" : "s"} {m!.changedPages.join(", ")}
                              </span>
                            )}
                            {m!.kind === "close" && (
                              <details className="basis-full">
                                <summary className="cursor-pointer text-xs font-semibold text-accent">What changed</summary>
                                {(() => {
                                  const d = diffBlanks(
                                    (doc.blanks ?? []) as ContractBlank[],
                                    (l.blanks ?? []) as ContractBlank[],
                                  );
                                  const list = (items: { page: number; name: string }[]) =>
                                    items.map((it, k) => (
                                      <li key={k}>
                                        Page {it.page}: {it.name}
                                      </li>
                                    ));
                                  return (
                                    <div className="mt-2 grid gap-3 text-xs text-ink-soft sm:grid-cols-2">
                                      <div>
                                        <div className="font-semibold text-ink">New in this upload ({d.added.length})</div>
                                        <ul className="mt-1 list-disc pl-4">{list(d.added)}</ul>
                                      </div>
                                      <div>
                                        <div className="font-semibold text-ink">
                                          In the saved form, not found here ({d.removed.length})
                                        </div>
                                        <ul className="mt-1 list-disc pl-4">{list(d.removed)}</ul>
                                      </div>
                                    </div>
                                  );
                                })()}
                              </details>
                            )}
                            <button
                              type="submit"
                              className="rounded-md border border-border px-2.5 py-1 text-xs font-semibold text-ink hover:border-accent"
                            >
                              {m!.kind === "same" ? "Use saved layout" : "Use as a starting point"}
                            </button>
                          </form>
                        ))}
                      <details>
                        <summary className="cursor-pointer text-xs font-semibold text-accent">Save to library</summary>
                        <form action={promoteToLibrary} className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                          <input type="hidden" name="document_id" value={doc.id} />
                          <select name="scope" defaultValue="state" className="rounded-md border border-border bg-bg px-2 py-1 text-ink">
                            <option value="state">State association form</option>
                            <option value="brokerage">Brokerage form</option>
                          </select>
                          <input name="state" defaultValue={account.state ?? ""} maxLength={2} placeholder="State" className="w-14 rounded-md border border-border bg-bg px-2 py-1 uppercase text-ink" />
                          <input name="brokerage" defaultValue={account.brokerage ?? ""} placeholder="Brokerage" className="w-40 rounded-md border border-border bg-bg px-2 py-1 text-ink" />
                          <input name="name" defaultValue={doc.file_name.replace(/\.pdf$/i, "")} placeholder="Form name" className="w-48 rounded-md border border-border bg-bg px-2 py-1 text-ink" />
                          <input name="form_code" placeholder="Code" className="w-20 rounded-md border border-border bg-bg px-2 py-1 text-ink" />
                          <input name="version" placeholder="Version / year" className="w-28 rounded-md border border-border bg-bg px-2 py-1 text-ink" />
                          <select name="category" defaultValue="" className="rounded-md border border-border bg-bg px-2 py-1 text-ink">
                            <option value="">Category</option>
                            {LIBRARY_CATEGORIES.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                          <label className="flex basis-full items-center gap-2 font-semibold text-ink">
                            <input type="checkbox" name="is_blank" required />
                            This is a blank form with nothing filled in
                          </label>
                          <button type="submit" className="rounded-md bg-accent px-3 py-1 font-semibold text-white">
                            Save
                          </button>
                          <span className="basis-full text-ink-faint">
                            The contract must be fully reviewed first. Brokerage forms need the brokerage; state forms need the state.
                          </span>
                        </form>
                      </details>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </details>

      <details className="mt-4 rounded-xl border border-border bg-surface">
        <summary className="flex cursor-pointer flex-wrap items-baseline justify-between gap-2 px-5 py-3.5">
          <span className="text-[15px] font-bold text-ink">Team Members ({members?.length ?? 0})</span>
        </summary>
        <div className="border-t border-border-soft px-5 py-3">
        {canDelete && (
          <div className="mb-2 flex flex-wrap items-center justify-end gap-2">
            {linkedAudit && (
              <CopyAccessLink kind="owner" auditId={linkedAudit.id} label="Copy owner-details link" className="mr-auto" />
            )}
            <AddTeamMemberButton accountId={account.id} hasOwner={(members ?? []).some((m) => m.role === "client_owner")} />
          </div>
        )}
        {(members ?? []).length === 0 ? (
          <p className="text-sm text-ink-soft">No team members yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="text-xs font-bold uppercase font-caption tracking-wide text-ink-faint">
                  <th className="py-1.5 pr-5">Role</th>
                  <th className="py-1.5 pr-5">First name</th>
                  <th className="py-1.5 pr-5">Last name</th>
                  <th className="py-1.5 pr-5">Email</th>
                  <th className="py-1.5 pr-5">Phone</th>
                  <th className="py-1.5" />
                </tr>
              </thead>
              <tbody>
                {(members ?? []).map((member) => {
                  const person = memberDetails(member);
                  return (
                    <tr key={member.id}>
                      <td className="py-1.5 pr-5 font-semibold text-ink">
                        {ROLE_LABEL[member.role] ?? member.role}
                      </td>
                      <td className="py-1.5 pr-5 text-ink">{person.first || "—"}</td>
                      <td className="py-1.5 pr-5 text-ink">{person.last || "—"}</td>
                      <td className="py-1.5 pr-5 text-ink-soft">
                        {member.email ? (
                          <a href={`mailto:${member.email}`} className="hover:text-accent">
                            {member.email}
                          </a>
                        ) : (
                          "Pending"
                        )}
                      </td>
                      <td className="whitespace-nowrap py-1.5 pr-5 text-ink-soft">
                        {person.phone ? (
                          <a href={`tel:${person.phone.replace(/\D/g, "")}`} className="hover:text-accent">
                            {formatPhone(person.phone)}
                          </a>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="whitespace-nowrap py-1.5 text-right">
                        {canDelete && !signedUpIds.has(member.id) && (
                          <CopyAccessLink kind="welcome" userId={member.id} label="Copy sign-up link" className="mr-2 align-middle" />
                        )}
                        <span
                          className={`rounded-full px-2.5 py-1 text-[11px] font-bold font-caption tracking-wide ${
                            signedUpIds.has(member.id)
                              ? "bg-success-soft text-success"
                              : invitedIds.has(member.id)
                                ? "bg-accent-soft text-accent"
                                : "bg-bg text-ink-faint"
                          }`}
                        >
                          {(signedUpIds.has(member.id) ? "signed up" : invitedIds.has(member.id) ? "invited" : "not invited").toUpperCase()}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        </div>
      </details>

      <InitiationSummary
        initiation={initiation}
        otcPassword={otcCredentials?.password ?? null}
        existingForm={
          account.setup_path === "existing"
            ? {
                href: `/portal/initiation?as=${account.id}`,
                sentAt: initiatedAt,
                detail: initiatedAt
                  ? `Sent ${new Date(initiatedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}: ${
                      Object.values(initiationAnswers).filter((x) => x === "confirm").length
                    } go ahead, ${Object.values(initiationAnswers).filter((x) => x === "deny").length} to discuss`
                  : "Their Setup Initiation isn't sent yet",
              }
            : undefined
        }
        plan={
          <>
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm text-ink">
        <div className="flex flex-col gap-1">
          <p>
            <span className="font-semibold">Setup Type:</span>{" "}
            {account.unassigned ? "Unassigned (pick it above)" : account.setup_path === "existing" ? "Existing Setup" : "New Setup"}
          </p>
          {hoursExpiring && (
            <p>
              <span className="font-semibold">Hours Expire:</span> {longDate(hoursExpiring.on)} at 11:59PM
            </p>
          )}
        </div>
      </div>
      <div className="border-t border-border-soft px-5 py-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-ink">Onboarding</h3>
          {/* Their Setup Initiation form (sent once Setup Initiated has a date). */}
          {account.setup_path === "existing" && (
            <a
              href={`/portal/initiation?as=${account.id}`}
              target="_blank"
              rel="noopener noreferrer"
              title="Preview their Setup Initiation form"
              aria-label="Preview their Setup Initiation form"
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-accent/30 bg-accent-soft text-accent hover:border-accent"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            </a>
          )}
        </div>
        <dl className="mt-1.5 flex flex-col gap-1 text-sm">
          {(
            [
              ["Date Paid", account.comped ? "Demo account" : paidAt ? longDate(paidAt) : null],
              ["Owner Registered", registeredAt ? longDate(registeredAt) : null],
              ["Setup Initiated", setupInitiatedAt ? longDate(setupInitiatedAt) : null],
              ...(account.onboarded_at ? ([["Onboarded", longDate(account.onboarded_at)]] as const) : []),
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="flex gap-1.5">
              <dt className="text-ink-soft">{label}:</dt>
              <dd className={value ? "text-ink" : "text-ink-faint"}>{value ?? "Not yet"}</dd>
            </div>
          ))}
        </dl>
        <form action={markOnboarded} className="mt-2 flex flex-wrap items-center gap-2">
          <input type="hidden" name="account_id" value={account.id} />
          <input
            type="date"
            name="onboarded_on"
            required={!account.onboarded_at}
            defaultValue={account.onboarded_at ? new Date(account.onboarded_at).toLocaleDateString("en-CA", { timeZone: "America/New_York" }) : new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" })}
            aria-label="Onboarded on"
            className="rounded-lg border border-border bg-bg px-2.5 py-1 text-sm text-ink"
          />
          <button type="submit" className="rounded-lg bg-accent px-3 py-1 text-xs font-semibold text-white">
            {account.onboarded_at ? "Change" : "Onboard"}
          </button>
        </form>
      </div>
      <div className="border-t border-border-soft px-5 py-3">
        <h3 className="mb-2 text-sm font-bold text-ink">Offboarding</h3>
        <OffboardingSection accountId={account.id} />
      </div>
      {/* New setups: founding pricing (or a demo account that's never
          billed), used at their next checkout. */}
      {account.setup_path !== "existing" && (
      <form action={updatePriceOffer} className="flex flex-wrap items-center gap-2 border-t border-border-soft px-5 py-3 text-sm">
        <input type="hidden" name="account_id" value={account.id} />
        <label htmlFor="price_offer" className="font-semibold text-ink">
          Pricing
        </label>
        <select
          id="price_offer"
          name="price_offer"
          defaultValue={account.comped ? "comped" : (account.price_offer ?? "")}
          className="rounded-md border border-border bg-bg px-2 py-1 text-sm text-ink"
        >
          <option value="">Not offered the Setup</option>
          {Object.entries(PRICE_OFFER_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
          <option value="comped">Demo account (never billed)</option>
        </select>
        <button type="submit" className="rounded-md bg-accent px-3 py-1 text-xs font-semibold text-white">
          Save
        </button>
        <span className="text-xs text-ink-faint">
          Used at their next checkout.
        </span>
      </form>
      )}
          </>
        }
      />
      </UrlDetails>

      <section className="mt-9">
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-display text-lg font-bold text-ink">
            Setup Tasks
          </h2>
          {owner && (
            <TimerButton
              accountId={account.id}
              clientId={owner.id}
              onStop={logTimedHours}
            />
          )}
        </div>
        {account.setup_path === "existing" ? (
          // Existing setups: their Report Checklist is the whole setup, laid
          // out by pillar and section, with our setup instructions.
          (() => {
            const lessonByKey = new Map((allSteps ?? []).map((st) => [st.key, st]));
            const items = [...reportByLesson.values()].flat().filter((r) => !r.skipped);
            const doneCount = items.filter((r) => r.checked).length;
            const intro = lessonByKey.get("report_checklist")?.instructions?.trim();
            const howTo = (text: string | null | undefined) =>
              text?.trim() ? (
                <div className="mt-1.5 rounded-lg bg-bg px-3 py-2 text-sm leading-relaxed text-ink-soft [&_p]:mt-1.5 first:[&_p]:mt-0 [&_strong]:font-bold [&_strong]:text-ink [&_ol]:mt-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:mt-1 [&_ul]:list-disc [&_ul]:pl-5 [&_li]:mt-0.5 [&_a]:text-accent [&_a]:underline">
                  <ReactMarkdown>{text}</ReactMarkdown>
                </div>
              ) : null;
            if (!reportAuditId)
              return <p className="mt-3 text-sm text-ink-soft">No audit is linked to this setup, so there&rsquo;s no checklist yet.</p>;
            return (
              <div className="mt-3 rounded-xl border border-border bg-surface p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-sm font-bold text-ink">
                    {doneCount} of {items.length} done
                  </span>
                  <a href={`/audit/report/${reportAuditId}`} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-accent hover:underline">
                    Open their audit report
                  </a>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-border-soft">
                  <div className="h-full rounded-full bg-success" style={{ width: `${items.length ? Math.round((doneCount / items.length) * 100) : 0}%` }} />
                </div>
                {intro && (
                  <UrlDetails param="setup-instructions" open={isOpen("setup-instructions")} className="mt-4 rounded-lg border border-border-soft px-4 py-2.5">
                    <summary className="cursor-pointer text-sm font-bold text-ink">Instructions</summary>
                    {howTo(intro)}
                  </UrlDetails>
                )}
                {reportSteps.map((pillar) => {
                  const pillarItems = pillar.sections.flatMap((sec) => reportByLesson.get(sec.lessonKey) ?? []);
                  return (
                    <UrlDetails key={pillar.key} param={`pillar-${pillar.key}`} open={isOpen(`pillar-${pillar.key}`)} className="mt-3 rounded-lg border border-border-soft px-4 py-3">
                      <summary className="flex cursor-pointer items-center justify-between gap-3">
                        <h3 className="font-display text-base font-bold text-ink">{pillar.title}</h3>
                        <span className="flex items-center gap-2 text-xs font-semibold text-ink-faint">
                          {new Set(pillarItems.filter((r) => r.checked && !r.skipped).map((r) => r.todo.key)).size} /{" "}
                          {new Set(pillarItems.filter((r) => !r.skipped).map((r) => r.todo.key)).size} done
                          {(() => {
                            // Pre-launch: items we can do without affecting their work.
                            const left = new Set(
                              pillarItems
                                .filter((r) => r.todo.noApproval && !r.checked && !r.skipped && initiationAnswers[r.todo.key] !== "deny")
                                .map((r) => r.todo.key),
                            ).size;
                            return left > 0 ? (
                              <span title={`${left} pre-launch left: ones we can do without affecting their work (not counting ones they want to discuss)`} className="rounded-full bg-gold px-2 py-0.5 font-caption text-[10px] font-bold text-navy">
                                {left}
                              </span>
                            ) : null;
                          })()}
                        </span>
                      </summary>
                      {pillar.key === "health" && health.length > 0 && (
                        <div className="mt-3">
                          <HealthNumbers accountId={account.id} fields={health} initial={healthValues} />
                        </div>
                      )}
                      {pillar.sections.map((sec, i) => {
                        const heading = [sec.group, sec.title].filter(Boolean).join(" \u203a ");
                        return (
                          <div key={`${sec.lessonKey}-${i}`} className="mt-4">
                            {heading && heading !== pillar.title && (
                              <h4 className="text-xs font-bold uppercase font-caption tracking-wide text-ink-faint">{heading}</h4>
                            )}
                            <ul className="mt-2 flex flex-col gap-3">
                              {sec.todos.map((t) => {
                                const r = (reportByLesson.get(sec.lessonKey) ?? []).find((x) => x.todo.key === t.key);
                                return (
                                  <ReportTodoItem
                                    key={t.key}
                                    accountId={account.id}
                                    isStaff
                                    todo={t}
                                    autoDone={null}
                                    answer={initiationAnswers[t.key]}
                                    initialChecked={r?.checked ?? false}
                                    initialSkipped={r?.skipped ?? false}
                                    initialNote={r?.note ?? ""}
                                  />
                                );
                              })}
                            </ul>
                          </div>
                        );
                      })}
                    </UrlDetails>
                  );
                })}
              </div>
            );
          })()
        ) : (
        <div className="mt-3 flex flex-col gap-3">
          {visiblePhases.map(
            (phase) => {
              const phaseSteps = (steps ?? []).filter(
                (s) => (s.phase ?? "General") === phase,
              );
              const sections = Array.from(
                new Set(phaseSteps.map((s) => s.section)),
              );
              const phaseProgress = progressOf(phaseSteps);

              return (
                <details
                  key={phase}
                  className="rounded-xl border border-border bg-surface p-5"
                >
                  <summary className="flex cursor-pointer items-center justify-between gap-4">
                    <h3 className="font-display text-base font-bold text-ink">
                      {phase}
                    </h3>
                    <span className="flex items-center gap-2 text-xs font-semibold text-ink-faint">
                      {(() => {
                        const starred = phaseSteps.filter((st) =>
                          requestedStepIds.has(st.id),
                        ).length;
                        return starred > 0 ? (
                          <span className="rounded-full bg-gold px-2 py-0.5 font-caption text-[10px] font-bold text-navy">
                            &#9733; {starred} requested
                          </span>
                        ) : null;
                      })()}
                      {phaseProgress.done} / {phaseProgress.total} complete
                    </span>
                  </summary>

                  <div className="mt-4 flex flex-col gap-4">
                    {sections.map((section) => (
                      <div key={section}>
                        <h4 className="text-xs font-bold uppercase font-caption tracking-wide text-ink-faint">
                          {section}
                        </h4>
                        <div className="mt-2 flex flex-col gap-1.5">
                          {phaseSteps
                            .filter((s) => s.section === section)
                            .map((step) => {
                              const status =
                                statusByStepId.get(step.id) ?? "not_started";
                              const submission = latestSubmissionByStep.get(
                                step.id,
                              );

                              return (
                                <div
                                  key={step.id}
                                  className="rounded-lg border border-border-soft bg-bg px-3.5 py-2"
                                >
                                  <details>
                                    <summary className="flex cursor-pointer flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                                      <div className="flex items-center gap-2.5">
                                        <StepOwnerIcon
                                          completedBy={step.completed_by}
                                        />
                                        <div>
                                          <div className="text-sm font-bold text-ink">
                                            {requestedStepIds.has(step.id) && (
                                              <span
                                                className="mr-1 text-gold"
                                                title="They asked our team to set this up"
                                              >
                                                &#9733;
                                              </span>
                                            )}
                                            {step.title}
                                            {purchasedStepIds.has(step.id) && (
                                              <span className="ml-2 rounded-full bg-gold/30 px-2 py-0.5 text-[10px] font-bold uppercase font-caption tracking-wide text-navy">
                                                Purchased
                                              </span>
                                            )}
                                          </div>
                                        </div>
                                      </div>
                                      <span className="flex items-center gap-2 self-start sm:self-auto">
                                      {/* Their work in a configurator, opened
                                          as they see it (changes save to
                                          their account). */}
                                      {step.step_type === "configurator" &&
                                        step.key !== "setup_initiation" && (
                                          <Link
                                            href={`/configurator/${step.key}?client=${account.id}`}
                                            className="rounded-md border border-border bg-surface px-2.5 py-1 text-xs font-semibold text-accent hover:border-accent"
                                          >
                                            Open
                                          </Link>
                                        )}
                                      <span
                                        className={`rounded-full px-2.5 py-1 text-[11px] font-bold font-caption tracking-wide ${
                                          status === "approved"
                                            ? "bg-success-soft text-success"
                                            : status === "returned"
                                              ? "bg-warning-soft text-warning"
                                              : status === "submitted" ||
                                                  status === "in_progress"
                                                ? "bg-accent-soft text-accent"
                                                : "bg-border-soft text-ink-faint"
                                        }`}
                                      >
                                        {STEP_STATUS_LABEL[status].toUpperCase()}
                                      </span>
                                      </span>
                                    </summary>

                                    <div
                                      className="mt-2 pb-1 text-sm leading-relaxed text-ink-soft
                                        [&_h1]:mt-3 [&_h1]:font-display [&_h1]:text-lg [&_h1]:font-bold [&_h1]:text-ink
                                        [&_h2]:mt-3 [&_h2]:font-display [&_h2]:text-base [&_h2]:font-bold [&_h2]:text-ink
                                        [&_h3]:mt-2 [&_h3]:font-bold [&_h3]:text-ink
                                        [&_p]:mt-2 [&_strong]:font-bold [&_strong]:text-ink [&_em]:italic
                                        [&_a]:font-semibold [&_a]:text-accent [&_a]:underline
                                        [&_ul]:mt-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:mt-2 [&_ol]:list-decimal [&_ol]:pl-5
                                        [&_li]:mt-1 first:[&>*]:mt-0"
                                    >
                                      {step.instructions && (
                                        <ReactMarkdown>
                                          {step.instructions}
                                        </ReactMarkdown>
                                      )}
                                      {healthFor(step).length > 0 && (
                                        <div className={step.instructions ? "mt-4" : ""}>
                                          <HealthNumbers accountId={account.id} fields={healthFor(step)} initial={healthValues} />
                                        </div>
                                      )}
                                      {reportFor(step).length > 0 && (
                                        <div className={step.instructions || healthFor(step).length ? "mt-4" : ""}>
                                          {/* The same boxes and notes as their Report Checklist. */}
                                          <ul className="flex flex-col gap-3 [&_li]:mt-0" style={{ listStyle: "none", paddingLeft: 0 }}>
                                            {reportFor(step).map((r) => (
                                              <ReportTodoItem
                                                key={r.todo.key}
                                                accountId={account.id}
                                                isStaff
                                                todo={r.todo}
                                                autoDone={null}
                                                initialChecked={r.checked}
                                                initialSkipped={r.skipped}
                                                initialNote={r.note}
                                              />
                                            ))}
                                          </ul>
                                        </div>
                                      )}
                                      {!step.instructions && reportFor(step).length === 0 && healthFor(step).length === 0 && (
                                        <p className="text-ink-faint">
                                          No instructions added for this step
                                          yet.
                                        </p>
                                      )}
                                    </div>
                                  </details>

                                  {submission?.specialist_feedback && (
                                    <p className="mt-2.5 rounded-lg bg-surface px-3 py-2 text-sm text-ink-soft">
                                      &ldquo;{submission.specialist_feedback}
                                      &rdquo;
                                    </p>
                                  )}

                                  {(effectiveOwner(step.completed_by, ownershipPlan) ===
                                    "staff" ||
                                    purchasedStepIds.has(step.id)) &&
                                    // Existing setups complete themselves as
                                    // their report items are checked.
                                    account.setup_path !== "existing" &&
                                    status !== "approved" &&
                                    owner && (
                                      <form
                                        action={markStaffStepComplete}
                                        className="mt-3"
                                      >
                                        <input
                                          type="hidden"
                                          name="client_id"
                                          value={owner.id}
                                        />
                                        <input
                                          type="hidden"
                                          name="step_id"
                                          value={step.id}
                                        />
                                        <button
                                          type="submit"
                                          className="rounded-lg bg-success px-4 py-2 text-sm font-semibold text-white"
                                        >
                                          Mark Complete
                                        </button>
                                      </form>
                                    )}

                                  {status === "submitted" &&
                                    submission &&
                                    owner && (
                                      <>
                                        <form
                                          action={approveSubmission}
                                          className="mt-3 inline-block"
                                        >
                                          <input
                                            type="hidden"
                                            name="submission_id"
                                            value={submission.id}
                                          />
                                          <input
                                            type="hidden"
                                            name="client_id"
                                            value={owner.id}
                                          />
                                          <input
                                            type="hidden"
                                            name="step_id"
                                            value={step.id}
                                          />
                                          <button
                                            type="submit"
                                            className="rounded-lg bg-success px-4 py-2 text-sm font-semibold text-white"
                                          >
                                            Approve
                                          </button>
                                        </form>

                                        <form
                                          action={returnSubmission}
                                          className="mt-3 flex flex-col items-stretch gap-3 border-t border-border-soft pt-3 sm:flex-row sm:items-end"
                                        >
                                          <input
                                            type="hidden"
                                            name="submission_id"
                                            value={submission.id}
                                          />
                                          <input
                                            type="hidden"
                                            name="client_id"
                                            value={owner.id}
                                          />
                                          <input
                                            type="hidden"
                                            name="step_id"
                                            value={step.id}
                                          />
                                          <label className="flex flex-1 flex-col gap-1.5">
                                            <span className="text-xs font-medium text-ink-soft">
                                              Return with feedback
                                            </span>
                                            <textarea
                                              name="feedback"
                                              rows={2}
                                              className="rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-accent"
                                            />
                                          </label>
                                          <button
                                            type="submit"
                                            className="shrink-0 rounded-lg border border-warning/40 bg-warning-soft px-4 py-2 text-sm font-semibold text-warning"
                                          >
                                            Return
                                          </button>
                                        </form>
                                      </>
                                    )}
                                </div>
                              );
                            })}
                        </div>
                      </div>
                    ))}
                  </div>
                </details>
              );
            },
          )}
          {hiddenPhaseCount > 0 && (
            <p className="px-1 text-xs text-ink-faint">
              {hiddenPhaseCount} later pillar{hiddenPhaseCount === 1 ? "" : "s"} will show
              once they get there.
            </p>
          )}
        </div>
        )}
      </section>

      <section className="mt-9">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold text-ink">Work log</h2>
          {owner && (
            <LogHoursButton
              small
              accountId={account.id}
              clientId={owner.id}
              action={logHours}
              // Only the lessons they've asked our team to set up.
              lessons={sortedSteps
                .filter((st) => everRequestedStepIds.has(st.id))
                .map((st) => ({
                id: st.id,
                title: st.title,
                phase: st.phase ?? "General",
                section: st.section,
                done: statusByStepId.get(st.id) === "approved",
              }))}
            />
          )}
        </div>

        <div className="mt-3">
          <div className="min-w-0 overflow-x-auto rounded-xl border border-border bg-surface">
            <table className="w-full min-w-[480px] text-left text-sm">
              <thead>
                <tr className="border-b border-border-soft bg-bg text-xs font-bold uppercase font-caption tracking-wide text-ink-faint">
                  <th className="px-5 py-3">Date</th>
                  <th className="px-5 py-3">Hours</th>
                  <th className="px-5 py-3">Work</th>
                  <th className="w-12 px-5 py-3" />
                </tr>
              </thead>
              <tbody>
                {(hoursLog ?? []).map((entry) => (
                  <tr key={entry.id} className="border-b border-border-soft last:border-0">
                    <td className="px-5 py-3 text-ink-soft">
                      {new Date(entry.logged_date).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </td>
                    <td className="px-5 py-3 text-ink-soft">
                      {Number(entry.hours).toFixed(1)}
                    </td>
                    <td className="px-5 py-3 text-ink-soft">
                      {entry.description.startsWith("Support: ")
                        ? entry.description
                        : ((entry.step_ids ?? []) as string[])
                            .map((sid) => stepTitleById.get(sid))
                            .filter(Boolean)
                            .join(", ") || "—"}
                    </td>
                    <td className="px-5 py-2 text-right">
                      <form action={deleteHoursLog}>
                        <input type="hidden" name="id" value={entry.id} />
                        <input type="hidden" name="account_id" value={account.id} />
                        <ConfirmSubmitButton
                          confirmMessage={`Delete this ${Number(entry.hours).toFixed(1)}-hour entry? Its hours come off what they've used.`}
                          title="Delete this entry"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-border text-ink-faint hover:border-danger hover:text-danger"
                        >
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                            <path d="M3 6h18" />
                            <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                            <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                          </svg>
                          <span className="sr-only">Delete entry</span>
                        </ConfirmSubmitButton>
                      </form>
                    </td>
                  </tr>
                ))}
                {(hoursLog ?? []).length === 0 && (
                  <tr>
                    <td className="px-5 py-6 text-sm text-ink-soft" colSpan={4}>
                      No hours logged yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

        </div>
      </section>

      {canDelete && (
        <form action={deleteClientAccount} className="mt-12 border-t border-border-soft pt-5">
          <input type="hidden" name="account_id" value={account.id} />
          <ConfirmDeleteButton
            label="Delete"
            title={`Delete ${account.name}: the account, every login on it, and all its progress, hours, initiation form and support questions. This can't be undone.`}
          />
        </form>
      )}
    </main>
  );
}

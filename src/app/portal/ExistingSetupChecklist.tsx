import ReactMarkdown from "react-markdown";
import { createAdminClient } from "@/lib/supabase/admin";
import { cleanReport } from "@/lib/auditReport";
import { loadAuditChecklist } from "@/lib/auditChecklistServer";
import { reportTodos } from "@/lib/reportChecklist";
import { HEALTH_STEP_KEY, healthFields, healthStart } from "@/lib/healthNumbers";
import { sampleValues } from "@/lib/sampleAudit";
import { UrlDetails } from "@/components/UrlDetails";
import { INITIATION_STEP_KEY, schedulerUrl, type InitiationNotes } from "@/lib/existingInitiation";
import { welcomeLinkUserIds } from "@/lib/accessLinks";
import { InviteTeammateNow } from "./InviteTeammateNow";

const md =
  "text-sm leading-relaxed text-ink-soft [&_p]:mt-1.5 first:[&_p]:mt-0 [&_strong]:font-bold [&_strong]:text-ink [&_a]:font-semibold [&_a]:text-accent [&_a]:underline [&_ul]:mt-1.5 [&_ul]:list-disc [&_ul]:pl-5 [&_li]:mt-0.5";

// An existing setup's page: no lessons to work through, just what their
// audit found, laid out by pillar and section, and whether our team has
// done each item. `accountId` null shows a sample (staff previewing).
export async function ExistingSetupChecklist({
  accountId,
  open,
  viewAs = false,
  viewerId = null,
  viewerIsOwner = false,
}: {
  accountId: string | null;
  open: string[];
  // Staff viewing as the client: links keep ?as= so they stay on this client.
  viewAs?: boolean;
  // Who's looking (the owner can invite the team and hand off the form).
  viewerId?: string | null;
  viewerIsOwner?: boolean;
}) {
  const db = createAdminClient();
  const checklist = await loadAuditChecklist();
  const [{ data: audit }, { data: checks }] = accountId
    ? await Promise.all([
        db
          .from("audit_requests")
          .select("id, report, report_completed_at")
          .eq("client_account_id", accountId)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
        db
          .from("client_setup_checks")
          .select("step_key, checked, skipped, notes")
          .eq("client_account_id", accountId)
          .in("step_key", ["report_checklist", HEALTH_STEP_KEY, INITIATION_STEP_KEY]),
      ])
    : [{ data: null }, { data: [] }];

  if (accountId && !audit) {
    return <p className="text-sm text-ink-soft">Your checklist shows here once your audit is in.</p>;
  }

  const values = audit ? cleanReport(audit.report).checklist : sampleValues(checklist);
  const plan = (checks ?? []).find((c) => c.step_key === "report_checklist");
  const done = new Set(plan?.checked ?? []);
  const skipped = new Set(plan?.skipped ?? []);
  const notes = (plan?.notes ?? {}) as Record<string, string>;
  const numbers = ((checks ?? []).find((c) => c.step_key === HEALTH_STEP_KEY)?.notes ?? {}) as Record<string, string>;
  const health = healthFields(checklist, values);
  const pillars = reportTodos(values, checklist);

  const onPlan = (keys: string[]) => keys.filter((k) => !skipped.has(k));
  const allKeys = onPlan(pillars.flatMap((p) => p.sections.flatMap((s) => s.todos.map((t) => t.key))));
  const doneCount = allKeys.filter((k) => done.has(k)).length;
  const pct = allKeys.length ? Math.round((doneCount / allKeys.length) * 100) : 0;
  const initNotes = ((checks ?? []).find((c) => c.step_key === INITIATION_STEP_KEY)?.notes ?? {}) as InitiationNotes;
  const initiatedAt = initNotes.submitted_at;

  // The team, for step 1 of the welcome (who's signed up or been invited).
  const { data: team } = accountId
    ? await db.from("profiles").select("id, first_name, last_name, name, email, role").eq("client_account_id", accountId)
    : { data: [] };
  const linked = await welcomeLinkUserIds(db, (team ?? []).map((m) => m.id));
  const teamStatus = await Promise.all(
    (team ?? []).map(async (m) => {
      const { data } = await db.auth.admin.getUserById(m.id);
      const status = data.user?.last_sign_in_at ? "signed up" : data.user?.invited_at || linked.has(m.id) ? "invited" : "not invited";
      return { ...m, display: [m.first_name, m.last_name].filter(Boolean).join(" ") || m.name || m.email || "Team member", status };
    }),
  );
  const others = teamStatus.filter((m) => m.role !== "client_owner");
  const assignee = initNotes.assigned_to ? teamStatus.find((m) => m.id === initNotes.assigned_to) : null;
  const formHref = accountId ? (viewAs ? `/portal/initiation?as=${accountId}` : "/portal/initiation") : "/portal/initiation";
  const booking = initiatedAt ? await schedulerUrl(db) : null;

  return (
    <div className="flex flex-col gap-3">
      {/* Setup Initiation: first thing to do, then booking their 1-on-1. */}
      {initiatedAt ? (
        <div className="flex flex-col gap-2 rounded-xl border border-border bg-surface px-5 py-4 text-sm sm:flex-row sm:items-center sm:justify-between">
          <span className="text-ink-soft">
            <span className="font-semibold text-ink">Setup Initiation sent</span>{" "}
            {new Date(initiatedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}.{" "}
            <a href={formHref} className="font-semibold text-accent hover:underline">
              Change answers
            </a>
          </span>
          {booking && (
            <a href={booking} target="_blank" rel="noopener noreferrer" className="shrink-0 self-start rounded-lg border border-accent px-3.5 py-2 text-sm font-semibold text-accent hover:bg-accent-soft">
              Book your 1-on-1
            </a>
          )}
        </div>
      ) : (
        // Welcome: three steps before we start (the team, the form, the 1-on-1).
        <div className="rounded-xl border border-accent-soft bg-accent-soft/40 px-5 py-4">
          <div className="text-sm font-bold text-ink">Welcome! Three steps to get started</div>
          <ol className="mt-3 flex flex-col gap-3">
            <li className="rounded-lg bg-surface px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-semibold text-ink">
                  1. Your team <span className="font-normal text-ink-faint">(optional)</span>
                </span>
                {viewerIsOwner && (
                  <a href="/profile" className="text-xs font-semibold text-accent hover:underline">
                    + Add a team member
                  </a>
                )}
              </div>
              {others.length === 0 ? (
                <p className="mt-1 text-sm text-ink-soft">
                  {viewerIsOwner ? "Add the people on your team who should follow along. You can do this any time." : "No one else yet."}
                </p>
              ) : (
                <ul className="mt-2 flex flex-col gap-1.5">
                  {others.map((m) => (
                    <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <span className="text-ink">
                        {m.display}
                        <span
                          className={`ml-2 rounded-full px-2 py-0.5 font-caption text-[10px] font-bold uppercase tracking-wide ${
                            m.status === "signed up" ? "bg-success-soft text-success" : m.status === "invited" ? "bg-accent-soft text-accent" : "bg-bg text-ink-faint"
                          }`}
                        >
                          {m.status}
                        </span>
                      </span>
                      {viewerIsOwner && m.status !== "signed up" && (
                        <InviteTeammateNow memberId={m.id} disabled={viewAs || !accountId} />
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </li>
            <li className="flex flex-col gap-2 rounded-lg bg-surface px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="text-sm font-semibold text-ink">2. Your Setup Initiation</div>
                <p className="mt-0.5 text-sm text-ink-soft">
                  {assignee && assignee.id !== viewerId
                    ? `Assigned to ${assignee.display}. You'll see their answers once they send it.`
                    : assignee && assignee.id === viewerId
                      ? "Handed to you to fill in: confirm the changes we can make before your 1-on-1."
                      : "Confirm the changes we can make before your 1-on-1, or hand it to a team member."}
                </p>
              </div>
              <a href={formHref} className="shrink-0 self-start rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white hover:opacity-90">
                {assignee && assignee.id !== viewerId ? "View" : "Start"}
              </a>
            </li>
            <li className="rounded-lg bg-surface px-4 py-3 opacity-70">
              <div className="text-sm font-semibold text-ink">3. Book your 1-on-1</div>
              <p className="mt-0.5 text-sm text-ink-soft">Once the form is sent, you&rsquo;ll pick a time about a week out.</p>
            </li>
          </ol>
        </div>
      )}
      <div className="rounded-xl border border-border bg-surface p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-sm font-bold text-ink">
            {doneCount} of {allKeys.length} done
          </span>
          {audit?.report_completed_at && (
            <a href={`/audit/report/${audit.id}`} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-accent hover:underline">
              Open your audit report
            </a>
          )}
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-border-soft">
          <div className="h-full rounded-full bg-success" style={{ width: `${pct}%` }} />
        </div>
        <p className="mt-2 text-xs text-ink-faint">
          Everything your audit found, as we work through it. Items are checked off as our team finishes them.
        </p>
      </div>

      {pillars.map((pillar) => {
        const keys = onPlan(pillar.sections.flatMap((s) => s.todos.map((t) => t.key)));
        const pillarDone = keys.filter((k) => done.has(k)).length;
        const showHealth = pillar.key === "health" && health.some((f) => healthStart(f, numbers) || numbers[`end:${f.key}`]);
        return (
          <UrlDetails key={pillar.key} param={`pillar-${pillar.key}`} open={open.includes(`pillar-${pillar.key}`)} className="rounded-xl border border-border bg-surface p-5">
            <summary className="flex cursor-pointer items-center justify-between gap-4">
              <h3 className="font-display text-base font-bold text-ink">{pillar.title}</h3>
              <span className={`text-xs font-semibold ${keys.length && pillarDone === keys.length ? "text-success" : "text-ink-faint"}`}>
                {pillarDone} / {keys.length} done
              </span>
            </summary>
            <div className="mt-4 flex flex-col gap-5">
              {showHealth && (
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="text-xs font-bold uppercase font-caption tracking-wide text-ink-faint">
                      <th className="py-1.5 pr-3">Health analysis</th>
                      <th className="py-1.5 pr-3">Before</th>
                      <th className="py-1.5">After</th>
                    </tr>
                  </thead>
                  <tbody>
                    {health.map((f) => {
                      const fmt = (v: string | undefined) => (v?.trim() ? `${v}${f.percent ? "%" : ""}` : "—");
                      return (
                        <tr key={f.key} className="border-t border-border-soft">
                          <td className="py-1.5 pr-3 font-semibold text-ink">{f.label}</td>
                          <td className="py-1.5 pr-3 text-ink-soft">{fmt(healthStart(f, numbers))}</td>
                          <td className="py-1.5 text-ink-soft">{fmt(numbers[`end:${f.key}`])}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
              {pillar.sections.map((sec, i) => {
                const heading = [sec.group, sec.title].filter(Boolean).join(" \u203a ");
                return (
                  <div key={`${sec.lessonKey}-${i}`}>
                    {heading && heading !== pillar.title && (
                      <h4 className="mb-2 text-xs font-bold uppercase font-caption tracking-wide text-ink-faint">{heading}</h4>
                    )}
                    <ul className="flex flex-col gap-3">
                      {sec.todos.map((t) => {
                        const isDone = done.has(t.key);
                        const off = skipped.has(t.key);
                        return (
                          <li key={t.key} className={`flex gap-3 ${off ? "opacity-60" : ""}`}>
                            <span
                              aria-label={off ? "Not part of this setup" : isDone ? "Done" : "Not done yet"}
                              className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px] font-bold ${
                                isDone && !off ? "border-success bg-success text-white" : "border-border bg-bg text-transparent"
                              }`}
                            >
                              &#10003;
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className={`text-sm font-semibold text-ink ${off ? "line-through" : ""}`}>
                                {t.label}
                                {off && <span className="ml-2 text-[11px] font-normal text-ink-faint">Not part of this setup</span>}
                              </div>
                              {t.text && (
                                <div className={`mt-0.5 ${md} ${off ? "line-through" : ""}`}>
                                  <ReactMarkdown>{t.text}</ReactMarkdown>
                                </div>
                              )}
                              {t.list.length > 0 && (
                                <ul className={`mt-1 list-disc pl-5 text-sm text-ink-soft ${off ? "line-through" : ""}`}>
                                  {t.list.map((x) => (
                                    <li key={x}>{x}</li>
                                  ))}
                                </ul>
                              )}
                              {notes[t.key]?.trim() && (
                                <p className="mt-1.5 whitespace-pre-wrap rounded-lg bg-bg px-3 py-2 text-sm text-ink-soft">
                                  <span className="font-semibold text-ink">Note: </span>
                                  {notes[t.key]}
                                </p>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
            </div>
          </UrlDetails>
        );
      })}
    </div>
  );
}

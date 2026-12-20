import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Projects | OTC Setup with Josie" };

const STAGE_LABEL: Record<string, string> = { "Getting Started": "Not Started" };
const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

// Every setup as a project: new setups (founding members) and existing setups
// (from an audit), with where each one is and what's waiting on us.
export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; show?: string }>;
}) {
  const { type: typeParam, show: showParam } = await searchParams;
  const type = typeParam === "new" || typeParam === "existing" ? typeParam : "all";
  const show = showParam === "done" ? "done" : "active";
  const supabase = await createClient();

  const [
    { data: accounts },
    { data: profiles },
    { data: steps },
    { data: statuses },
    { data: hoursLog },
    { data: tickets },
    { data: requests },
    { data: audits },
  ] = await Promise.all([
    supabase.from("client_accounts").select("*").order("created_at", { ascending: false }),
    supabase
      .from("profiles")
      .select("id, role, client_account_id, name, first_name, last_name")
      .in("role", ["client_owner", "client_admin"]),
    supabase.from("setup_steps").select("id, path, phase, section, sort_order, is_published"),
    supabase.from("client_step_status").select("client_id, step_id, status, updated_at"),
    supabase.from("hours_log").select("client_id, hours"),
    supabase.from("support_tickets").select("client_id").eq("status", "open"),
    supabase.from("setup_requests").select("client_account_id").is("done_at", null),
    supabase.from("audit_requests").select("id, client_account_id").not("client_account_id", "is", null),
  ]);

  const approved = new Map<string, string>();
  const lastActivity = new Map<string, string>();
  for (const st of statuses ?? []) {
    if (st.status === "approved") approved.set(`${st.client_id}:${st.step_id}`, st.updated_at);
    const prev = lastActivity.get(st.client_id);
    if (!prev || st.updated_at > prev) lastActivity.set(st.client_id, st.updated_at);
  }
  const hoursByClient = new Map<string, number>();
  for (const h of hoursLog ?? []) hoursByClient.set(h.client_id, (hoursByClient.get(h.client_id) ?? 0) + Number(h.hours));
  const auditByAccount = new Map((audits ?? []).map((a) => [a.client_account_id as string, a.id]));

  const rows = (accounts ?? []).map((account) => {
    const members = (profiles ?? []).filter((p) => p.client_account_id === account.id);
    const owner = members.find((m) => m.role === "client_owner") ?? members[0];
    const memberIds = new Set(members.map((m) => m.id));
    const path = account.setup_path === "existing" ? "existing" : "custom";
    const pathSteps = (steps ?? [])
      .filter((s) => s.path === path && s.is_published)
      .sort((a, b) => a.sort_order - b.sort_order);
    const done = owner ? pathSteps.filter((s) => approved.has(`${owner.id}:${s.id}`)).length : 0;
    const next = owner ? pathSteps.find((s) => !approved.has(`${owner.id}:${s.id}`)) : pathSteps[0];
    const phase = next ? (next.phase ?? "General") : null;
    const stage = next ? (STAGE_LABEL[phase ?? ""] ?? phase) : pathSteps.length > 0 ? "Complete" : "Not Started";
    const used = members.reduce((sum, m) => sum + (hoursByClient.get(m.id) ?? 0), 0);
    const contactName = owner
      ? owner.name?.trim() || [owner.first_name, owner.last_name].filter(Boolean).join(" ").trim()
      : "";
    return {
      id: account.id,
      name: account.name,
      contactName,
      type: path === "existing" ? ("existing" as const) : ("new" as const),
      status: account.status,
      createdAt: account.created_at,
      stage,
      section: next?.section ?? "",
      done,
      total: pathSteps.length,
      used,
      left: Math.max(0, Number(account.hours_purchased) - used),
      questions: (tickets ?? []).filter((t) => memberIds.has(t.client_id)).length,
      setUps: (requests ?? []).filter((r) => r.client_account_id === account.id).length,
      active: owner ? (lastActivity.get(owner.id) ?? null) : null,
      auditId: auditByAccount.get(account.id) ?? null,
    };
  });

  const isDone = (r: (typeof rows)[number]) => r.status === "completed" || r.status === "churned";
  const counts = {
    all: rows.filter((r) => !isDone(r)).length,
    new: rows.filter((r) => !isDone(r) && r.type === "new").length,
    existing: rows.filter((r) => !isDone(r) && r.type === "existing").length,
  };
  const shown = rows
    .filter((r) => (type === "all" ? true : r.type === type))
    .filter((r) => (show === "done" ? isDone(r) : !isDone(r)))
    // Waiting on us first, then newest.
    .sort((a, b) => b.questions + b.setUps - (a.questions + a.setUps));

  const pill = (href: string, label: string, active: boolean) => (
    <Link
      href={href}
      className={`rounded-full border px-3 py-1 text-xs font-semibold ${
        active ? "border-accent bg-accent-soft text-accent" : "border-border text-ink-soft hover:text-ink"
      }`}
    >
      {label}
    </Link>
  );
  const href = (t: string, s: string) => {
    const q = new URLSearchParams();
    if (t !== "all") q.set("type", t);
    if (s !== "active") q.set("show", s);
    const qs = q.toString();
    return `/dashboard/projects${qs ? `?${qs}` : ""}`;
  };

  return (
    <main className="px-4 py-7 sm:px-6 sm:py-9 lg:px-12">
      <h1 className="font-display text-2xl font-bold text-ink sm:text-[28px]">Projects</h1>
      <p className="mt-1 text-sm text-ink-soft">
        Every setup in progress. New setups are founding members; existing setups came from an audit.
      </p>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        {pill(href("all", show), `All (${counts.all})`, type === "all")}
        {pill(href("new", show), `New (${counts.new})`, type === "new")}
        {pill(href("existing", show), `Existing (${counts.existing})`, type === "existing")}
        <span className="mx-2 h-4 w-px bg-border" />
        {pill(href(type, "active"), "Active", show === "active")}
        {pill(href(type, "done"), "Finished or cancelled", show === "done")}
      </div>

      <div className="mt-4 overflow-x-auto rounded-xl border border-border bg-surface">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead>
            <tr className="border-b border-border-soft bg-bg text-xs font-bold uppercase font-caption tracking-wide text-ink-faint">
              <th className="px-5 py-3">Project</th>
              <th className="px-5 py-3">Type</th>
              <th className="px-5 py-3">Stage</th>
              <th className="px-5 py-3">Progress</th>
              <th className="px-5 py-3">Hours</th>
              <th className="px-5 py-3">Waiting on us</th>
              <th className="px-5 py-3">Last activity</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.id} className="border-b border-border-soft align-top last:border-0">
                <td className="p-0">
                  <Link href={`/dashboard/clients/${r.id}`} className="block px-5 py-3.5 hover:text-accent">
                    <span className="font-semibold text-ink">{r.contactName || r.name}</span>
                    {r.contactName && <span className="block text-xs text-ink-faint">{r.name}</span>}
                  </Link>
                </td>
                <td className="px-5 py-3.5">
                  <span
                    className={`rounded-full px-2.5 py-1 text-[11px] font-bold font-caption tracking-wide ${
                      r.type === "new" ? "bg-accent-soft text-accent" : "bg-gold/20 text-navy"
                    }`}
                  >
                    {r.type === "new" ? "NEW" : "EXISTING"}
                  </span>
                  {r.auditId && (
                    <Link href={`/admin/audits/${r.auditId}`} className="mt-1 block text-xs text-accent hover:underline">
                      Audit
                    </Link>
                  )}
                </td>
                <td className="px-5 py-3.5">
                  <div className="font-semibold text-ink">{r.stage}</div>
                  {r.section && <div className="text-xs text-ink-soft">{r.section}</div>}
                </td>
                <td className="px-5 py-3.5">
                  <div className="h-1.5 w-28 overflow-hidden rounded-full bg-border-soft">
                    <div
                      className="h-full rounded-full bg-accent"
                      style={{ width: `${r.total ? Math.round((r.done / r.total) * 100) : 0}%` }}
                    />
                  </div>
                  <div className="mt-1 text-xs text-ink-soft">
                    {r.done} / {r.total} lessons
                  </div>
                </td>
                <td className="px-5 py-3.5 text-ink-soft">
                  {r.used.toFixed(1)} used
                  <div className="text-xs text-ink-faint">{r.left.toFixed(1)} left</div>
                </td>
                <td className="px-5 py-3.5 text-ink-soft">
                  {r.questions + r.setUps === 0 ? (
                    "\u2014"
                  ) : (
                    <>
                      {r.questions > 0 && (
                        <div>
                          {r.questions} question{r.questions === 1 ? "" : "s"}
                        </div>
                      )}
                      {r.setUps > 0 && (
                        <div>
                          {r.setUps} set up request{r.setUps === 1 ? "" : "s"}
                        </div>
                      )}
                    </>
                  )}
                </td>
                <td className="whitespace-nowrap px-5 py-3.5 text-xs text-ink-faint">
                  {r.active ? day(r.active) : `Started ${day(r.createdAt)}`}
                </td>
              </tr>
            ))}
            {shown.length === 0 && (
              <tr>
                <td colSpan={7} className="px-5 py-6 text-sm text-ink-soft">
                  No projects here.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </main>
  );
}

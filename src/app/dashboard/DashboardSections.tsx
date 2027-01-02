import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { money, shortDay, todayISO } from "@/lib/staff";
import { isPast, paymentKindLabel } from "@/lib/paymentKinds";
import { INITIATION_STEP_KEY } from "@/lib/existingInitiation";
import { reportDue } from "@/lib/audits";
import { hideDashboardPayment } from "./dashboard-actions";

const DAY = 86400000;
const STAGE_LABEL: Record<string, string> = { planning: "Planning", prepping: "Prepping", finalizing: "Finalizing", posting: "Posting" };

// The dashboard: a row of tiles (active setups, questions waiting, tasks due
// today, revenue this month), then Needs you (notifications and
// follow-ups), deadlines, active setups, new leads, recent payments and
// content waiting to go out.
// (A plain async function the page awaits, not a component: it reads the
// clock to work out what's due.)
export async function dashboardSections({ userId, isDev }: { userId: string; isDev: boolean }) {
  const db = createAdminClient();
  const today = todayISO();
  const now = Date.now();
  const in14 = new Date(now + 14 * DAY).toISOString().slice(0, 10);
  const tomorrowD = new Date(`${today}T12:00:00Z`);
  tomorrowD.setUTCDate(tomorrowD.getUTCDate() + 1);
  const tomorrowISO = tomorrowD.toISOString().slice(0, 10);
  const in30 = new Date(now + 30 * DAY).toISOString();
  const weekAgo = new Date(now - 7 * DAY).toISOString();

  const [
    { data: accounts },
    { data: members },
    { data: hoursLog },
    { data: leads },
    { data: tickets },
    { data: requests },
    { data: tasks },
    { data: deliverables },
    { data: lots },
    { data: payments },
    { data: videos },
    { data: subs },
    { data: initiations },
    { data: feedback },
    { data: intake },
    { data: audits },
  ] = await Promise.all([
    db.from("client_accounts").select("id, name, status, setup_path, unassigned, hours_purchased, comped, created_at, onboarded_at"),
    db.from("profiles").select("id, client_account_id, name, first_name, email").not("client_account_id", "is", null),
    db.from("hours_log").select("client_id, hours, logged_date"),
    db.from("leads").select("id, name, email, status, source, created_at, updated_at").is("archived_at", null).neq("source", "signup").not("status", "in", "(won,lost)").order("created_at", { ascending: false }),
    db.from("support_tickets").select("id, client_id, subject, created_at").eq("status", "open").order("created_at"),
    db.from("setup_requests").select("id, client_account_id, step_id, created_at").is("done_at", null).order("created_at"),
    db.from("staff_tasks").select("id, title, due_date, link").eq("owner_id", userId).is("done_at", null).is("archived_at", null).not("due_date", "is", null).lte("due_date", in14).order("due_date"),
    db.from("client_deliverables").select("id, title, due_date, client_account_id").in("status", ["not_started", "in_progress"]).not("due_date", "is", null).lte("due_date", in14).order("due_date"),
    db.from("hour_lots").select("client_account_id, hours, expires_at").is("expired_at", null).lte("expires_at", in30),
    isDev
      ? db.from("contact_payments").select("id, paid_at, kind, description, amount_cents, refunded_cents, email, contact_id").not("kind", "like", "past_%").is("dashboard_hidden_at", null).order("paid_at", { ascending: false }).limit(6)
      : Promise.resolve({ data: [] as never[] }),
    db.from("social_videos").select("id, title, status, posting_date").in("status", ["planning", "prepping", "finalizing", "posting"]).order("posting_date", { ascending: true, nullsFirst: false }),
    db.from("subscriptions").select("client_account_id, status").in("status", ["past_due", "unpaid", "incomplete"]),
    db.from("client_setup_checks").select("client_account_id, notes").eq("step_key", INITIATION_STEP_KEY),
    db.from("client_feedback").select("id, client_account_id, rating, created_at").gte("created_at", weekAgo).is("reviewed_at", null),
    db.from("intake_responses").select("id, client_account_id, submitted_at").order("submitted_at", { ascending: false }).limit(200),
    db.from("audit_requests").select("id, team_name, name, status, created_at, audit_date").in("status", ["received", "in_progress"]).order("created_at"),
  ]);
  // Forms checked as reviewed (Forms > Submitted) are off Needs you.
  const { data: reviewRows } = await db.from("submission_reviews").select("key");
  const reviewedForms = new Set((reviewRows ?? []).map((r) => r.key));
  // This month's revenue (after refunds), for the tiles.
  const monthStart = `${today.slice(0, 7)}-01`;
  const { data: monthPayments } = isDev
    ? await db.from("contact_payments").select("paid_at, amount_cents, refunded_cents, undated").gte("paid_at", monthStart)
    : { data: [] };
  const revenueThisMonth = (monthPayments ?? [])
    .filter((p) => !p.undated && new Date(p.paid_at).toLocaleDateString("en-CA", { timeZone: "America/New_York" }) >= monthStart)
    .reduce((t, p) => t + p.amount_cents - p.refunded_cents, 0);

  const accountName = new Map((accounts ?? []).map((a) => [a.id, a.name]));
  const accountOf = new Map((members ?? []).map((m) => [m.id, m.client_account_id!]));
  const memberName = new Map((members ?? []).map((m) => [m.id, m.name || m.first_name || m.email || "Client"]));
  const used = new Map<string, number>();
  const lastActive = new Map<string, string>();
  for (const h of hoursLog ?? []) {
    const a = accountOf.get(h.client_id);
    if (!a) continue;
    used.set(a, (used.get(a) ?? 0) + Number(h.hours));
    if (h.logged_date > (lastActive.get(a) ?? "")) lastActive.set(a, h.logged_date);
  }

  // 1. Active projects.
  const active = (accounts ?? [])
    .filter((a) => (a.status === "active" || a.status === "paused") && !a.unassigned)
    .sort((a, b) => (lastActive.get(b.id) ?? b.created_at).localeCompare(lastActive.get(a.id) ?? a.created_at));

  // 2. New leads.
  const newLeads = (leads ?? []).filter((l) => l.status === "new");

  // 3. Follow-ups: waiting on us, or gone quiet.
  // A lead's latest follow-up with a reminder keeps it off until that day,
  // then brings it back; otherwise it shows once it's gone a week quiet.
  const { data: followUpRows } = await db.from("contact_followups").select("email, remind_on, body, created_at").order("created_at", { ascending: false });
  const latestFollowUp = new Map<string, NonNullable<typeof followUpRows>[number]>();
  for (const f of followUpRows ?? []) if (!latestFollowUp.has(f.email.trim().toLowerCase())) latestFollowUp.set(f.email.trim().toLowerCase(), f);
  const reminderOf = (l: { email: string }) => latestFollowUp.get(l.email.trim().toLowerCase())?.remind_on ?? null;
  const quietLeads = (leads ?? []).filter((l) => {
    const remind = reminderOf(l);
    return remind ? remind <= today : l.status !== "new" && l.updated_at < weekAgo;
  });
  type Line = { key: string; title: string; sub: string; href: string; late?: boolean };
  const followUps: Line[] = [
    ...(tickets ?? []).map((t) => ({
      key: `t${t.id}`,
      title: `Question: ${t.subject || "from a client"}`,
      sub: `${memberName.get(t.client_id) ?? "Client"} · ${accountName.get(accountOf.get(t.client_id) ?? "") ?? ""} · asked ${shortDay(t.created_at)}`,
      href: `/dashboard/clients/${accountOf.get(t.client_id) ?? ""}`,
      late: t.created_at < new Date(now - DAY).toISOString(),
    })),
    ...(requests ?? []).map((r) => ({
      key: `r${r.id}`,
      title: "Set up request",
      sub: `${accountName.get(r.client_account_id) ?? "Client"} · asked ${shortDay(r.created_at)}`,
      href: `/dashboard/clients/${r.client_account_id}`,
    })),
    ...quietLeads.map((l) => ({
      key: `l${l.id}`,
      title: `Follow up with ${l.name || l.email}`,
      sub: reminderOf(l)
        ? `Reminder for ${shortDay(reminderOf(l)!)}: ${(latestFollowUp.get(l.email.trim().toLowerCase())?.body ?? "").slice(0, 90)}`
        : `Lead · ${l.status.replace(/_/g, " ")} · no change since ${shortDay(l.updated_at)}`,
      late: Boolean(reminderOf(l)),
      href: `/dashboard/contacts/leads?lead=${l.id}`,
    })),
  ];

  // 4. Deadlines in the next two weeks (and anything overdue).
  type Deadline = { key: string; date: string; title: string; sub: string; href: string };
  const deadlines: Deadline[] = [
    ...(tasks ?? []).map((t) => ({ key: `k${t.id}`, date: t.due_date!, title: t.title, sub: "My task", href: t.link ?? "/dashboard/tasks" })),
    ...(deliverables ?? []).map((d) => ({
      key: `d${d.id}`,
      date: d.due_date!,
      title: d.title,
      sub: `Deliverable · ${accountName.get(d.client_account_id) ?? ""}`,
      href: `/dashboard/setups?view=deliverables&client=${d.client_account_id}#off-${d.client_account_id}`,
    })),
    ...(lots ?? []).map((l, i) => ({
      key: `h${i}`,
      date: l.expires_at.slice(0, 10),
      title: "Setup hours expire",
      sub: `${accountName.get(l.client_account_id) ?? "Client"} · bought ${Number(l.hours)} hrs`,
      href: `/dashboard/clients/${l.client_account_id}`,
    })),
    ...(videos ?? [])
      .filter((v) => v.posting_date && v.posting_date <= in14)
      .map((v) => ({
        key: `v${v.id}`,
        date: v.posting_date!.slice(0, 10),
        title: v.title,
        sub: `Content goes out · ${STAGE_LABEL[v.status] ?? v.status}`,
        href: `/dashboard/content?view=tracker&video=${v.id}#v-${v.id}`,
      })),
  ].sort((a, b) => a.date.localeCompare(b.date));

  // 7. Notifications.
  const notes: Line[] = [
    ...(accounts ?? [])
      .filter((a) => a.unassigned && a.status === "active")
      .map((a) => ({ key: `u${a.id}`, title: `${a.name} needs a setup type`, sub: "Paid through a payment link. Pick New or Existing.", href: `/dashboard/clients/${a.id}`, late: true })),
    ...(subs ?? []).map((s, i) => ({
      key: `s${i}`,
      title: `Payment problem: ${accountName.get(s.client_account_id ?? "") ?? "a client"}`,
      sub: `Their monthly access is ${s.status.replace(/_/g, " ")}.`,
      href: s.client_account_id ? `/dashboard/clients/${s.client_account_id}` : "/dashboard/payments",
      late: true,
    })),
    ...(initiations ?? [])
      .map((c) => ({ c, at: (c.notes as { submitted_at?: string } | null)?.submitted_at ?? "" }))
      // Until they're onboarded (the client page's Onboard).
      .filter(({ c, at }) => at >= weekAgo && !(accounts ?? []).find((a) => a.id === c.client_account_id)?.onboarded_at)
      .map(({ c, at }) => ({
        key: `i${c.client_account_id}`,
        title: `Setup Initiation in: ${accountName.get(c.client_account_id) ?? "a client"}`,
        sub: `Sent ${shortDay(at)}. You can get started on their go-ahead items.`,
        href: `/dashboard/clients/${c.client_account_id}`,
      })),
    ...(intake ?? []).filter((r) => !reviewedForms.has(`r${r.id}`)).map((r) => ({
      key: `f${r.id}`,
      title: `Intake form in: ${accountName.get(r.client_account_id) ?? "a client"}`,
      sub: `Sent ${shortDay(r.submitted_at)} · check it off in Forms when reviewed`,
      href: "/dashboard/intake?view=submitted",
    })),
    ...(feedback ?? []).map((f) => ({
      key: `b${f.id}`,
      title: `New feedback${f.rating ? ` (${f.rating}/5)` : ""}: ${accountName.get(f.client_account_id ?? "") ?? "a client"}`,
      sub: shortDay(f.created_at),
      href: "/dashboard/setups?view=feedback",
    })),
    // Received and not started after 5 days; once in progress, only from
    // the day before its report is due.
    ...(audits ?? [])
      .filter((a) => a.status === "received" && a.created_at < new Date(now - 5 * DAY).toISOString())
      .map((a) => ({
        key: `a${a.id}`,
        title: `Audit waiting: ${a.team_name || a.name}`,
        sub: `Requested ${shortDay(a.created_at)}`,
        href: `/admin/audits/${a.id}`,
        late: true,
      })),
    ...(audits ?? [])
      .map((a) => ({ a, due: a.status === "in_progress" ? reportDue(a.audit_date) : null }))
      .filter(({ due }) => due && due <= tomorrowISO)
      .map(({ a, due }) => ({
        key: `a${a.id}`,
        title: `Audit report ${due! < today ? "overdue" : due === today ? "due today" : "due tomorrow"}: ${a.team_name || a.name}`,
        sub: `Due ${shortDay(due)} · still in progress`,
        href: `/admin/audits/${a.id}`,
        late: true,
      })),
  ];

  // Notifications and follow-ups together, the urgent ones (red) first.
  const needsYou = [...notes, ...followUps].sort((a, b) => Number(Boolean(b.late)) - Number(Boolean(a.late)));
  const dueToday = (tasks ?? []).filter((t) => t.due_date === today).length;
  const overdue = (tasks ?? []).filter((t) => t.due_date! < today).length;
  const tile = (label: string, value: string | number, href: string, sub?: string, alert = false) => (
    <Link href={href} className="rounded-xl border border-border bg-surface px-4 py-3 hover:border-accent">
      <div className="text-xs font-semibold text-ink-soft">{label}</div>
      <div className={`mt-0.5 font-display text-2xl font-bold tabular-nums ${alert ? "text-danger" : "text-ink"}`}>{value}</div>
      {sub && <div className={`text-xs ${alert ? "text-danger" : "text-ink-faint"}`}>{sub}</div>}
    </Link>
  );

  const card = (title: string, href: string, count: number, children: React.ReactNode, cta = "See all") => (
    <section className="flex min-w-0 flex-col rounded-xl border border-border bg-surface">
      <div className="flex items-center justify-between gap-2 border-b border-border-soft px-4 py-3">
        <h2 className="text-[15px] font-bold text-ink">
          {title}
          {count > 0 && <span className="ml-2 rounded-full bg-bg px-2 py-px font-caption text-[11px] font-bold text-ink-soft">{count}</span>}
        </h2>
        <Link href={href} className="text-xs font-semibold text-accent hover:underline">
          {cta}
        </Link>
      </div>
      <div className="flex-1 px-4 py-2">{children}</div>
    </section>
  );
  const empty = (text: string) => <p className="py-2 text-sm text-ink-faint">{text}</p>;
  const lines = (items: Line[], max = 6) => (
    <ul className="divide-y divide-border-soft">
      {items.slice(0, max).map((l) => (
        <li key={l.key} className="py-2">
          <Link href={l.href} className={`text-sm font-semibold hover:text-accent ${l.late ? "text-danger" : "text-ink"}`}>
            {l.title}
          </Link>
          <div className="text-xs text-ink-faint">{l.sub}</div>
        </li>
      ))}
      {items.length > max && <li className="py-2 text-xs text-ink-faint">and {items.length - max} more</li>}
    </ul>
  );

  return (
    <>
    <div className={`mt-6 grid grid-cols-2 gap-3 ${isDev ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
      {tile("Active setups", active.length, "/dashboard/setups")}
      {tile("Questions waiting", (tickets ?? []).length, "/dashboard/setups", (tickets ?? []).length ? "From clients" : "All answered", (tickets ?? []).length > 0)}
      {tile("Tasks due today", dueToday, "/dashboard/tasks", overdue ? `${overdue} overdue` : undefined, overdue > 0)}
      {isDev && tile("Revenue this month", money(revenueThisMonth), "/dashboard/tracking")}
    </div>
    <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
      {card(
        "New leads",
        "/dashboard/contacts/leads",
        newLeads.length,
        newLeads.length ? (
          <ul className="divide-y divide-border-soft">
            {newLeads.slice(0, 6).map((l) => (
              <li key={l.id} className="py-2">
                <Link href={`/dashboard/contacts/leads?lead=${l.id}`} className="text-sm font-semibold text-ink hover:text-accent">
                  {l.name || l.email}
                </Link>
                <div className="text-xs text-ink-faint">
                  {l.source.replace(/_/g, " ")} · {shortDay(l.created_at)}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          empty("No new leads.")
        ),
      )}
      {card(
        "Needs you",
        "/dashboard/setups",
        needsYou.length,
        needsYou.length ? lines(needsYou, 10) : empty("Nothing needs you right now."),
        "Setups",
      )}
      {card(
        "Upcoming deadlines",
        "/dashboard/tasks",
        deadlines.length,
        deadlines.length ? (
          <ul className="divide-y divide-border-soft">
            {deadlines.slice(0, 8).map((d) => (
              <li key={d.key} className="flex items-start gap-3 py-2">
                <span
                  className={`w-16 shrink-0 text-xs font-semibold ${d.date < today ? "text-danger" : d.date === today ? "text-accent" : "text-ink-soft"}`}
                >
                  {d.date < today ? "Overdue" : d.date === today ? "Today" : shortDay(d.date).replace(/, \d{4}$/, "")}
                </span>
                <div className="min-w-0">
                  <Link href={d.href} className="block truncate text-sm font-semibold text-ink hover:text-accent">
                    {d.title}
                  </Link>
                  <div className="text-xs text-ink-faint">{d.sub}</div>
                </div>
              </li>
            ))}
            {deadlines.length > 8 && <li className="py-2 text-xs text-ink-faint">and {deadlines.length - 8} more</li>}
          </ul>
        ) : (
          empty("Nothing due in the next two weeks.")
        ),
        "My Tasks",
      )}
      {card(
        "Active setups",
        "/dashboard/setups",
        active.length,
        active.length ? (
          <ul className="divide-y divide-border-soft">
            {active.slice(0, 6).map((a) => {
              const left = Math.max(0, Number(a.hours_purchased) - (used.get(a.id) ?? 0));
              return (
                <li key={a.id} className="flex items-center justify-between gap-3 py-2">
                  <div className="min-w-0">
                    <Link href={`/dashboard/clients/${a.id}`} className="block truncate text-sm font-semibold text-ink hover:text-accent">
                      {a.name}
                    </Link>
                    <div className="text-xs text-ink-faint">
                      {a.setup_path === "existing" ? "Existing Setup" : "New Setup"}
                      {lastActive.get(a.id) && ` · last worked ${shortDay(lastActive.get(a.id))}`}
                    </div>
                  </div>
                  <span className="shrink-0 text-xs text-ink-soft">{a.comped ? "Comped" : `${left.toFixed(1)} hrs left`}</span>
                </li>
              );
            })}
          </ul>
        ) : (
          empty("No active setups.")
        ),
      )}
      {isDev &&
        card(
          "Recent payments",
          "/dashboard/payments",
          0,
          (payments ?? []).length ? (
            <ul className="divide-y divide-border-soft">
              {(payments ?? []).map((p) => (
                <li key={p.id} className="flex items-center gap-3 py-2">
                  <form action={hideDashboardPayment}>
                    <input type="hidden" name="id" value={p.id} />
                    <button
                      type="submit"
                      title="Seen (takes it off the dashboard)"
                      aria-label="Mark seen"
                      className="flex h-5 w-5 items-center justify-center rounded-md border border-border bg-bg hover:border-accent"
                    />
                  </form>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-ink">{p.description}</div>
                    <div className="text-xs text-ink-faint">
                      {p.email} · {isPast(p.kind) ? "before the site" : shortDay(p.paid_at)} · {paymentKindLabel(p.kind)}
                    </div>
                  </div>
                  <span className="shrink-0 text-right text-sm font-semibold tabular-nums text-ink">
                    {money(p.amount_cents)}
                    {p.refunded_cents > 0 && <span className="block text-xs font-normal text-danger">{money(p.refunded_cents)} refunded</span>}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            empty("No payments yet.")
          ),
        )}
      {card(
        "Content awaiting publication",
        "/dashboard/content?view=tracker",
        (videos ?? []).length,
        (videos ?? []).length ? (
          <ul className="divide-y divide-border-soft">
            {(videos ?? []).slice(0, 6).map((v) => (
              <li key={v.id} className="flex items-center justify-between gap-3 py-2">
                <Link
                  href={`/dashboard/content?view=tracker&video=${v.id}#v-${v.id}`}
                  className="min-w-0 truncate text-sm font-semibold text-ink hover:text-accent"
                >
                  {v.title}
                </Link>
                <span className="shrink-0 text-xs text-ink-soft">
                  {STAGE_LABEL[v.status] ?? v.status}
                  {v.posting_date && ` · ${shortDay(v.posting_date).replace(/, \d{4}$/, "")}`}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          empty("Nothing in the works.")
        ),
        "Production",
      )}
    </div>
    </>
  );
}

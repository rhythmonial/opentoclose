import type { Metadata } from "next";
import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireStaffPage, shortDay } from "@/lib/staff";
import { parseFields } from "@/lib/clientService";
import { INITIATION_STEP_KEY } from "@/lib/existingInitiation";
import { deleteIntakeForm, setSubmissionReviewed } from "../client-service/actions";
import { IntakeFormEditor } from "./IntakeFormEditor";
import { NewFormButton } from "./NewFormButton";
import { CopyLinkButton } from "@/components/CopyLinkButton";
import { siteOrigin } from "@/lib/site-origin";

export const metadata: Metadata = { title: "Forms | OTC Setup with Josie" };

const answerText = (v: unknown) => (v === true ? "Yes" : v === false ? "No" : typeof v === "string" && v.trim() ? v : "\u2014");

// The forms built into the site (their questions live in the code, or in
// Content > Production for Setup Initiation). Client-only pages preview as
// a client with staff "view as".
const BUILT_IN = [
  { key: "audit", title: "$55 OTC Audit request", path: "/audit", who: "Anyone" },
  { key: "info", title: "Request info", path: "/pricing", who: "Anyone" },
  { key: "founding", title: "Founding Group application", path: "/founding", who: "Anyone" },
  { key: "signup", title: "Sign up", path: "/signup", who: "Anyone" },
  { key: "new_setup", title: "New Setup questionnaire", path: "/setup", who: "New Setup clients" },
  { key: "existing_setup", title: "Setup Initiation", path: "/portal/initiation", who: "Existing Setup clients", edit: "/dashboard/production?view=existing" },
  { key: "feedback", title: "Client feedback", path: "/portal/feedback", who: "Clients" },
] as const;

// Event registration forms come from one template; each event's form (its
// title, dates, poll and join link) is set up in Social Media > Events.
const EVENT_FORM = "Event registration";

type Submission = { key: string; form: string; who: string; at: string; href: string };

// Clients > Intake Forms: Submitted (everything sent through the site's
// forms, newest first) and Existing (every form: preview, copy its link, or
// open a built form in the editor). The tab is in the address (?view=); one
// built form opens at a time (?form=).
export default async function IntakePage({ searchParams }: { searchParams: Promise<{ form?: string; view?: string; type?: string }> }) {
  await requireStaffPage();
  const sp = await searchParams;
  const view = sp.view === "existing" ? "existing" : "submitted";
  const db = createAdminClient();
  const origin = await siteOrigin();
  const [
    { data: forms },
    { data: responses },
    { data: accounts },
    { data: initiations },
    { data: audits },
    { data: founding },
    { data: leads },
    { data: questionnaires },
    { data: feedback },
    { data: members },
    { data: events },
    { data: eventRegs },
    { data: reviews },
  ] = await Promise.all([
    db.from("intake_forms").select("*").order("created_at"),
    db.from("intake_responses").select("*").order("submitted_at", { ascending: false }),
    db.from("client_accounts").select("id, name"),
    db.from("client_setup_checks").select("client_account_id, notes, checked, skipped").eq("step_key", INITIATION_STEP_KEY),
    db.from("audit_requests").select("id, name, team_name, created_at").order("created_at", { ascending: false }).limit(200),
    db.from("founding_applications").select("id, first_name, last_name, business_name, created_at").order("created_at", { ascending: false }).limit(200),
    db.from("leads").select("id, name, email, source, created_at").in("source", ["request_info", "signup"]).order("created_at", { ascending: false }).limit(200),
    db.from("setup_initiation").select("id, client_id, business_name, first_name, last_name, created_at"),
    db.from("client_feedback").select("id, client_account_id, name, rating, source, created_at").eq("source", "portal"),
    db.from("profiles").select("id, client_account_id"),
    db.from("events").select("id, slug, title, open").order("created_at", { ascending: false }),
    db.from("event_registrations").select("id, event_id, first_name, last_name, created_at").order("created_at", { ascending: false }).limit(500),
    db.from("submission_reviews").select("key"),
  ]);
  const reviewed = new Set((reviews ?? []).map((r) => r.key));
  const eventTitle = new Map((events ?? []).map((e) => [e.id, e.title]));
  const accountName = new Map((accounts ?? []).map((a) => [a.id, a.name]));
  const accountOf = new Map((members ?? []).map((m) => [m.id, m.client_account_id]));
  const open = (forms ?? []).find((f) => f.id === sp.form) ?? null;
  const sentInitiations = (initiations ?? [])
    .map((c) => ({ ...c, sentAt: (c.notes as { submitted_at?: string } | null)?.submitted_at ?? null }))
    .filter((c) => c.sentAt);
  const formTitle = new Map((forms ?? []).map((f) => [f.id, f.title]));

  const submissions: Submission[] = [
    ...(responses ?? []).map((r) => ({
      key: `r${r.id}`,
      form: formTitle.get(r.form_id) ?? "Intake form",
      who: accountName.get(r.client_account_id) ?? "Client",
      at: r.submitted_at,
      href: `/dashboard/intake?form=${r.form_id}`,
    })),
    ...sentInitiations.map((c) => ({
      key: `i${c.client_account_id}`,
      form: "Setup Initiation",
      who: `${accountName.get(c.client_account_id) ?? "Client"} · ${c.checked?.length ?? 0} go ahead, ${c.skipped?.length ?? 0} to discuss`,
      at: c.sentAt!,
      href: `/portal/initiation?as=${c.client_account_id}`,
    })),
    ...(questionnaires ?? []).map((q) => {
      const acct = accountOf.get(q.client_id);
      return {
        key: `q${q.id}`,
        form: "New Setup questionnaire",
        who: (acct && accountName.get(acct)) || q.business_name || `${q.first_name} ${q.last_name}`,
        at: q.created_at,
        href: acct ? `/dashboard/clients/${acct}` : "/dashboard/setups",
      };
    }),
    ...(audits ?? []).map((a) => ({
      key: `a${a.id}`,
      form: "$55 OTC Audit request",
      who: a.team_name ? `${a.name} · ${a.team_name}` : a.name,
      at: a.created_at,
      href: `/admin/audits/${a.id}`,
    })),
    ...(founding ?? []).map((f) => ({
      key: `f${f.id}`,
      form: "Founding Group application",
      who: `${f.first_name} ${f.last_name}${f.business_name ? ` · ${f.business_name}` : ""}`,
      at: f.created_at,
      href: "/dashboard/setups",
    })),
    ...(leads ?? []).map((l) => ({
      key: `l${l.id}`,
      form: l.source === "signup" ? "Sign up" : "Request info",
      who: l.name || l.email,
      at: l.created_at,
      href: "/dashboard/contacts/leads",
    })),
    ...(feedback ?? []).map((f) => ({
      key: `b${f.id}`,
      form: "Client feedback",
      who: `${accountName.get(f.client_account_id ?? "") ?? f.name ?? "Client"}${f.rating ? ` · ${f.rating}/5` : ""}`,
      at: f.created_at,
      href: "/dashboard/setups?view=feedback",
    })),
    ...(eventRegs ?? []).map((r) => ({
      key: `e${r.id}`,
      form: EVENT_FORM,
      who: `${r.first_name} ${r.last_name} · ${eventTitle.get(r.event_id) ?? "Event"}`,
      at: r.created_at,
      href: `/dashboard/socials?tab=events&event=${r.event_id}#event-${r.event_id}`,
    })),
  ].sort((x, y) => y.at.localeCompare(x.at));
  const countBy = new Map<string, number>();
  for (const x of submissions) countBy.set(x.form, (countBy.get(x.form) ?? 0) + 1);
  const types = [...countBy.keys()].sort();
  const shown = sp.type ? submissions.filter((x) => x.form === sp.type) : submissions;

  if (open) {
    const fields = parseFields(open.fields);
    const answers = (responses ?? []).filter((r) => r.form_id === open.id);
    return (
      <main className="mx-auto w-full max-w-4xl px-4 py-8">
        <Link href="/dashboard/intake?view=existing" className="text-sm font-medium text-accent">
          &larr; All forms
        </Link>
        <h1 className="mt-2 font-display text-2xl font-bold text-navy">{open.title}</h1>
        <div className="mt-4">
          <IntakeFormEditor
            key={open.updated_at}
            form={{ id: open.id, title: open.title, description: open.description, active: open.active, fields }}
          />
        </div>
        <section className="mt-6">
          <h2 className="text-sm font-bold text-ink">Answers ({answers.length})</h2>
          {answers.length === 0 ? (
            <p className="mt-2 text-sm text-ink-faint">No one has filled it in yet.</p>
          ) : (
            <div className="mt-2 flex flex-col gap-2">
              {answers.map((r) => {
                const a = (r.answers as Record<string, unknown>) ?? {};
                return (
                  <details key={r.id} className="rounded-xl border border-border bg-surface">
                    <summary className="flex cursor-pointer flex-wrap items-center gap-2 px-4 py-3 text-sm">
                      <span className="font-semibold text-ink">{accountName.get(r.client_account_id) ?? "Client"}</span>
                      <span className="ml-auto text-xs text-ink-faint">Sent {shortDay(r.submitted_at)}</span>
                    </summary>
                    <dl className="grid grid-cols-1 gap-x-4 gap-y-2 border-t border-border-soft px-4 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
                      {fields.map((f) => (
                        <div key={f.id} className="contents">
                          <dt className="text-xs font-semibold text-ink-soft">{f.label}</dt>
                          <dd className="whitespace-pre-wrap text-sm text-ink">{answerText(a[f.id])}</dd>
                        </div>
                      ))}
                    </dl>
                  </details>
                );
              })}
            </div>
          )}
        </section>
        <form action={deleteIntakeForm} className="mt-8 border-t border-border-soft pt-4">
          <input type="hidden" name="id" value={open.id} />
          <button type="submit" className="text-xs font-semibold text-danger hover:underline">
            Delete this form and its answers
          </button>
        </form>
      </main>
    );
  }

  const tab = (key: string, label: string) => (
    <Link
      href={`/dashboard/intake?view=${key}`}
      className={`border-b-2 px-1 pb-2 text-sm font-semibold ${
        view === key ? "border-accent text-accent" : "border-transparent text-ink-soft hover:text-ink"
      }`}
    >
      {label}
    </Link>
  );
  const th = "px-3 py-2 text-left text-xs font-semibold text-ink-soft";
  const action = "rounded-md border border-border bg-surface px-2.5 py-1 text-xs font-semibold text-accent hover:border-accent";

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold text-navy">Forms</h1>
        {view === "existing" && <NewFormButton />}
      </div>
      <nav className="mt-5 flex gap-6 border-b border-border">
        {tab("submitted", "Submitted")}
        {tab("existing", "Existing")}
      </nav>

      {view === "submitted" ? (
        <>
          <div className="mt-4 flex flex-wrap gap-1.5">
            <Link
              href="/dashboard/intake?view=submitted"
              className={`rounded-full px-3 py-1 text-xs font-semibold ${!sp.type ? "bg-accent text-white" : "bg-bg text-ink-soft hover:text-ink"}`}
            >
              All ({submissions.length})
            </Link>
            {types.map((t) => (
              <Link
                key={t}
                href={`/dashboard/intake?view=submitted&type=${encodeURIComponent(t)}`}
                className={`rounded-full px-3 py-1 text-xs font-semibold ${sp.type === t ? "bg-accent text-white" : "bg-bg text-ink-soft hover:text-ink"}`}
              >
                {t} ({countBy.get(t)})
              </Link>
            ))}
          </div>
          <div className="mt-3 overflow-x-auto rounded-xl border border-border bg-surface">
            <table className="w-full text-sm">
              <thead className="border-b border-border bg-bg">
                <tr>
                  <th className={th}>Form</th>
                  <th className={th}>From</th>
                  <th className={`${th} text-right`}>Sent</th>
                  <th className={`${th} w-10 text-center`} title="Reviewed">
                    <span className="sr-only">Reviewed</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-soft">
                {shown.slice(0, 300).map((x) => (
                  <tr key={x.key}>
                    <td className="px-3 py-2 text-ink-soft">{x.form}</td>
                    <td className="px-3 py-2">
                      <Link href={x.href} className="font-semibold text-ink hover:text-accent">
                        {x.who}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right text-xs text-ink-faint">{shortDay(x.at)}</td>
                    <td className="px-3 py-2 text-center">
                      <form action={setSubmissionReviewed}>
                        <input type="hidden" name="key" value={x.key} />
                        <input type="hidden" name="reviewed" value={reviewed.has(x.key) ? "0" : "1"} />
                        <button
                          type="submit"
                          aria-label={reviewed.has(x.key) ? "Mark not reviewed" : "Mark reviewed"}
                          title={reviewed.has(x.key) ? "Reviewed (click to undo)" : "Mark reviewed (takes it off the dashboard)"}
                          className={`flex h-5 w-5 items-center justify-center rounded-md border ${
                            reviewed.has(x.key) ? "border-success bg-success text-white" : "border-border bg-bg hover:border-accent"
                          }`}
                        >
                          {reviewed.has(x.key) && (
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                              <path d="m5 12 5 5 9-11" />
                            </svg>
                          )}
                        </button>
                      </form>
                    </td>
                  </tr>
                ))}
                {shown.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-3 py-6 text-center text-ink-faint">
                      Nothing submitted yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <div className="mt-4 overflow-x-auto rounded-xl border border-border bg-surface">
          <table className="w-full text-sm">
            <thead className="border-b border-border bg-bg">
              <tr>
                <th className={th}>Form</th>
                <th className={th}>For</th>
                <th className={`${th} text-right`}>Submitted</th>
                <th className={`${th} text-right`} />
              </tr>
            </thead>
            <tbody className="divide-y divide-border-soft">
              {(forms ?? []).map((f) => {
                const n = parseFields(f.fields).length;
                return (
                  <tr key={f.id}>
                    <td className="px-3 py-2">
                      <Link href={`/dashboard/intake?form=${f.id}`} className="font-semibold text-ink hover:text-accent">
                        {f.title}
                      </Link>
                      <div className="text-xs text-ink-faint">
                        Built here · {n} question{n === 1 ? "" : "s"} ·{" "}
                        <span className={f.active ? "font-semibold text-success" : ""}>{f.active ? "On" : "Off"}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2 text-xs text-ink-soft">Clients (setup page)</td>
                    <td className="px-3 py-2 text-right text-ink">{countBy.get(f.title) ?? 0}</td>
                    <td className="px-3 py-2">
                      <div className="flex justify-end gap-1.5">
                        <a href={`/portal/forms/${f.id}`} target="_blank" rel="noreferrer" className={action}>
                          Preview
                        </a>
                        <CopyLinkButton link={`${origin}/portal/forms/${f.id}`} />
                        <Link href={`/dashboard/intake?form=${f.id}`} className={action}>
                          Open
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {BUILT_IN.map((f) => (
                <tr key={f.key}>
                  <td className="px-3 py-2">
                    <div className="font-semibold text-ink">{f.title}</div>
                    <div className="text-xs text-ink-faint">Built into the site · {f.path}</div>
                  </td>
                  <td className="px-3 py-2 text-xs text-ink-soft">{f.who}</td>
                  <td className="px-3 py-2 text-right text-ink">{countBy.get(f.title) ?? 0}</td>
                  <td className="px-3 py-2">
                    <div className="flex justify-end gap-1.5">
                      <a href={f.path} target="_blank" rel="noreferrer" className={action}>
                        Preview
                      </a>
                      <CopyLinkButton link={`${origin}${f.path}`} />
                      {"edit" in f ? (
                        <Link href={f.edit} className={action} title="Its items are edited in Content > Production">
                          Open
                        </Link>
                      ) : (
                        <span className="w-[52px]" aria-hidden />
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              <tr>
                <td className="px-3 py-2">
                  <div className="font-semibold text-ink">
                    {EVENT_FORM} <span className="ml-1 rounded-full bg-bg px-2 py-0.5 text-[11px] font-semibold text-ink-soft">Template</span>
                  </div>
                  <div className="text-xs text-ink-faint">
                    Name, email and a date poll · each event&rsquo;s form is set up in Social Media &gt; Events
                  </div>
                </td>
                <td className="px-3 py-2 text-xs text-ink-soft">Anyone (shared on social media)</td>
                <td className="px-3 py-2 text-right text-ink">{countBy.get(EVENT_FORM) ?? 0}</td>
                <td className="px-3 py-2">
                  <div className="flex justify-end gap-1.5">
                    <Link href="/dashboard/socials?tab=events" className={action}>
                      New event
                    </Link>
                  </div>
                </td>
              </tr>
              {(events ?? []).map((e) => (
                <tr key={e.id}>
                  <td className="py-2 pl-8 pr-3">
                    <div className="text-ink">↳ {e.title}</div>
                    <div className="text-xs text-ink-faint">
                      From the template ·{" "}
                      <span className={e.open ? "font-semibold text-success" : ""}>{e.open ? "Open" : "Closed"}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2 text-xs text-ink-soft">Anyone</td>
                  <td className="px-3 py-2 text-right text-ink">
                    {(eventRegs ?? []).filter((r) => r.event_id === e.id).length}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex justify-end gap-1.5">
                      <a href={`/events/${e.slug}`} target="_blank" rel="noreferrer" className={action}>
                        Preview
                      </a>
                      <CopyLinkButton link={`${origin}/events/${e.slug}`} />
                      <Link href={`/dashboard/socials?tab=events&event=${e.id}#event-${e.id}`} className={action} title="Edited in Social Media > Events">
                        Open
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}

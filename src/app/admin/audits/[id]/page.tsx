import Link from "next/link";
import { notFound } from "next/navigation";
import { accessLabel, AUDIT_TZ, easternYmd, formatYmd, isBundleHours, reportDue, upsellPricing } from "@/lib/audits";
import { decryptCredential } from "@/lib/auditCredentials";
import { requireStaff } from "../staff";
import { StatusBadge } from "../StatusBadge";
import { StatusDates } from "./AuditDates";
import { DeleteAudit } from "./DeleteAudit";
import { LinkInput } from "./LinkInput";
import { AutoSaveForm } from "./AutoSaveForm";
import { PayLink } from "./PayLink";
import { PasswordInput, UsernameInput } from "./PasswordInput";
import { TeamOwner } from "./TeamOwner";
import { CopyAccessLink } from "@/components/CopyAccessLink";
import { auditReportLink } from "@/lib/auditReportFile";
import { UpsellFields } from "./UpsellFields";
import { AuditEmails } from "./AuditEmails";
import { auditTemplates } from "@/lib/cannedEmails";
import { recipientsFor } from "@/lib/emailRecipients";
import { auditPayLink } from "@/lib/auditCheckout";
import { siteOrigin } from "@/lib/site-origin";

const INPUT =
  "w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-accent";
const LABEL = "font-caption text-[11px] font-semibold uppercase tracking-wide text-ink-faint";

// One audit request: who they are, its dates, their login and setup, then
// the status, links, upsell and notes to keep up to date. It's all one form
// with one Save.
export default async function AuditRequestPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const { id } = await params;
  const { saved, error } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await requireStaff();
  const templates = await auditTemplates(supabase);
  const { data: r } = await supabase.from("audit_requests").select("*").eq("id", id).maybeSingle();
  if (!r) notFound();
  const { data: owner } = r.owner_contact_id
    ? await supabase
        .from("email_contacts")
        .select("id, email, first_name, last_name, company, phone")
        .eq("id", r.owner_contact_id)
        .maybeSingle()
    : { data: null };
  // The team owner and the contact's connections are copied on the emails
  // (not whoever it goes to).
  const { cc: copied } = await recipientsFor(supabase, [r.email], owner ? [owner.email] : []);
  const ownerCc = copied.length ? copied.join(",") : null;
  const { data: emailRows } = await supabase.from("audit_emails").select("*").eq("audit_id", r.id).order("created_at", { ascending: false });
  const drafts: Record<string, { subject: string; body: string }> = {};
  for (const e of emailRows ?? []) if (!e.sent_at) drafts[e.template_key] = { subject: e.subject, body: e.body };
  const history = (emailRows ?? []).flatMap((e) => (e.sent_at ? [{ ...e, sent_at: e.sent_at }] : []));
  const [requesterFirst, ...requesterRest] = r.name.trim().split(/\s+/);
  const password = decryptCredential(r.otc_password_enc);
  const hasLogin = Boolean(r.otc_username?.trim() && password);
  const origin = await siteOrigin();
  // The pay links: this audit's upsell link and the standard hourly and
  // bundle links (made when upsell hours are saved).
  const { data: links } = await supabase
    .from("payment_links")
    .select("kind, url, amount_cents, audit_id")
    .eq("active", true)
    .or(`audit_id.eq.${r.id},kind.eq.hourly,kind.eq.bundle`)
    .order("created_at", { ascending: false });
  const upsellPay = (links ?? []).find((l) => l.kind === "upsell" && l.audit_id === r.id) ?? null;

  return (
    <main className="flex flex-1 justify-center bg-bg px-4 py-10">
      <div className="w-full max-w-3xl">
        <div className="flex items-center justify-between gap-3">
          <Link href="/dashboard/clients" className="text-sm font-medium text-accent">
            &larr; Back to clients
          </Link>
          <StatusBadge status={r.status} />
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-display text-2xl font-bold text-ink">
            {r.name} <span className="font-sans text-base font-normal text-ink-soft">({r.team_name})</span>
          </h1>
        </div>
        <p className="mt-1 text-sm text-ink-soft">
          <a href={`mailto:${r.email}`} className="text-accent hover:underline">
            {r.email}
          </a>
          {r.phone && (
            <>
              {" "}
              &middot;{" "}
              <a href={`tel:${r.phone}`} className="text-accent hover:underline">
                {r.phone}
              </a>
            </>
          )}
        </p>

        {saved && (
          <div className="mt-4 rounded-lg border border-success/30 bg-success-soft px-4 py-2.5 text-sm text-success">Saved.</div>
        )}
        {error && (
          <div className="mt-4 rounded-lg border border-danger/30 bg-danger/5 px-4 py-2.5 text-sm text-danger">{error}</div>
        )}

        <AutoSaveForm>
          <input type="hidden" name="id" value={r.id} />
          <section className="mt-5 flex flex-col gap-5 rounded-xl border border-border bg-surface p-5 text-sm">
            <div className="grid grid-cols-2 gap-x-6">
              <div>
                <div className={LABEL}>Requested</div>
                <EasternWhen iso={r.created_at} />
              </div>
              <div>
                <div className={LABEL}>Paid</div>
                {r.paid_at ? (
                  <EasternWhen iso={r.paid_at} />
                ) : (
                  <PayLink
                    link={auditPayLink(origin, r.id)}
                    email={r.email}
                    cc={ownerCc}
                    name={r.name}
                    team={r.team_name}
                    template={templates.find((t) => t.key === "payment_link") ?? templates[0]}
                  />
                )}
              </div>
            </div>
            <div className="border-t border-border-soft pt-4">
              <h2 className={LABEL}>About their setup</h2>
              <p className="mt-1 whitespace-pre-wrap text-ink">{r.frustrations}</p>
              {r.anything_else && (
                <>
                  <h2 className={`mt-4 ${LABEL}`}>Anything else</h2>
                  <p className="mt-1 whitespace-pre-wrap text-ink">{r.anything_else}</p>
                </>
              )}
            </div>
            <div className="border-t border-border-soft pt-4">
              <div className="mb-2 flex justify-end">
                <CopyAccessLink kind="owner" auditId={r.id} label="Copy owner-details link" />
              </div>
              <TeamOwner
                auditId={r.id}
                owner={owner}
                requester={{
                  first_name: requesterFirst,
                  last_name: requesterRest.join(" "),
                  email: r.email,
                  phone: r.phone ?? "",
                  company: r.team_name,
                }}
              />
            </div>
            <div className="grid grid-cols-1 gap-x-6 gap-y-3 border-t border-border-soft pt-4 sm:grid-cols-3">
              <div>
                <div className={LABEL}>Login</div>
                <div className="mt-1 text-ink">{accessLabel(r.access_method)}</div>
              </div>
              <label className="flex flex-col gap-1">
                <span className={LABEL}>OTC username</span>
                <UsernameInput name="otc_username" initial={r.otc_username ?? ""} />
              </label>
              <label className="flex flex-col gap-1">
                <span className={LABEL}>OTC password</span>
                <PasswordInput name="otc_password" initial={password ?? ""} />
                {r.otc_password_enc && password === null && (
                  <span className="text-xs text-danger">The saved password couldn&rsquo;t be read; retype it.</span>
                )}
              </label>
            </div>
          </section>

          {/* Emails: preview, edit, copy and send, and what was sent. */}
            <AuditEmails
              templates={templates}
              auditId={r.id}
              drafts={drafts}
              history={history}
              email={r.email}
              cc={ownerCc}
              fields={{
                name: r.name,
                greeting: owner?.first_name?.trim() ? `${owner.first_name.trim()} & Team` : requesterFirst,
                team: r.team_name,
                audit_date: formatYmd(r.audit_date),
                report_due: formatYmd(reportDue(r.audit_date)),
                payment_link: auditPayLink(origin, r.id),
                video_link: r.video_link ?? "(link coming)",
                report_link: auditReportLink(origin, r.id),
                upsell_hours: r.upsell_hours === null ? "[hours]" : String(r.upsell_hours),
                audit_fee: `$${r.fee}`,
                upsell_pricing: r.upsell_hours ? upsellPricing(Number(r.upsell_hours)) : "[pricing]",
                upsell_link: upsellPay?.url ?? "[save the upsell hours to make the pay link]",
                hourly_link: `${origin}/audit/setup/${r.id}?plan=hourly`,
                bundle_link: `${origin}/audit/setup/${r.id}?plan=bundle`,
                has_upsell: Boolean(r.upsell_hours && Number(r.upsell_hours) > 0),
                is_bundle: isBundleHours(r.upsell_hours ? Number(r.upsell_hours) : null),
                upsell_amount:
                  r.upsell_amount === null
                    ? "[amount]"
                    : Number(r.upsell_amount).toLocaleString("en-US", { style: "currency", currency: "USD" }),
                has_login: hasLogin,
              }}
            />

          <section className="mt-5 flex flex-col gap-4 rounded-xl border border-border bg-surface p-5">
            <StatusDates
              initialStatus={r.status}
              initialAuditDate={r.audit_date ?? ""}
              initialDelivered={easternYmd(r.delivered_at)}
            />
            <div className="grid grid-cols-2 gap-x-4 gap-y-4 sm:gap-x-6">
              <div className="flex min-w-0 flex-col gap-1.5">
                <span className="flex items-center gap-1">
                  <span className="mr-auto text-sm font-medium text-ink">Report</span>
                  <Link href={`/admin/audits/${r.id}/report`} title="Edit the report" aria-label="Edit the report" className="rounded-md p-1 text-accent hover:bg-accent-soft/40">
                    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></svg>
                  </Link>
                  <a href={r.report_link || `/audit/report/${r.id}`} target="_blank" rel="noopener noreferrer" title="View the report as the client sees it" aria-label="View the report" className="rounded-md p-1 text-accent hover:bg-accent-soft/40">
                    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>
                  </a>
                  <a href={`/admin/audits/${r.id}/report/pdf`} title="Download the report (PDF)" aria-label="Download the report" className="rounded-md p-1 text-accent hover:bg-accent-soft/40">
                    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v12" /><path d="M7 10l5 5 5-5" /><path d="M5 21h14" /></svg>
                  </a>
                </span>
                <LinkInput name="report_link" initial={r.report_link ?? ""} fallback={auditReportLink(origin, r.id)} />
              </div>
              <div className="flex min-w-0 flex-col gap-1.5">
                <span className="flex items-center gap-1">
                  <span className="mr-auto text-sm font-medium text-ink">Presentation</span>
                  <Link href={`/admin/audits/${r.id}/presentation`} title="Edit the presentation" aria-label="Edit the presentation" className="rounded-md p-1 text-accent hover:bg-accent-soft/40">
                    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></svg>
                  </Link>
                  <a href={r.video_link || `/audit/slides/${r.id}`} target="_blank" rel="noopener noreferrer" title="View the presentation as the client sees it" aria-label="View the presentation" className="rounded-md p-1 text-accent hover:bg-accent-soft/40">
                    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>
                  </a>
                  <a href={`/admin/audits/${r.id}/presentation/pdf`} title="Download the presentation (PDF)" aria-label="Download the presentation" className="rounded-md p-1 text-accent hover:bg-accent-soft/40">
                    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v12" /><path d="M7 10l5 5 5-5" /><path d="M5 21h14" /></svg>
                  </a>
                </span>
                <LinkInput name="video_link" initial={r.video_link ?? ""} fallback={`${origin}/audit/slides/${r.id}`} />
              </div>
            </div>
            <UpsellFields
              initial={r.upsell_hours === null ? "" : String(r.upsell_hours)}
              fee={r.fee}
              payLink={upsellPay ? { url: upsellPay.url, amount: upsellPay.amount_cents / 100 } : null}
              hourlyUrl={`${origin}/audit/setup/${r.id}?plan=hourly`}
              bundleUrl={`${origin}/audit/setup/${r.id}?plan=bundle`}
            />
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-ink">Notes</span>
              <textarea name="notes" rows={5} defaultValue={r.notes ?? ""} className={INPUT} />
            </label>
            <p className="text-xs text-ink-faint">
              Setting In progress (or later) stamps the paid date if there isn&rsquo;t one. Setting Delivered
              or Upsold without a delivered date uses today.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button type="submit" className="rounded-lg bg-accent px-6 py-2.5 text-sm font-semibold text-white">
                Save &amp; Close
              </button>
              <DeleteAudit id={r.id} name={r.name} />
            </div>
          </section>
        </AutoSaveForm>
      </div>
    </main>
  );
}

// A time in Eastern: the date, then the time on the next line.
function EasternWhen({ iso }: { iso: string | null }) {
  if (!iso) return <div className="mt-1 text-ink">&mdash;</div>;
  const d = new Date(iso);
  return (
    <div className="mt-1 text-ink">
      <div>{d.toLocaleDateString("en-US", { timeZone: AUDIT_TZ, month: "short", day: "numeric", year: "numeric" })}</div>
      <div className="text-xs text-ink-soft">
        {d.toLocaleTimeString("en-US", { timeZone: AUDIT_TZ, hour: "numeric", minute: "2-digit", timeZoneName: "short" })}
      </div>
    </div>
  );
}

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

export const metadata: Metadata = { title: "Emails | OTC Setup with Josie" };

const INPUT = "rounded-lg border border-border bg-bg px-2.5 py-1.5 text-sm text-ink";
const VIEWS = [
  ["drafting", "Drafting"],
  ["canned", "Canned emails"],
] as const;
const ORDER = ["Audit", "Offboarding", "My canned emails", "Sent automatically to clients", "Sent automatically to you"];
const NOTE: Record<string, string> = {
  Audit: "These are the emails on each audit's page; edits here show up there.",
  "Sent automatically to clients": "Copies of what the site sends on its own, to draft from. Editing them here doesn't change what the site sends.",
  "Sent automatically to you": "Copies of the notices the site sends you, for reference. Editing them here doesn't change what the site sends.",
};

// HQ > Emails: Drafting (a canned email filled in for a client, sent from
// your email app) and Canned emails (every email the site uses, to edit,
// plus your own). The tab and picks are in the address.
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
  const drafting = emails.filter((e) => e.category !== "Sent automatically to you");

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
            <summary className="cursor-pointer text-sm font-semibold text-accent">+ New canned email</summary>
            <form action={addCannedEmail} className="mt-3 flex flex-col gap-2">
              <div className="flex flex-wrap gap-2">
                <input name="label" required placeholder="Name" className={`${INPUT} min-w-[200px] flex-1`} />
                <input name="category" list="email-categories" placeholder="Section (My canned emails)" className={`${INPUT} min-w-[200px]`} />
              </div>
              <input name="subject" placeholder="Subject" className={INPUT} />
              <textarea name="body" rows={8} placeholder="Email" className={INPUT} />
              <p className="text-xs text-ink-faint">
                Fill-ins: {"{{first_name}}"}, {"{{name}}"}, {"{{email}}"}, {"{{team}}"} (the business), {"{{hours_used}}"}, {"{{hours_purchased}}"}. **Bold** and
                [link words](https://&hellip;) work too.
              </p>
              <div>
                <button type="submit" className="rounded-lg bg-accent px-4 py-1.5 text-sm font-semibold text-white">
                  Add
                </button>
              </div>
            </form>
            <datalist id="email-categories">
              {categories
                .filter((c) => !c.startsWith("Sent automatically"))
                .map((c) => (
                  <option key={c} value={c} />
                ))}
            </datalist>
          </details>

          {categories.map((c) => (
            <section key={c}>
              <h2 className="font-display text-base font-bold text-ink">{c}</h2>
              {NOTE[c] && <p className="mt-0.5 text-xs text-ink-faint">{NOTE[c]}</p>}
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
                          {e.automatic && <span className="shrink-0 rounded-full bg-border-soft px-2 py-0.5 text-[11px] font-semibold text-ink-soft">Automatic</span>}
                        </>
                      }
                    >
                      <form action={updateCannedEmail} className="flex flex-col gap-2 border-t border-border-soft px-4 py-3">
                        <input type="hidden" name="id" value={e.id} />
                        <div className="flex flex-wrap gap-2">
                          <input name="label" required defaultValue={e.label} aria-label="Name" className={`${INPUT} min-w-[200px] flex-1`} />
                          {!e.key && (
                            <input name="category" list="email-categories" defaultValue={e.category} aria-label="Section" className={`${INPUT} min-w-[200px]`} />
                          )}
                        </div>
                        <input name="subject" defaultValue={e.subject} aria-label="Subject" className={INPUT} />
                        <textarea name="body" defaultValue={e.body} rows={12} aria-label="Email" className={`${INPUT} font-mono text-[13px]`} />
                        <div className="flex items-center justify-end gap-4">
                          {!e.key && (
                            <button type="submit" formAction={deleteCannedEmail} formNoValidate className="text-xs font-semibold text-ink-soft hover:text-danger">
                              Delete
                            </button>
                          )}
                          <Link href={`/dashboard/emails?view=drafting&template=${e.id}`} className="text-xs font-semibold text-accent hover:underline">
                            Draft with it
                          </Link>
                          <button type="submit" className="rounded-lg bg-accent px-4 py-1.5 text-sm font-semibold text-white">
                            Save
                          </button>
                        </div>
                      </form>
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

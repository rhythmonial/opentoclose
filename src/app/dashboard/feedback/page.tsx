import type { Metadata } from "next";
import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireStaffPage, shortDay } from "@/lib/staff";
import { addFeedback, deleteFeedback, requestFeedback } from "../client-service/actions";

export const metadata: Metadata = { title: "Client Feedback | OTC Setup with Josie" };

const INPUT = "rounded-lg border border-border bg-bg px-2.5 py-1.5 text-sm text-ink";
const stars = (n: number | null) => (n ? "\u2605".repeat(n) + "\u2606".repeat(5 - n) : "No rating");

// Clients > Feedback: what clients said (from their portal's feedback page,
// or entered here), the average rating, and a way to ask for it.
export default async function FeedbackPage() {
  await requireStaffPage();
  const db = createAdminClient();
  const [{ data: feedback }, { data: accounts }] = await Promise.all([
    db.from("client_feedback").select("*").order("created_at", { ascending: false }),
    db.from("client_accounts").select("id, name, status").order("name"),
  ]);
  const accountName = new Map((accounts ?? []).map((a) => [a.id, a.name]));
  const rated = (feedback ?? []).filter((f) => f.rating);
  const avg = rated.length ? rated.reduce((s, f) => s + (f.rating ?? 0), 0) / rated.length : null;
  const options = (accounts ?? []).filter((a) => a.status !== "churned");

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <h1 className="font-display text-2xl font-bold text-navy">Client Feedback</h1>
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-surface p-4">
          <div className="text-xs font-semibold text-ink-soft">Average rating</div>
          <div className="mt-1 font-display text-2xl font-bold text-ink">{avg ? `${avg.toFixed(1)} / 5` : "\u2014"}</div>
          <div className="mt-0.5 text-xs text-ink-faint">{rated.length} rating{rated.length === 1 ? "" : "s"}</div>
        </div>
        <form action={requestFeedback} className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-4 sm:col-span-2">
          <div className="text-xs font-semibold text-ink-soft">Ask a client for feedback</div>
          <div className="flex flex-wrap gap-2">
            <select name="client_account_id" required defaultValue="" className={`${INPUT} flex-1`}>
              <option value="" disabled>
                Pick a client
              </option>
              {options.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            <button type="submit" className="rounded-lg bg-accent px-4 py-1.5 text-sm font-semibold text-white">
              Email the owner
            </button>
          </div>
          <p className="text-xs text-ink-faint">They get a link to their portal&rsquo;s feedback page. It&rsquo;s logged in Communications.</p>
        </form>
      </div>

      <details className="mt-4 rounded-xl border border-border bg-surface">
        <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-ink">Add feedback you got another way</summary>
        <form action={addFeedback} className="grid grid-cols-1 gap-2 border-t border-border-soft p-4 sm:grid-cols-3">
          <select name="client_account_id" required defaultValue="" className={INPUT}>
            <option value="" disabled>
              Client
            </option>
            {options.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          <input name="name" placeholder="Who said it" className={INPUT} />
          <select name="rating" defaultValue="" className={INPUT}>
            <option value="">No rating</option>
            {[5, 4, 3, 2, 1].map((n) => (
              <option key={n} value={n}>
                {n} star{n === 1 ? "" : "s"}
              </option>
            ))}
          </select>
          <textarea name="comment" rows={3} required placeholder="What they said" className={`${INPUT} sm:col-span-3`} />
          <div>
            <button type="submit" className="rounded-lg bg-accent px-4 py-1.5 text-sm font-semibold text-white">
              Save
            </button>
          </div>
        </form>
      </details>

      <ul className="mt-5 flex flex-col gap-2">
        {(feedback ?? []).map((f) => (
          <li key={f.id} className="rounded-xl border border-border bg-surface px-4 py-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-sm tracking-wider text-gold" aria-label={f.rating ? `${f.rating} out of 5` : "No rating"}>
                {stars(f.rating)}
              </span>
              {f.client_account_id && (
                <Link href={`/dashboard/clients/${f.client_account_id}`} className="font-semibold text-ink hover:text-accent">
                  {accountName.get(f.client_account_id) ?? "Client"}
                </Link>
              )}
              {f.name && <span className="text-ink-soft">{f.name}</span>}
              <span className="text-ink-faint">{f.source === "staff" ? "Added by us" : "From their portal"}</span>
              <span className="ml-auto text-ink-faint">{shortDay(f.created_at)}</span>
            </div>
            {f.comment && <p className="mt-1 whitespace-pre-wrap text-sm text-ink">{f.comment}</p>}
            <form action={deleteFeedback} className="mt-1">
              <input type="hidden" name="id" value={f.id} />
              <button type="submit" className="text-xs text-ink-faint hover:text-danger">
                Delete
              </button>
            </form>
          </li>
        ))}
        {(feedback ?? []).length === 0 && <li className="text-sm text-ink-faint">No feedback yet.</li>}
      </ul>
    </main>
  );
}

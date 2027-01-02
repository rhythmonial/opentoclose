import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { ClientPicker } from "@/components/ClientPicker";
import { clientDirectory, parsePeople } from "@/lib/clientDirectory";
import { easternYmd } from "@/lib/audits";
import { addFeedback, deleteFeedback } from "../client-service/actions";

const INPUT = "rounded-lg border border-border bg-bg px-2.5 py-1.5 text-sm text-ink";
const mdy = (iso: string) => {
  const d = easternYmd(iso);
  return `${d.slice(5, 7)}/${d.slice(8, 10)}/${d.slice(0, 4)}`;
};
const stars = (n: number | null) => (n ? "\u2605".repeat(n) + "\u2606".repeat(5 - n) : "No rating");

// Offboarding > Feedback: the average rating (the paper airplane drafts the
// feedback request in HQ > Emails), feedback you got another way, and
// everything clients said.
export async function FeedbackSection() {
  const db = createAdminClient();
  const [{ data: feedback }, { data: accounts }] = await Promise.all([
    db.from("client_feedback").select("*").order("created_at", { ascending: false }),
    db.from("client_accounts").select("id, name, status").order("name"),
  ]);
  const { data: ask } = await db.from("canned_emails").select("id").eq("key", "auto_feedback_request").maybeSingle();
  const accountName = new Map((accounts ?? []).map((a) => [a.id, a.name]));
  const rated = (feedback ?? []).filter((f) => f.rating);
  const avg = rated.length ? rated.reduce((s, f) => s + (f.rating ?? 0), 0) / rated.length : null;
  const pickable = (await clientDirectory()).filter((a) => a.status !== "churned");

  return (
    <div>
      <div className="mt-5 flex items-center gap-3">
        <div className="flex items-baseline gap-2">
          <span className="text-xs font-semibold text-ink-soft">Average rating</span>
          <span className="font-display text-2xl font-bold text-ink">{avg ? `${avg.toFixed(1)} / 5` : "\u2014"}</span>
          <span className="text-xs text-ink-faint">
            {rated.length} rating{rated.length === 1 ? "" : "s"}
          </span>
        </div>
        <Link
          href={ask ? `/dashboard/emails?view=drafting&template=${ask.id}` : "/dashboard/emails?view=drafting"}
          title="Ask a client for feedback"
          aria-label="Ask a client for feedback"
          className="ml-auto flex h-9 w-9 items-center justify-center rounded-full text-accent hover:bg-accent/10"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M22 2 11 13" />
            <path d="M22 2 15 22l-4-9-9-4Z" />
          </svg>
        </Link>
      </div>

      <details className="mt-4 rounded-xl border border-border bg-surface">
        <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-ink">Add feedback</summary>
        <form action={addFeedback} className="grid grid-cols-1 gap-2 border-t border-border-soft p-4 sm:grid-cols-3">
          <div className="min-w-[240px] flex-1">
            <ClientPicker accounts={pickable} required />
          </div>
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
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1 text-sm font-semibold text-ink">
                {f.name || parsePeople(f.people)[0]?.name || "Someone"}
                {f.client_account_id && (
                  <>
                    <span className="font-normal text-ink-soft"> with </span>
                    <Link href={`/dashboard/clients/${f.client_account_id}`} className="hover:text-accent">
                      {accountName.get(f.client_account_id) ?? "their team"}
                    </Link>
                  </>
                )}
              </div>
              <span className="shrink-0 text-sm tracking-wider text-gold" aria-label={f.rating ? `${f.rating} out of 5` : "No rating"}>
                {stars(f.rating)}
              </span>
            </div>
            <div className="text-xs text-ink-faint">
              Added by {f.source === "staff" ? "us" : "client"} on {mdy(f.created_at)}
            </div>
            {f.comment && <p className="mt-1.5 whitespace-pre-wrap text-sm text-ink">{f.comment}</p>}
            <form action={deleteFeedback} className="mt-1 flex justify-end">
              <input type="hidden" name="id" value={f.id} />
              <button type="submit" aria-label="Delete this feedback" title="Delete" className="flex h-7 w-7 items-center justify-center rounded-md text-ink-faint hover:bg-danger/10 hover:text-danger">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M3 6h18" />
                  <path d="M8 6V4h8v2" />
                  <path d="M19 6l-1 14H6L5 6" />
                </svg>
              </button>
            </form>
          </li>
        ))}
        {(feedback ?? []).length === 0 && <li className="text-sm text-ink-faint">No feedback yet.</li>}
      </ul>
    </div>
  );
}

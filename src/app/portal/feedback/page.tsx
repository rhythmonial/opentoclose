import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { submitFeedback } from "./actions";

export const metadata: Metadata = { title: "Feedback | OTC Setup with Josie" };

// Where clients tell us how their setup went (linked from the feedback
// request email).
export default async function FeedbackPage({ searchParams }: { searchParams: Promise<{ sent?: string; error?: string }> }) {
  const { sent, error } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: me } = await supabase.from("profiles").select("client_account_id").eq("id", user.id).single();
  if (!me?.client_account_id) redirect("/portal");

  return (
    <main className="flex flex-1 justify-center bg-bg px-4 py-10">
      <div className="w-full max-w-xl">
        <Link href="/portal" className="text-sm font-medium text-accent">
          &larr; Back to your setup
        </Link>
        <h1 className="mt-3 font-display text-2xl font-bold text-ink">How did your setup go?</h1>
        {sent ? (
          <div className="mt-4 rounded-xl border border-success/30 bg-success-soft px-5 py-4 text-sm text-ink">
            Thank you! Your feedback means a lot and helps us make every setup better.
          </div>
        ) : (
          <form action={submitFeedback} className="mt-4 flex flex-col gap-4 rounded-xl border border-border bg-surface p-5">
            {error && <p className="text-sm text-danger">Please pick a rating or write a few words.</p>}
            <fieldset>
              <legend className="text-sm font-semibold text-ink">Your rating</legend>
              {/* Listed 5 to 1 and shown reversed, so a star and the ones
                  before it light up (picked or hovered). */}
              <div className="mt-2 flex flex-row-reverse justify-end gap-1 [&>label:has(:checked)]:text-gold [&>label:has(:checked)~label]:text-gold [&>label:hover]:text-gold [&>label:hover~label]:text-gold">
                {[5, 4, 3, 2, 1].map((n) => (
                  <label key={n} className="cursor-pointer text-3xl text-border has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent">
                    <input type="radio" name="rating" value={n} className="sr-only" />
                    <span aria-hidden>&#9733;</span>
                    <span className="sr-only">
                      {n} star{n === 1 ? "" : "s"}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold text-ink">Anything you&rsquo;d like to share?</span>
              <textarea
                name="comment"
                rows={5}
                placeholder="What went well, what could be better, or a few words we could share with others"
                className="rounded-lg border border-border bg-bg px-3 py-2 text-sm text-ink"
              />
            </label>
            <div>
              <button type="submit" className="rounded-lg bg-accent px-5 py-2 text-sm font-semibold text-white">
                Send feedback
              </button>
            </div>
          </form>
        )}
      </div>
    </main>
  );
}

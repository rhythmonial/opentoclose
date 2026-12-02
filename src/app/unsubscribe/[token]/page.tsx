import type { Metadata } from "next";
import { createAdminClient } from "@/lib/supabase/admin";
import { setSubscription } from "./actions";

export const metadata: Metadata = { title: "Email preferences | OTC Setup with Josie", robots: { index: false } };

// The unsubscribe link in every campaign email.
export default async function UnsubscribePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ done?: string }>;
}) {
  const { token } = await params;
  const { done } = await searchParams;
  const { data: c } = /^[0-9a-f-]{36}$/i.test(token)
    ? await createAdminClient().from("email_contacts").select("email, unsubscribed_at").eq("unsubscribe_token", token).maybeSingle()
    : { data: null };
  const unsubscribed = Boolean(c?.unsubscribed_at);

  return (
    <main className="flex min-h-screen items-start justify-center bg-bg px-4 py-16">
      <div className="w-full max-w-md rounded-xl border border-border bg-surface p-6 text-center">
        <h1 className="font-display text-xl font-bold text-navy">OTC Setup with Josie</h1>
        {!c ? (
          <p className="mt-4 text-sm text-ink-soft">This link isn&rsquo;t valid any more. Reply to any email from us and we&rsquo;ll take care of it.</p>
        ) : unsubscribed ? (
          <>
            <p className="mt-4 text-sm text-ink">
              {done === "unsubscribed" ? "You're unsubscribed. " : ""}
              <span className="font-semibold">{c.email}</span> won&rsquo;t get any more emails from us.
            </p>
            <form action={setSubscription.bind(null, token, true)} className="mt-5">
              <button type="submit" className="text-sm font-semibold text-accent hover:underline">
                Unsubscribed by mistake? Resubscribe
              </button>
            </form>
          </>
        ) : (
          <>
            <p className="mt-4 text-sm text-ink">
              {done === "resubscribed" ? "You're resubscribed. " : ""}
              Stop emails to <span className="font-semibold">{c.email}</span>?
            </p>
            <form action={setSubscription.bind(null, token, false)} className="mt-5">
              <button type="submit" className="rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-white">
                Unsubscribe
              </button>
            </form>
          </>
        )}
      </div>
    </main>
  );
}

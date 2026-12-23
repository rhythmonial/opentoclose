import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { openLink } from "@/lib/accessLinks";
import { WelcomeForm } from "./WelcomeForm";

export const metadata = { title: "Welcome | OTC Setup with Josie" };

// A sign-up link for someone already on a client account (made from their
// client page): they choose a password and land on their Setup page.
export default async function WelcomePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ next?: string }>;
}) {
  const { token } = await params;
  const { next } = await searchParams;
  const db = createAdminClient();
  const { link, problem } = await openLink(db, "welcome", token);
  const { data: person } = link?.user_id
    ? await db.from("profiles").select("first_name, email, role, client_accounts(name)").eq("id", link.user_id).maybeSingle()
    : { data: null };

  return (
    <main className="flex flex-1 items-center justify-center bg-bg px-4 py-12">
      <div className="w-full max-w-md rounded-xl border border-border bg-surface p-6 text-center sm:p-8">
        {problem || !person ? (
          <>
            <h1 className="font-display text-2xl font-bold text-ink">This link isn&rsquo;t available</h1>
            <p className="mt-2 text-sm text-ink-soft">
              {problem === "used" ? "It has already been used, so you can sign in." : "It may have run out. Reply to our email and we'll send a new one."}
            </p>
            <Link href="/login" className="mt-5 inline-block text-sm font-semibold text-accent">
              Go to sign in
            </Link>
          </>
        ) : (
          <>
            <h1 className="font-display text-2xl font-bold text-ink">Welcome{person.first_name ? `, ${person.first_name}` : ""}!</h1>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">
              Your setup{person.client_accounts?.name ? ` for ${person.client_accounts.name}` : ""} is ready. Choose a password to
              sign in.
              {person.role === "client_owner" && " You can add your team members once you're in."}
            </p>
            <div className="mt-6">
              <WelcomeForm token={token} email={person.email ?? ""} next={next === "initiation" ? "initiation" : ""} />
            </div>
          </>
        )}
      </div>
    </main>
  );
}

import { createAdminClient } from "@/lib/supabase/admin";
import { openLink } from "@/lib/accessLinks";
import { OwnerDetailsForm } from "./OwnerDetailsForm";

export const metadata = { title: "Your account owner | OTC Setup with Josie" };

// The link we send an audit's client to get their OTC account owner's
// details and login (no sign-in needed).
export default async function OwnerDetailsPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const db = createAdminClient();
  const { link, problem } = await openLink(db, "owner", token);
  const { data: audit } = link?.audit_id
    ? await db.from("audit_requests").select("team_name").eq("id", link.audit_id).maybeSingle()
    : { data: null };

  return (
    <main className="flex flex-1 justify-center bg-bg px-4 py-12">
      <div className="w-full max-w-2xl rounded-xl border border-border bg-surface p-6 sm:p-8">
        {problem || !audit ? (
          <>
            <h1 className="font-display text-2xl font-bold text-ink">This link isn&rsquo;t available</h1>
            <p className="mt-2 text-sm text-ink-soft">
              {problem === "used" ? "It has already been used. Thank you!" : "It may have run out."} If you still need to send your
              account owner&rsquo;s details, reply to our email and we&rsquo;ll send a new link.
            </p>
          </>
        ) : (
          <>
            <h1 className="font-display text-2xl font-bold text-ink">Your OTC account owner</h1>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">
              For <strong className="text-ink">{audit.team_name}</strong>. We set up your account under its owner: it&rsquo;s the
              only login that can see and change everything. Please share the owner&rsquo;s details and their OTC login. Team
              members can be added later.
            </p>
            <div className="mt-6">
              <OwnerDetailsForm token={token} />
            </div>
          </>
        )}
      </div>
    </main>
  );
}

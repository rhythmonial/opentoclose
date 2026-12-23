import { redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadInitiation } from "@/lib/existingInitiation";
import { InitiationForm } from "./InitiationForm";

// Existing setups' Setup Initiation: the pre-launch items their audit found,
// to confirm or save for their 1-on-1. Staff see a client's with ?as=<id>
// (and can fill it in for them), or a sample without one.
export default async function InitiationPage({ searchParams }: { searchParams: Promise<{ as?: string }> }) {
  const { as } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: profile } = await supabase.from("profiles").select("role, client_account_id").eq("id", user.id).single();
  const isStaff = profile?.role === "dev" || profile?.role === "dev_admin";
  const accountId = isStaff ? (/^[0-9a-f-]{36}$/i.test(as ?? "") ? as! : null) : (profile?.client_account_id ?? null);
  if (!isStaff && !accountId) redirect("/portal");

  const db = createAdminClient();
  if (accountId) {
    const { data: account } = await db.from("client_accounts").select("setup_path").eq("id", accountId).single();
    if (account?.setup_path !== "existing") redirect(isStaff ? `/dashboard/clients/${accountId}` : "/portal");
  }
  const init = await loadInitiation(db, accountId);
  // The team, for the owner to hand the form to one of them.
  const { data: team } = accountId
    ? await db.from("profiles").select("id, first_name, last_name, name, email, role").eq("client_account_id", accountId)
    : { data: [] };
  const isOwner = profile?.role === "client_owner";
  const nameOf = (m: { first_name: string | null; last_name: string | null; name: string | null; email: string | null }) =>
    [m.first_name, m.last_name].filter(Boolean).join(" ") || m.name || m.email || "Team member";
  const ownerRow = (team ?? []).find((m) => m.role === "client_owner");
  const teammates = (team ?? [])
    .filter((m) => m.id !== user.id && m.role !== "client_owner")
    .map((m) => ({ id: m.id, name: nameOf(m) }));
  const sentBy = init?.submittedBy ? (team ?? []).find((m) => m.id === init.submittedBy) : null;
  const back = isStaff ? (accountId ? `/portal?as=${accountId}` : "/portal?path=existing") : "/portal";

  return (
    <main className="flex flex-1 justify-center bg-bg px-4 py-10">
      <div className="w-full max-w-3xl">
        <Link href={back} className="text-sm font-medium text-accent">
          &larr; Back to {isStaff ? "their setup" : "your setup"}
        </Link>
        {isStaff && (
          <div className="mt-4 rounded-lg border border-accent-soft bg-accent-soft/40 px-4 py-2.5 text-sm font-semibold text-accent">
            {accountId ? "Filling this in for the client. Saving it doesn't email anyone." : "A sample, from a filled-in audit."}
          </div>
        )}
        <h1 className="mt-3 font-display text-2xl font-bold text-ink">Setup Initiation</h1>
        <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">
          These are the changes from your audit we can make in your account without changing how you work day to day. Choose{" "}
          <strong className="text-ink">Go ahead</strong> for each one we can start on, or{" "}
          <strong className="text-ink">Let&rsquo;s discuss</strong> to save it for your 1-on-1. Once you send this, you&rsquo;ll
          book your 1-on-1 for about a week from now.
        </p>
        {init?.submittedAt && (
          <p className="mt-3 rounded-lg border border-success/30 bg-success-soft px-4 py-2.5 text-sm font-semibold text-success">
            Sent{sentBy && sentBy.id !== user.id ? ` by ${nameOf(sentBy)}` : ""}{" "}
            {new Date(init.submittedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}. You can
            change the answers and send it again.
          </p>
        )}
        <div className="mt-6">
          {init ? (
            <InitiationForm
              accountId={accountId}
              items={init.items.map(({ key, label, text, list, pillar }) => ({ key, label, text, list, pillar }))}
              initial={init.answers}
              sample={!accountId}
              isStaff={isStaff}
              teammates={isStaff && ownerRow ? teammates.filter((t) => t.id !== ownerRow.id) : teammates}
              canAssign={isOwner}
              assignedTo={init.submittedAt ? null : init.assignedTo}
              viewerId={isStaff ? null : user.id}
            />
          ) : (
            <p className="text-sm text-ink-soft">Your form shows here once your audit is linked to your account.</p>
          )}
        </div>
      </div>
    </main>
  );
}

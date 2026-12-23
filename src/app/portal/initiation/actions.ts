"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { INITIATION_STEP_KEY, loadInitiation, schedulerUrl, type InitiationAnswer } from "@/lib/existingInitiation";
import { sendEmail, SUPPORT_INBOX } from "@/lib/email";
import { siteOrigin } from "@/lib/site-origin";

// Saves an existing setup's Setup Initiation. A client sends their own
// (then goes to the 1-on-1 scheduler); staff can fill one in for a client.
export async function submitInitiation(
  requestedAccountId: string | null,
  answers: Record<string, InitiationAnswer>,
): Promise<{ ok: boolean; error?: string; next?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Please sign in again." };
  const { data: profile } = await supabase.from("profiles").select("role, client_account_id").eq("id", user.id).single();
  const isStaff = profile?.role === "dev" || profile?.role === "dev_admin";
  const accountId = isStaff ? requestedAccountId : (profile?.client_account_id ?? null);
  if (!accountId || !/^[0-9a-f-]{36}$/i.test(accountId)) return { ok: false, error: "We couldn't find your account." };

  const db = createAdminClient();
  const init = await loadInitiation(db, accountId);
  if (!init) return { ok: false, error: "Your audit isn't linked yet. Please reply to your audit email and we'll fix it." };
  const missing = init.items.filter((t) => answers[t.key] !== "confirm" && answers[t.key] !== "deny");
  if (missing.length) return { ok: false, error: `Please answer every item (${missing.length} left).` };

  const confirmed = init.items.filter((t) => answers[t.key] === "confirm").map((t) => t.key);
  const discuss = init.items.filter((t) => answers[t.key] === "deny").map((t) => t.key);
  const now = new Date().toISOString();
  const { error } = await db.from("client_setup_checks").upsert(
    {
      client_account_id: accountId,
      step_key: INITIATION_STEP_KEY,
      checked: confirmed,
      skipped: discuss,
      notes: { submitted_at: init.submittedAt ?? now, ...(isStaff ? { filled_by_staff: now } : {}) },
      updated_at: now,
    },
    { onConflict: "client_account_id,step_key" },
  );
  if (error) return { ok: false, error: "Something went wrong. Please try again." };

  revalidatePath("/portal");
  revalidatePath(`/dashboard/clients/${accountId}`);
  if (isStaff) return { ok: true, next: `/dashboard/clients/${accountId}` };

  const { data: account } = await db.from("client_accounts").select("name").eq("id", accountId).single();
  const origin = await siteOrigin();
  await sendEmail({
    to: SUPPORT_INBOX,
    subject: `Setup Initiation in: ${account?.name ?? "a client"}`,
    heading: `${account?.name ?? "A client"} sent their Setup Initiation`,
    body: `${confirmed.length} confirmed, ${discuss.length} to discuss at the 1-on-1.`,
    ctaLabel: "Open their setup",
    ctaUrl: `${origin}/dashboard/clients/${accountId}`,
  });
  return { ok: true, next: (await schedulerUrl(db)) ?? "/portal?initiated=1" };
}

import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";

type Db = SupabaseClient<Database>;
export type OwnerPerson = { first_name: string; last_name: string; email: string; phone: string };

// Makes this person the client account's owner on our site (their login,
// with no password until they use their sign-up link). Whoever was owner
// before stays on as a team member. Returns the owner's user id.
export async function makeAccountOwner(db: Db, accountId: string, p: OwnerPerson): Promise<{ userId?: string; error?: string }> {
  const email = p.email.trim().toLowerCase();
  const { data: account } = await db.from("client_accounts").select("name").eq("id", accountId).single();
  const { data: existing } = await db.from("profiles").select("id, client_account_id, role").ilike("email", email).maybeSingle();
  if (existing && existing.client_account_id !== accountId) {
    return { error: `${email} already has a login on another account.` };
  }
  let userId = existing?.id;
  if (!userId) {
    const { data: created, error } = await db.auth.admin.createUser({
      email,
      email_confirm: true,
      user_metadata: { role: "client_admin", client_account_id: accountId, business_name: account?.name },
    });
    if (error || !created.user) return { error: error?.message ?? "Couldn't add them." };
    userId = created.user.id;
  }
  // The one owner: everyone else on the account is a team member.
  await db
    .from("profiles")
    .update({ role: "client_admin" })
    .eq("client_account_id", accountId)
    .eq("role", "client_owner")
    .neq("id", userId);
  const name = [p.first_name, p.last_name].filter(Boolean).join(" ");
  await db
    .from("profiles")
    .update({
      role: "client_owner",
      client_account_id: accountId,
      first_name: p.first_name || null,
      last_name: p.last_name || null,
      ...(name ? { name } : {}),
      ...(p.phone ? { phone: p.phone } : {}),
    })
    .eq("id", userId);
  return { userId };
}

"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { linkFor } from "@/lib/accessLinks";
import { sendCanned } from "@/lib/cannedSend";
import { siteOrigin } from "@/lib/site-origin";

// The owner invites someone already on their team (brought in from the
// audit, say): they're emailed a link to set a password and sign in.
export async function inviteTeammate(memberId: string): Promise<{ ok: boolean; error?: string }> {
  if (!/^[0-9a-f-]{36}$/i.test(memberId)) return { ok: false, error: "Pick a team member." };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Please sign in again." };
  const { data: me } = await supabase.from("profiles").select("role, client_account_id, first_name, name").eq("id", user.id).single();
  if (me?.role !== "client_owner" || !me.client_account_id) return { ok: false, error: "Only the account owner can invite team members." };

  const db = createAdminClient();
  const { data: member } = await db.from("profiles").select("email, client_account_id").eq("id", memberId).maybeSingle();
  if (!member?.email || member.client_account_id !== me.client_account_id) return { ok: false, error: "They aren't on your team." };
  const token = await linkFor(db, "welcome", { userId: memberId, accountId: me.client_account_id });
  if (!token) return { ok: false, error: "Something went wrong. Please try again." };
  const { data: account } = await db.from("client_accounts").select("name").eq("id", me.client_account_id).single();
  await sendCanned(
    "auto_team_invite",
    {
      owner_name: me.first_name || me.name || "Your team owner",
      team: account?.name ?? "your team",
      link: `${await siteOrigin()}/welcome/${token}`,
    },
    {
    to: member.email,
    subject: `You're invited to ${account?.name ?? "your team"}'s OTC Setup`,
    heading: `${me.first_name || me.name || "Your team owner"} invited you`,
    body: "Choose a password to sign in and follow your team's OTC setup with Josie.",
    ctaLabel: "Set your password",
    ctaUrl: `${await siteOrigin()}/welcome/${token}`,
  });
  revalidatePath("/portal");
  return { ok: true };
}

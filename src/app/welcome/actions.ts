"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { openLink } from "@/lib/accessLinks";

// A sign-up link: sets their password, signs them in and takes them to
// their Setup page.
export async function acceptWelcome(token: string, form: FormData, next = ""): Promise<{ error: string }> {
  const password = String(form.get("password") ?? "");
  if (password.length < 8) return { error: "Use at least 8 characters." };
  if (password !== String(form.get("confirm") ?? "")) return { error: "The passwords don't match." };

  const admin = createAdminClient();
  const { link, problem } = await openLink(admin, "welcome", token);
  if (!link?.user_id || problem) return { error: "This link has already been used or has run out. Sign in, or ask us for a new one." };
  const { data: u, error } = await admin.auth.admin.updateUserById(link.user_id, { password, email_confirm: true });
  if (error || !u.user?.email) return { error: "Something went wrong. Please try again." };

  const now = new Date().toISOString();
  await admin.from("access_links").update({ used_at: now }).eq("token", token);
  await admin.from("profiles").update({ first_login_at: now }).eq("id", link.user_id).is("first_login_at", null);

  const supabase = await createClient();
  await supabase.auth.signOut();
  const { error: signInError } = await supabase.auth.signInWithPassword({ email: u.user.email, password });
  if (signInError) redirect("/login");
  // Sent here to fill in the Setup Initiation, or to their Setup page.
  redirect(next === "initiation" ? "/portal/initiation" : "/portal?welcome=1");
}

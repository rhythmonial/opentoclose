"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatPhone } from "@/lib/phone";
import { linkFor } from "@/lib/accessLinks";
import { siteOrigin } from "@/lib/site-origin";

export async function logHours(formData: FormData) {
  const accountId = String(formData.get("account_id") ?? "");
  const clientId = String(formData.get("client_id") ?? "");
  const hours = Number(formData.get("hours") ?? 0);
  const description = String(formData.get("description") ?? "");
  const loggedDate = String(formData.get("logged_date") ?? "");
  const uuid = /^[0-9a-f-]{36}$/i;
  const stepIds = Array.from(
    new Set(formData.getAll("step_ids").map(String).filter((v) => uuid.test(v))),
  );

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  await supabase.from("hours_log").insert({
    client_id: clientId,
    logged_by: user?.id,
    hours,
    description: `Manual: ${description}`,
    logged_date: loggedDate || new Date().toISOString().slice(0, 10),
    step_ids: stepIds,
  });

  revalidatePath(`/dashboard/clients/${accountId}`);
  revalidatePath("/dashboard");
}

export async function logTimedHours({
  accountId,
  clientId,
  startedAt,
  stoppedAt,
}: {
  accountId: string;
  clientId: string;
  startedAt: string;
  stoppedAt: string;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const hours =
    (new Date(stoppedAt).getTime() - new Date(startedAt).getTime()) /
    3600000;

  const { data: completed } = await supabase
    .from("client_step_status")
    .select("step_id, updated_at, setup_steps(title)")
    .eq("client_id", clientId)
    .eq("status", "approved")
    .gte("updated_at", startedAt)
    .lte("updated_at", stoppedAt);

  const items = (completed ?? [])
    .map((c) => c.setup_steps?.title)
    .filter((t): t is string => Boolean(t));

  const description =
    items.length > 0
      ? `Timed: ${items.join(", ")}`
      : "Timed: No checklist items completed during this session";

  await supabase.from("hours_log").insert({
    client_id: clientId,
    logged_by: user?.id,
    hours: Math.round(hours * 100) / 100,
    description,
    logged_date: new Date(stoppedAt).toISOString().slice(0, 10),
  });

  revalidatePath(`/dashboard/clients/${accountId}`);
  revalidatePath("/dashboard");
}

export async function deleteClientAccount(formData: FormData) {
  const accountId = String(formData.get("account_id") ?? "");

  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_client_account", {
    target_account_id: accountId,
  });

  if (error) {
    redirect(
      `/dashboard/clients/${accountId}?error=${encodeURIComponent(`Couldn't delete this account: ${error.message}`)}`,
    );
  }

  revalidatePath("/dashboard/setups");
  revalidatePath("/dashboard");
  redirect("/dashboard/setups");
}

// Staff: adds someone to a client's team without emailing them. They get a
// login (no password yet) on this account: the owner if it has none, else
// an admin. They can set a password later with Forgot password, or once
// invites are turned on.
export async function addTeamMember(input: {
  accountId: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
}): Promise<{ ok: boolean; error?: string }> {
  const accountId = String(input.accountId ?? "");
  const email = String(input.email ?? "").trim().toLowerCase();
  const firstName = String(input.firstName ?? "").trim().slice(0, 80);
  const lastName = String(input.lastName ?? "").trim().slice(0, 80);
  const phone = String(input.phone ?? "").trim().slice(0, 40);
  if (!/^[0-9a-f-]{36}$/i.test(accountId)) return { ok: false, error: "Unknown account." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "Enter a valid email." };
  if (!firstName) return { ok: false, error: "Enter their first name." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Not signed in." };
  const { data: me } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (me?.role !== "dev" && me?.role !== "dev_admin") return { ok: false, error: "Staff only." };

  const admin = createAdminClient();
  const { data: existing } = await admin.from("profiles").select("id, client_account_id").ilike("email", email).maybeSingle();
  if (existing) {
    return {
      ok: false,
      error: existing.client_account_id === accountId ? "They're already on this team." : "That email already has a login on another account.",
    };
  }
  const { data: owner } = await admin
    .from("profiles")
    .select("id")
    .eq("client_account_id", accountId)
    .eq("role", "client_owner")
    .limit(1)
    .maybeSingle();
  const { data: account } = await admin.from("client_accounts").select("name").eq("id", accountId).single();

  // No email goes out: the login is made confirmed, with no password.
  const { data: created, error } = await admin.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: {
      role: owner ? "client_admin" : "client_owner",
      client_account_id: accountId,
      business_name: account?.name,
    },
  });
  if (error || !created.user) return { ok: false, error: error?.message ?? "Couldn't add them." };
  await admin
    .from("profiles")
    .update({ first_name: firstName, last_name: lastName || null, name: [firstName, lastName].filter(Boolean).join(" "), phone: phone ? formatPhone(phone) : null })
    .eq("id", created.user.id);

  revalidatePath(`/dashboard/clients/${accountId}`);
  revalidatePath("/dashboard/setups");
  return { ok: true };
}

// Staff: deletes one Work log entry.
export async function deleteHoursLog(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const accountId = String(formData.get("account_id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  const supabase = await createClient();
  await supabase.from("hours_log").delete().eq("id", id);
  revalidatePath(`/dashboard/clients/${accountId}`);
  revalidatePath("/dashboard");
}

// A link to copy into an email: "owner" asks an audit's client for their
// account owner's details and login; "welcome" lets someone on a client
// account set their password and sign in (and marks them invited).
export async function copyAccessLink(input: { kind: "owner" | "welcome"; auditId?: string; userId?: string }): Promise<{ url?: string; error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in." };
  const { data: me } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (me?.role !== "dev" && me?.role !== "dev_admin") return { error: "Staff only." };
  const id = input.kind === "owner" ? input.auditId : input.userId;
  if (!/^[0-9a-f-]{36}$/i.test(id ?? "")) return { error: "Something's off." };

  const admin = createAdminClient();
  let accountId: string | null = null;
  if (input.kind === "owner") {
    const { data: audit } = await admin.from("audit_requests").select("client_account_id").eq("id", id!).maybeSingle();
    if (!audit) return { error: "That audit is gone." };
    accountId = audit.client_account_id;
  } else {
    const { data: person } = await admin.from("profiles").select("client_account_id").eq("id", id!).maybeSingle();
    if (!person?.client_account_id) return { error: "They aren't on a client account." };
    accountId = person.client_account_id;
  }
  const token = await linkFor(admin, input.kind, { auditId: input.auditId, userId: input.userId, accountId });
  if (!token) return { error: "Couldn't make the link. Please try again." };
  if (accountId) revalidatePath(`/dashboard/clients/${accountId}`);
  return { url: `${await siteOrigin()}/${input.kind === "owner" ? "owner-details" : "welcome"}/${token}` };
}

// Onboarding's last step: the day they were onboarded (which also clears
// their "Setup Initiation in" from the dashboard's Needs you). A blank date
// takes it back off.
export async function markOnboarded(formData: FormData) {
  const accountId = String(formData.get("account_id") ?? "");
  const date = String(formData.get("onboarded_on") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(accountId)) return;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: me } = user ? await supabase.from("profiles").select("role").eq("id", user.id).single() : { data: null };
  if (me?.role !== "dev" && me?.role !== "dev_admin") return;
  await createAdminClient()
    .from("client_accounts")
    .update({ onboarded_at: /^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date}T12:00:00-05:00` : null })
    .eq("id", accountId);
  revalidatePath(`/dashboard/clients/${accountId}`);
  revalidatePath("/dashboard");
}

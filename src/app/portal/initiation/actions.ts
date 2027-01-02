"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { INITIATION_STEP_KEY, loadInitiation, type InitiationAnswer, type InitiationNotes } from "@/lib/existingInitiation";
import { linkFor } from "@/lib/accessLinks";
import { SUPPORT_INBOX } from "@/lib/email";
import { sendCanned } from "@/lib/cannedSend";
import { siteOrigin } from "@/lib/site-origin";

const UUID = /^[0-9a-f-]{36}$/i;

// Who's asking: staff (for the account in the address) or someone on the
// client account.
async function caller(requestedAccountId: string | null) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase.from("profiles").select("role, client_account_id, first_name, name").eq("id", user.id).single();
  const isStaff = profile?.role === "dev" || profile?.role === "dev_admin";
  const accountId = isStaff ? requestedAccountId : (profile?.client_account_id ?? null);
  if (!accountId || !UUID.test(accountId)) return null;
  return { userId: user.id, isStaff, isOwner: profile?.role === "client_owner", accountId, name: profile?.first_name || profile?.name || "" };
}

async function savedNotes(accountId: string) {
  const db = createAdminClient();
  const { data } = await db
    .from("client_setup_checks")
    .select("checked, skipped, notes")
    .eq("client_account_id", accountId)
    .eq("step_key", INITIATION_STEP_KEY)
    .maybeSingle();
  return { db, row: data, notes: (data?.notes ?? {}) as InitiationNotes };
}

// Saves an existing setup's Setup Initiation. A client sends their own
// (then goes to the 1-on-1 scheduler); staff can fill one in for a client.
export async function submitInitiation(
  requestedAccountId: string | null,
  answers: Record<string, InitiationAnswer>,
): Promise<{ ok: boolean; error?: string; next?: string }> {
  const me = await caller(requestedAccountId);
  if (!me) return { ok: false, error: "We couldn't find your account. Please sign in again." };
  const accountId = me.accountId;

  const { db, notes } = await savedNotes(accountId);
  const init = await loadInitiation(db, accountId);
  if (!init) return { ok: false, error: "Your audit isn't linked yet. Please reply to your audit email and we'll fix it." };
  const missing = init.items.filter((t) => answers[t.key] !== "confirm" && answers[t.key] !== "deny");
  if (missing.length) return { ok: false, error: `Please answer every item (${missing.length} left).` };

  const confirmed = init.items.filter((t) => answers[t.key] === "confirm").map((t) => t.key);
  const discuss = init.items.filter((t) => answers[t.key] === "deny").map((t) => t.key);
  const now = new Date().toISOString();
  const firstTime = !notes.submitted_at;
  const { error } = await db.from("client_setup_checks").upsert(
    {
      client_account_id: accountId,
      step_key: INITIATION_STEP_KEY,
      checked: confirmed,
      skipped: discuss,
      notes: { ...notes, submitted_at: notes.submitted_at ?? now, ...(me.isStaff ? { filled_by_staff: now } : { submitted_by: me.userId }) },
      updated_at: now,
    },
    { onConflict: "client_account_id,step_key" },
  );
  if (error) return { ok: false, error: "Something went wrong. Please try again." };

  revalidatePath("/portal");
  revalidatePath(`/dashboard/clients/${accountId}`);
  if (me.isStaff) return { ok: true, next: `/dashboard/clients/${accountId}` };

  const { data: account } = await db.from("client_accounts").select("name").eq("id", accountId).single();
  const origin = await siteOrigin();
  const who = account?.name ?? "A client";
  await sendCanned(
    "auto_initiation_sent",
    {
      status: firstTime ? "Ready to start" : "Setup Initiation changed",
      heading: firstTime ? `You can get started on ${who}` : `${who} changed their Setup Initiation`,
      team: who,
      name: me.name || "They",
      go_ahead: String(confirmed.length),
      discuss: String(discuss.length),
      ready_note: confirmed.length ? "The go-ahead items are ready for you to start on." : "",
      link: `${origin}/dashboard/clients/${accountId}`,
    },
    {
    to: SUPPORT_INBOX,
    subject: `${firstTime ? "Ready to start" : "Setup Initiation changed"}: ${who}`,
    heading: firstTime ? `You can get started on ${who}` : `${who} changed their Setup Initiation`,
    body: [
      `${me.name || "They"} sent their Setup Initiation: ${confirmed.length} go ahead, ${discuss.length} to discuss at the 1-on-1.`,
      confirmed.length ? "The go-ahead items are ready for you to start on." : "",
    ]
      .filter(Boolean)
      .join("\n\n"),
    ctaLabel: "Open their setup",
    ctaUrl: `${origin}/dashboard/clients/${accountId}`,
  });
  // (The 1-on-1 is booked by email for now, not from here.)
  return { ok: true, next: "/portal?initiated=1" };
}

// The owner hands the form to a team member (null takes it back). They're
// emailed a link: straight to the form, or a sign-up link first if they
// haven't set a password yet.
export async function assignInitiation(requestedAccountId: string | null, memberId: string | null): Promise<{ ok: boolean; error?: string }> {
  const me = await caller(requestedAccountId);
  if (!me || (!me.isOwner && !me.isStaff)) return { ok: false, error: "Only the account owner can assign this." };
  if (memberId && !UUID.test(memberId)) return { ok: false, error: "Pick a team member." };
  const { db, row, notes } = await savedNotes(me.accountId);

  let member: { id: string; email: string | null; first_name: string | null } | null = null;
  if (memberId) {
    const { data } = await db
      .from("profiles")
      .select("id, email, first_name, client_account_id")
      .eq("id", memberId)
      .maybeSingle();
    if (!data || data.client_account_id !== me.accountId) return { ok: false, error: "They aren't on your team." };
    member = data;
  }
  const next: InitiationNotes = { ...notes };
  if (member) {
    next.assigned_to = member.id;
    next.assigned_at = new Date().toISOString();
  } else {
    delete next.assigned_to;
    delete next.assigned_at;
  }
  const { error } = await db.from("client_setup_checks").upsert(
    {
      client_account_id: me.accountId,
      step_key: INITIATION_STEP_KEY,
      checked: row?.checked ?? [],
      skipped: row?.skipped ?? [],
      notes: next,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "client_account_id,step_key" },
  );
  if (error) return { ok: false, error: "Something went wrong. Please try again." };

  if (member?.email && !me.isStaff) {
    const origin = await siteOrigin();
    const { data: u } = await db.auth.admin.getUserById(member.id);
    const signedUp = Boolean(u.user?.last_sign_in_at);
    const token = signedUp ? null : await linkFor(db, "welcome", { userId: member.id, accountId: me.accountId });
    await sendCanned(
    "auto_initiation_assigned",
    {
        owner_name: me.name || "Your team owner",
        password_note: signedUp ? "" : "You'll choose a password first.",
        link: token ? `${origin}/welcome/${token}?next=initiation` : `${origin}/portal/initiation`,
      },
    {
      to: member.email,
      subject: "Your Setup Initiation is ready for you",
      heading: `${me.name || "Your team owner"} asked you to fill in the Setup Initiation`,
      body: [
        "It lists the changes from the audit we can make in OTC without changing how the team works day to day. Choose Go ahead or Let's discuss for each one, then send it.",
        signedUp ? "" : "You'll choose a password first.",
      ]
        .filter(Boolean)
        .join("\n\n"),
      ctaLabel: "Open the form",
      ctaUrl: token ? `${origin}/welcome/${token}?next=initiation` : `${origin}/portal/initiation`,
    });
  }
  revalidatePath("/portal");
  revalidatePath("/portal/initiation");
  revalidatePath(`/dashboard/clients/${me.accountId}`);
  return { ok: true };
}

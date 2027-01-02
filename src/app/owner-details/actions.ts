"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { linkFor, openLink } from "@/lib/accessLinks";
import { setOwnerContact } from "@/lib/ownerContact";
import { makeAccountOwner } from "@/lib/makeAccountOwner";
import { encryptCredential } from "@/lib/auditCredentials";
import { SUPPORT_INBOX } from "@/lib/email";
import { sendCanned } from "@/lib/cannedSend";
import { siteOrigin } from "@/lib/site-origin";

const clean = (v: FormDataEntryValue | null, max = 200) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

// The account owner's details and login, from the link we sent an audit's
// client: the audit's owner and login are replaced, and on a client account
// they become its owner on our site (the person before stays on the team).
// The owner then gets their sign-up: straight on to it if they're the one
// filling this in, or by email if someone on their team is.
export async function submitOwnerDetails(
  token: string,
  form: FormData,
): Promise<{ ok: boolean; error?: string; next?: string; emailed?: string }> {
  const db = createAdminClient();
  const { link, problem } = await openLink(db, "owner", token);
  if (!link || problem) return { ok: false, error: "This link has already been used or has run out. Reply to our email and we'll send a new one." };

  const p = {
    first_name: clean(form.get("first_name"), 100),
    last_name: clean(form.get("last_name"), 100),
    email: clean(form.get("email")).toLowerCase(),
    phone: clean(form.get("phone"), 40),
  };
  const isOwner = clean(form.get("is_owner"), 5);
  if (isOwner !== "yes" && isOwner !== "no") return { ok: false, error: "Let us know if you're the account owner." };
  const username = clean(form.get("otc_username"));
  const password = String(form.get("otc_password") ?? "").slice(0, 200);
  if (!p.first_name || !p.last_name || !/^\S+@\S+\.\S+$/.test(p.email) || !/^\d{3}-\d{3}-\d{4}$/.test(p.phone) || !username || !password) {
    return { ok: false, error: "Please fill in every field." };
  }
  let enc: string;
  try {
    enc = encryptCredential(password);
  } catch {
    return { ok: false, error: "Something went wrong. Please try again." };
  }

  const { data: audit } = await db.from("audit_requests").select("id, team_name, client_account_id").eq("id", link.audit_id!).single();
  if (!audit) return { ok: false, error: "We couldn't find your audit. Reply to our email and we'll sort it out." };
  await setOwnerContact(db, audit.id, { ...p, company: audit.team_name });
  await db
    .from("audit_requests")
    .update({ otc_username: username, otc_password_enc: enc, access_method: "provide_below", updated_at: new Date().toISOString() })
    .eq("id", audit.id);
  let note = "";
  let ownerId: string | undefined;
  if (audit.client_account_id) {
    const r = await makeAccountOwner(db, audit.client_account_id, p);
    if (r.error) note = `\n\nThey couldn't be made the owner on the site: ${r.error}`;
    ownerId = r.userId;
  }
  await db.from("access_links").update({ used_at: new Date().toISOString() }).eq("token", token);

  const origin = await siteOrigin();
  // Their sign-up link (once there's a client account to sign in to).
  const welcome = ownerId ? await linkFor(db, "welcome", { userId: ownerId, accountId: audit.client_account_id }) : null;
  if (welcome && isOwner === "no") {
    await sendCanned(
    "auto_owner_welcome",
    { first_name: p.first_name, team: audit.team_name, link: `${origin}/welcome/${welcome}` },
    {
      to: p.email,
      subject: "Your OTC setup is ready for you",
      heading: `Welcome, ${p.first_name}!`,
      body: `Your team sent us your details for ${audit.team_name}'s OTC setup with Josie. Choose a password to sign in and see what's next. You can add the rest of your team once you're in.`,
      ctaLabel: "Set your password",
      ctaUrl: `${origin}/welcome/${welcome}`,
    });
    note += `\n\nThey're not the owner, so we emailed ${p.email} their sign-up link.`;
  } else if (welcome) {
    note += "\n\nThey're the owner and went straight on to choose a password.";
  } else if (!audit.client_account_id) {
    note += "\n\nThe audit isn't a client yet: once it is, send the owner their sign-up link from Team Members.";
  }

  await sendCanned(
    "auto_owner_details",
    {
      team: audit.team_name,
      owner: `${p.first_name} ${p.last_name} (${p.email}, ${p.phone})`,
      note: note.trim(),
      button: audit.client_account_id ? "Open their client page" : "Open the audit",
      link: audit.client_account_id ? `${origin}/dashboard/clients/${audit.client_account_id}` : `${origin}/admin/audits/${audit.id}`,
    },
    {
    to: SUPPORT_INBOX,
    subject: `Account owner details in: ${audit.team_name}`,
    heading: `${audit.team_name} sent their account owner's details`,
    body: `Owner: ${p.first_name} ${p.last_name} (${p.email}, ${p.phone}). Their OTC login is saved on the audit.${note}`,
    ctaLabel: audit.client_account_id ? "Open their client page" : "Open the audit",
    ctaUrl: audit.client_account_id ? `${origin}/dashboard/clients/${audit.client_account_id}` : `${origin}/admin/audits/${audit.id}`,
  });
  if (welcome && isOwner === "yes") return { ok: true, next: `/welcome/${welcome}` };
  return { ok: true, emailed: welcome ? p.email : undefined };
}

"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { SUPPORT_INBOX } from "@/lib/email";
import { sendCanned } from "@/lib/cannedSend";
import { ACCESS_METHODS, AUDIT_TEXT_NUMBER, auditClosed, auditFeeFor, isPastClientOffer } from "@/lib/audits";
import { auditCheckoutUrl } from "@/lib/auditCheckout";
import { siteOrigin } from "@/lib/site-origin";
import { encryptCredential } from "@/lib/auditCredentials";
import { createAdminClient } from "@/lib/supabase/admin";
import { setOwnerContact } from "@/lib/ownerContact";

const text = (form: FormData, key: string, max = 200) =>
  String(form.get(key) ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const long = (form: FormData, key: string, max = 4000) =>
  String(form.get(key) ?? "").replace(/\r\n/g, "\n").trim().slice(0, max);

// An audit request: saved as "requested", emailed to Josie, then on to
// Stripe Checkout to pay.
export async function submitAuditRequest(form: FormData) {
  const offer = isPastClientOffer(text(form, "offer", 20)) ? "alumni" : "";
  const back = offer ? "/audit?offer=alumni&" : "/audit?";
  if (auditClosed()) redirect(back.slice(0, -1));
  const access = text(form, "access_method", 40);
  const username = text(form, "otc_username");
  const password = String(form.get("otc_password") ?? "").slice(0, 200);
  const isOwner = text(form, "is_owner", 5);
  const owner = {
    first_name: text(form, "owner_first_name", 100),
    last_name: text(form, "owner_last_name", 100),
    email: text(form, "owner_email").toLowerCase(),
    phone: text(form, "owner_phone", 40),
  };
  const row = {
    id: crypto.randomUUID(),
    name: text(form, "name", 120),
    email: text(form, "email"),
    phone: text(form, "phone", 40),
    team_name: text(form, "team_name"),
    frustrations: long(form, "frustrations"),
    access_method: access,
    otc_username: access === "provide_below" ? username : null,
    otc_password_enc: null as string | null,
    fee: auditFeeFor(offer),
  };
  if (
    !row.name ||
    !/^\S+@\S+\.\S+$/.test(row.email) ||
    !/^\d{3}-\d{3}-\d{4}$/.test(row.phone) ||
    !row.team_name ||
    !row.frustrations ||
    !ACCESS_METHODS.some((a) => a.value === access) ||
    (access === "provide_below" && (!username || !password)) ||
    (isOwner !== "yes" && isOwner !== "no") ||
    form.get("agree_terms") !== "yes" ||
    (isOwner === "no" &&
      (!owner.first_name || !owner.last_name || !/^\S+@\S+\.\S+$/.test(owner.email) || !/^\d{3}-\d{3}-\d{4}$/.test(owner.phone)))
  ) {
    redirect(`${back}error=Please+fill+in+every+required+field.`);
  }
  if (access === "provide_below") {
    try {
      row.otc_password_enc = encryptCredential(password);
    } catch {
      redirect(`${back}error=Something+went+wrong.+Please+try+again.`);
    }
  }

  const supabase = await createClient();
  const { error } = await supabase.from("audit_requests").insert(row);
  if (error) redirect(`${back}error=Something+went+wrong.+Please+try+again.`);

  // The account owner, as the audit's owner contact (the requester when
  // it's them).
  const ownerPerson =
    isOwner === "yes"
      ? (() => {
          const [first = "", ...rest] = row.name.split(" ");
          return { first_name: first, last_name: rest.join(" "), email: row.email.toLowerCase(), phone: row.phone };
        })()
      : owner;
  await setOwnerContact(createAdminClient(), row.id, { ...ownerPerson, company: row.team_name });

  // The login itself stays out of email (it's on the admin page).
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "https://otcsetup.vercel.app";
  await sendCanned(
    "auto_new_audit",
    {
      offer: offer ? ` (past client, $${row.fee})` : "",
      name: row.name,
      email: row.email,
      phone: row.phone,
      team: row.team_name,
      owner: isOwner === "yes" ? "They're the account owner." : `Account owner: ${owner.first_name} ${owner.last_name} (${owner.email}, ${owner.phone})`,
      login_note: access === "provide_below" ? "provided on the form (see the admin page)" : `they'll text it to ${AUDIT_TEXT_NUMBER}`,
      frustrations: row.frustrations,
      link: `${site}/admin/audits/${row.id}`,
    },
    {
    to: process.env.AUDIT_INBOX_EMAIL ?? SUPPORT_INBOX,
    subject: `New OTC Audit request${offer ? " (past client, $" + row.fee + ")" : ""}: ${row.team_name}`,
    heading: "New OTC Audit request",
    body: [
      `${row.name} (${row.email}, ${row.phone})`,
      row.team_name,
      isOwner === "yes"
        ? "They're the account owner."
        : `Account owner: ${owner.first_name} ${owner.last_name} (${owner.email}, ${owner.phone})`,
      `Owner's login: ${access === "provide_below" ? "provided on the form (see the admin page)" : `they'll text it to ${AUDIT_TEXT_NUMBER}`}`,
      "",
      `About their setup:\n${row.frustrations}`,
    ].join("\n"),
    ctaLabel: "Open the request",
    ctaUrl: `${site}/admin/audits/${row.id}`,
  });

  // On to Stripe Checkout for the fee.
  const checkoutUrl = await auditCheckoutUrl(row, await siteOrigin());
  if (!checkoutUrl) {
    redirect(
      `${back}error=${encodeURIComponent(`We saved your request but couldn't open payment. Please text ${AUDIT_TEXT_NUMBER} and we'll help.`)}`,
    );
  }
  redirect(checkoutUrl);
}

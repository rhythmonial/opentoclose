"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseFields } from "@/lib/clientService";
import { SUPPORT_INBOX } from "@/lib/email";
import { sendCanned } from "@/lib/cannedSend";
import type { Json } from "@/lib/supabase/types";

const UUID = /^[0-9a-f-]{36}$/i;

// Saves a client's answers to an intake form (one set per account; sending
// again updates it). Staff can fill it in for a client (as=<account>).
export async function submitIntake(form: FormData) {
  const formId = String(form.get("form_id") ?? "");
  const as = String(form.get("as") ?? "");
  if (!UUID.test(formId)) redirect("/portal");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: me } = await supabase.from("profiles").select("role, client_account_id, first_name, name, email").eq("id", user.id).single();
  const isStaff = me?.role === "dev" || me?.role === "dev_admin";
  const accountId = isStaff && UUID.test(as) ? as : me?.client_account_id;
  if (!accountId) redirect("/portal");
  const db = createAdminClient();
  const { data: intake } = await db.from("intake_forms").select("title, fields, active").eq("id", formId).single();
  if (!intake || (!intake.active && !isStaff)) redirect("/portal");
  const answers: Record<string, string | boolean> = {};
  const back = `/portal/forms/${formId}${isStaff && UUID.test(as) ? `?as=${as}&` : "?"}`;
  for (const f of parseFields(intake.fields)) {
    const raw = form.get(`f_${f.id}`);
    const value = f.type === "checkbox" ? raw === "on" : String(raw ?? "").trim().slice(0, 5000);
    if (f.required && (value === "" || (f.type === "checkbox" && value !== true))) redirect(`${back}error=${encodeURIComponent(f.label)}`);
    if (f.type === "select" && value && !(f.options ?? []).includes(value as string)) continue;
    answers[f.id] = value;
  }
  const { data: before } = await db.from("intake_responses").select("id").eq("form_id", formId).eq("client_account_id", accountId).maybeSingle();
  await db.from("intake_responses").upsert(
    {
      form_id: formId,
      client_account_id: accountId,
      submitted_by: user.id,
      answers: answers as unknown as Json,
      submitted_at: new Date().toISOString(),
    },
    { onConflict: "form_id,client_account_id" },
  );
  if (!isStaff) {
    const { data: account } = await db.from("client_accounts").select("name").eq("id", accountId).single();
    const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.tcoptimize.com").replace(/\/$/, "");
    await sendCanned(
    "auto_intake_in",
    {
        status: before ? "Intake form updated" : "Intake form in",
        form: intake.title,
        sent: before ? "updated" : "sent",
        name: me?.first_name || me?.name || me?.email || "A client",
        team: account?.name ?? "a client",
        action: before ? "updated" : "filled in",
        link: `${site}/dashboard/intake?form=${formId}`,
      },
    {
      to: SUPPORT_INBOX,
      subject: `${before ? "Intake form updated" : "Intake form in"}: ${account?.name ?? "a client"}`,
      heading: `${intake.title} ${before ? "updated" : "sent"}`,
      body: `${me?.first_name || me?.name || me?.email || "A client"} at ${account?.name ?? "a client"} ${before ? "updated" : "filled in"} ${intake.title}.`,
      ctaLabel: "See their answers",
      ctaUrl: `${site}/dashboard/intake?form=${formId}`,
    });
  }
  redirect(`${back}sent=1`);
}

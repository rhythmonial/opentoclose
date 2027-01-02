"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { SUPPORT_INBOX } from "@/lib/email";
import { sendCanned } from "@/lib/cannedSend";

// A client's feedback from their portal: saved and emailed to Josie.
export async function submitFeedback(form: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: me } = await supabase.from("profiles").select("client_account_id, first_name, last_name, name, email").eq("id", user.id).single();
  if (!me?.client_account_id) redirect("/portal");
  const rating = Number(form.get("rating"));
  const comment = String(form.get("comment") ?? "").trim().slice(0, 4000);
  if (!comment && !(rating >= 1 && rating <= 5)) redirect("/portal/feedback?error=1");
  const name = [me.first_name, me.last_name].filter(Boolean).join(" ") || me.name || me.email || "";
  const { error } = await supabase.from("client_feedback").insert({
    client_account_id: me.client_account_id,
    submitted_by: user.id,
    name,
    rating: rating >= 1 && rating <= 5 ? rating : null,
    comment,
    source: "portal",
  });
  if (error) redirect("/portal/feedback?error=1");
  const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.tcoptimize.com").replace(/\/$/, "");
  await sendCanned(
    "auto_feedback_in",
    {
      name: name || "A client",
      rated: rating >= 1 ? `rated their setup ${rating} out of 5` : "left feedback",
      comment: comment ? `"${comment}"` : "",
      link: `${site}/dashboard/offboarding?view=feedback`,
    },
    {
    to: SUPPORT_INBOX,
    subject: `New feedback from ${name || "a client"}`,
    heading: "A client left feedback",
    body: `${name || "A client"}${rating >= 1 ? ` rated their setup ${rating} out of 5` : " left feedback"}.${comment ? `\n\n"${comment}"` : ""}`,
    ctaLabel: "See feedback",
    ctaUrl: `${site}/dashboard/offboarding?view=feedback`,
  });
  redirect("/portal/feedback?sent=1");
}

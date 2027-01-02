"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { SUPPORT_INBOX } from "@/lib/email";
import { sendCanned } from "@/lib/cannedSend";
import { PROGRAMS, type ProgramKey } from "@/lib/programs";

const text = (form: FormData, key: string, max = 200) =>
  String(form.get(key) ?? "").replace(/\s+/g, " ").trim().slice(0, max);

// An early-access sign-up (Alumni Program or the consultant waiting list):
// saved (which adds them to Contacts with the program's tag), emailed to
// Josie, then the page's thank-you view.
export async function submitProgramSignup(form: FormData) {
  const key = text(form, "program", 20) as ProgramKey;
  const program = PROGRAMS[key];
  if (!program) redirect("/");
  const back = program.path;
  // Bots fill the hidden field; they get the thank-you without being saved.
  if (text(form, "website")) redirect(`${back}?done=1`);

  const plan = text(form, "plan", 20);
  const row = {
    program: key,
    name: text(form, "name", 120),
    email: text(form, "email").toLowerCase(),
    phone: text(form, "phone", 40) || null,
    company: text(form, "company") || null,
    plan: key === "alumni" && (plan === "monthly" || plan === "yearly") ? plan : null,
    setups_per_month: key === "consultant" ? text(form, "setups_per_month", 20) || null : null,
    notes: String(form.get("notes") ?? "").replace(/\r\n/g, "\n").trim().slice(0, 2000) || null,
  };
  if (!row.name || !/^\S+@\S+\.\S+$/.test(row.email) || (key === "alumni" && !row.plan)) {
    redirect(`${back}?error=Please+fill+in+every+required+field.`);
  }

  const supabase = await createClient();
  const { error } = await supabase.from("program_signups").insert(row);
  if (error) redirect(`${back}?error=Something+went+wrong.+Please+try+again.`);

  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "https://otcsetup.vercel.app";
  await sendCanned(
    "auto_program_signup",
    {
      program: program.notifySubject,
      name: row.name,
      contact: [row.email, row.phone].filter(Boolean).join(", "),
      details: [
        row.company,
        row.plan && `Plan: ${row.plan === "monthly" ? "Monthly ($19/month)" : "Yearly ($199/year)"}`,
        row.setups_per_month && `Setups a month: ${row.setups_per_month}`,
        row.notes && `\n${row.notes}`,
      ]
        .filter(Boolean)
        .join("\n"),
      link: `${site}/dashboard/contacts?source=${encodeURIComponent(program.source)}`,
    },
    {
    to: process.env.AUDIT_INBOX_EMAIL ?? SUPPORT_INBOX,
    subject: `${program.notifySubject}: ${row.name}`,
    heading: program.notifySubject,
    body: [
      `${row.name} (${row.email}${row.phone ? `, ${row.phone}` : ""})`,
      row.company,
      row.plan && `Plan: ${row.plan === "monthly" ? "Monthly ($19/month)" : "Yearly ($199/year)"}`,
      row.setups_per_month && `Setups a month: ${row.setups_per_month}`,
      row.notes && `\n${row.notes}`,
    ]
      .filter(Boolean)
      .join("\n"),
    ctaLabel: "See everyone who signed up",
    ctaUrl: `${site}/dashboard/contacts?source=${encodeURIComponent(program.source)}`,
  });

  redirect(`${back}?done=1`);
}

"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "../staff";
import { AUDIT_EMAILS } from "@/lib/auditEmails";

// The emails drafted from an audit's page: a saved edit of a template (a
// draft), and the history of what was sent.

const UUID = /^[0-9a-f-]{36}$/i;
type Result = { ok: boolean; error?: string };
const KEYS = new Set<string>(AUDIT_EMAILS.map((t) => t.key));
const clean = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");

function check(auditId: string, key: string): string | null {
  if (!UUID.test(auditId) || !KEYS.has(key)) return "Something's off.";
  return null;
}

// Keeps the edited subject and body for this template, until it's sent.
export async function saveEmailDraft(auditId: string, key: string, subject: string, body: string): Promise<Result> {
  const bad = check(auditId, key);
  if (bad) return { ok: false, error: bad };
  const supabase = await requireStaff();
  const now = new Date().toISOString();
  const { data: existing } = await supabase
    .from("audit_emails")
    .select("id")
    .eq("audit_id", auditId)
    .eq("template_key", key)
    .is("sent_at", null)
    .maybeSingle();
  const row = { subject: clean(subject, 300), body: clean(body, 20000), updated_at: now };
  const { error } = existing
    ? await supabase.from("audit_emails").update(row).eq("id", existing.id)
    : await supabase.from("audit_emails").insert({ audit_id: auditId, template_key: key, ...row });
  if (error) return { ok: false, error: error.message };
  revalidatePath(`/admin/audits/${auditId}`);
  return { ok: true };
}

// Goes back to the template's own wording.
export async function resetEmailDraft(auditId: string, key: string): Promise<Result> {
  const bad = check(auditId, key);
  if (bad) return { ok: false, error: bad };
  const supabase = await requireStaff();
  const { error } = await supabase.from("audit_emails").delete().eq("audit_id", auditId).eq("template_key", key).is("sent_at", null);
  if (error) return { ok: false, error: error.message };
  revalidatePath(`/admin/audits/${auditId}`);
  return { ok: true };
}

// Send was clicked: the email goes in the history, and its saved edit (now
// sent) is cleared.
export async function logEmailSent(
  auditId: string,
  key: string,
  subject: string,
  body: string,
  to: string,
  cc: string | null,
): Promise<Result> {
  const bad = check(auditId, key);
  if (bad) return { ok: false, error: bad };
  const supabase = await requireStaff();
  const now = new Date().toISOString();
  const { error } = await supabase.from("audit_emails").insert({
    audit_id: auditId,
    template_key: key,
    subject: clean(subject, 300),
    body: clean(body, 20000),
    to_email: clean(to, 254) || null,
    cc_email: cc ? clean(cc, 2000) : null,
    sent_at: now,
  });
  if (error) return { ok: false, error: error.message };
  await supabase.from("audit_emails").delete().eq("audit_id", auditId).eq("template_key", key).is("sent_at", null);
  revalidatePath(`/admin/audits/${auditId}`);
  return { ok: true };
}

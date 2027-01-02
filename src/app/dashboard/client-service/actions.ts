"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/email";
import { easternToISO, staffUser } from "@/lib/staff";
import { OFFBOARDING_STEPS, type IntakeField } from "@/lib/clientService";
import type { Json } from "@/lib/supabase/types";
import { readPeople } from "@/lib/clientDirectory";

// The Clients tab: communications, deliverables, feedback, offboarding and
// intake forms. Staff only.
const UUID = /^[0-9a-f-]{36}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const str = (f: FormData, k: string, max = 4000) => String(f.get(k) ?? "").trim().slice(0, max);

function refresh(...paths: string[]) {
  for (const p of paths) revalidatePath(p);
  revalidatePath("/dashboard");
}

// --- Communications ---
export async function logCommunication(form: FormData) {
  const me = await staffUser();
  const account = str(form, "client_account_id");
  if (!me || !UUID.test(account)) return;
  const channel = str(form, "channel");
  const when = str(form, "occurred_at");
  const supabase = await createClient();
  await supabase.from("client_communications").insert({
    client_account_id: account,
    channel: ["email", "call", "meeting", "text", "note"].includes(channel) ? channel : "note",
    direction: str(form, "direction") === "in" ? "in" : "out",
    subject: str(form, "subject", 300),
    body: str(form, "body"),
    occurred_at: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(when) ? easternToISO(when) : new Date().toISOString(),
    created_by: me.id,
    people: readPeople(form.get("people")) as unknown as Json,
  });
  refresh("/dashboard/communications", `/dashboard/clients/${account}`);
}

export async function deleteCommunication(form: FormData) {
  const me = await staffUser();
  const id = str(form, "id");
  if (!me || !UUID.test(id)) return;
  const supabase = await createClient();
  await supabase.from("client_communications").delete().eq("id", id);
  refresh("/dashboard/communications");
}

// --- Deliverables ---
const STATUSES = ["not_started", "in_progress", "delivered", "approved"];
export async function addDeliverable(form: FormData) {
  const me = await staffUser();
  const account = str(form, "client_account_id");
  const title = str(form, "title", 300);
  if (!me || !UUID.test(account) || !title) return;
  const due = str(form, "due_date");
  const supabase = await createClient();
  await supabase.from("client_deliverables").insert({
    client_account_id: account,
    title,
    notes: str(form, "notes"),
    due_date: DATE.test(due) ? due : null,
    people: readPeople(form.get("people")) as unknown as Json,
  });
  refresh("/dashboard/offboarding");
}

export async function updateDeliverable(form: FormData) {
  const me = await staffUser();
  const id = str(form, "id");
  if (!me || !UUID.test(id)) return;
  const supabase = await createClient();
  const status = str(form, "status");
  const patch: { status?: string; delivered_at?: string | null; title?: string; notes?: string; due_date?: string | null } = {};
  if (STATUSES.includes(status)) {
    patch.status = status;
    patch.delivered_at = status === "delivered" || status === "approved" ? new Date().toISOString() : null;
  }
  if (form.has("title") && str(form, "title", 300)) patch.title = str(form, "title", 300);
  if (form.has("notes")) patch.notes = str(form, "notes");
  if (form.has("due_date")) {
    const due = str(form, "due_date");
    patch.due_date = DATE.test(due) ? due : null;
  }
  // Keep the first delivery date when moving from Delivered to Approved.
  if (patch.status === "approved") {
    const { data } = await supabase.from("client_deliverables").select("delivered_at").eq("id", id).single();
    if (data?.delivered_at) patch.delivered_at = data.delivered_at;
  }
  await supabase.from("client_deliverables").update(patch).eq("id", id);
  refresh("/dashboard/offboarding");
}

export async function deleteDeliverable(form: FormData) {
  const me = await staffUser();
  const id = str(form, "id");
  if (!me || !UUID.test(id)) return;
  const supabase = await createClient();
  await supabase.from("client_deliverables").delete().eq("id", id);
  refresh("/dashboard/offboarding");
}

// --- Feedback (staff entering feedback they got another way) ---
export async function addFeedback(form: FormData) {
  const me = await staffUser();
  const account = str(form, "client_account_id");
  if (!me || !UUID.test(account)) return;
  const rating = Number(str(form, "rating"));
  const supabase = await createClient();
  await supabase.from("client_feedback").insert({
    client_account_id: account,
    name: str(form, "name", 200),
    rating: rating >= 1 && rating <= 5 ? rating : null,
    comment: str(form, "comment"),
    source: "staff",
    people: readPeople(form.get("people")) as unknown as Json,
  });
  refresh("/dashboard/offboarding");
}

// Our note on any feedback; feedback we added can also be changed.
export async function updateFeedback(form: FormData) {
  const me = await staffUser();
  const id = str(form, "id");
  if (!me || !UUID.test(id)) return;
  const supabase = await createClient();
  const { data: row } = await supabase.from("client_feedback").select("source").eq("id", id).single();
  if (!row) return;
  const patch: { note: string; name?: string; rating?: number | null; comment?: string } = { note: str(form, "note") };
  if (row.source === "staff" && form.has("comment")) {
    const rating = Number(str(form, "rating"));
    patch.name = str(form, "name", 200);
    patch.rating = rating >= 1 && rating <= 5 ? rating : null;
    patch.comment = str(form, "comment");
  }
  await supabase.from("client_feedback").update(patch).eq("id", id);
  refresh("/dashboard/offboarding");
}

export async function deleteFeedback(form: FormData) {
  const me = await staffUser();
  const id = str(form, "id");
  if (!me || !UUID.test(id)) return;
  const supabase = await createClient();
  await supabase.from("client_feedback").delete().eq("id", id);
  refresh("/dashboard/offboarding");
}

// --- Offboarding ---
// Starting offboarding adds the client's deliverable; its checklist and
// notes sit under it.
export async function startOffboarding(form: FormData) {
  const me = await staffUser();
  const account = str(form, "client_account_id");
  const title = str(form, "title", 300);
  const due = str(form, "due_date");
  if (!me || !UUID.test(account) || !title) return;
  const supabase = await createClient();
  const people = readPeople(form.get("people")) as unknown as Json;
  const { data: d } = await supabase
    .from("client_deliverables")
    .insert({ client_account_id: account, title, due_date: DATE.test(due) ? due : null, people })
    .select("id")
    .single();
  const { data: existing } = await supabase.from("client_offboarding").select("client_account_id").eq("client_account_id", account).maybeSingle();
  if (existing) await supabase.from("client_offboarding").update({ deliverable_id: d?.id ?? null }).eq("client_account_id", account);
  else await supabase.from("client_offboarding").insert({ client_account_id: account, people, deliverable_id: d?.id ?? null });
  refresh("/dashboard/offboarding");
}

export async function addOffboardingNote(form: FormData) {
  const me = await staffUser();
  const account = str(form, "client_account_id");
  const body = str(form, "body");
  if (!me || !UUID.test(account) || !body) return;
  const supabase = await createClient();
  await supabase.from("client_offboarding_notes").insert({ client_account_id: account, body });
  refresh("/dashboard/offboarding");
}

export async function updateOffboardingNote(form: FormData) {
  const me = await staffUser();
  const id = str(form, "id");
  const body = str(form, "body");
  if (!me || !UUID.test(id)) return;
  const supabase = await createClient();
  if (body) await supabase.from("client_offboarding_notes").update({ body }).eq("id", id);
  else await supabase.from("client_offboarding_notes").delete().eq("id", id);
  refresh("/dashboard/offboarding");
}

export async function deleteOffboardingNote(form: FormData) {
  const me = await staffUser();
  const id = str(form, "id");
  if (!me || !UUID.test(id)) return;
  const supabase = await createClient();
  await supabase.from("client_offboarding_notes").delete().eq("id", id);
  refresh("/dashboard/offboarding");
}

export async function toggleOffboardingStep(form: FormData) {
  const me = await staffUser();
  const account = str(form, "client_account_id");
  const step = str(form, "step");
  if (!me || !UUID.test(account) || !OFFBOARDING_STEPS.some((s) => s.key === step)) return;
  const supabase = await createClient();
  const { data } = await supabase.from("client_offboarding").select("steps").eq("client_account_id", account).single();
  const steps = { ...((data?.steps as Record<string, string>) ?? {}) };
  if (steps[step]) delete steps[step];
  else steps[step] = new Date().toISOString();
  await supabase.from("client_offboarding").update({ steps }).eq("client_account_id", account);
  refresh("/dashboard/offboarding");
}

// Finished: the account is marked Completed (it moves to Setups > Finished).
export async function completeOffboarding(form: FormData) {
  const me = await staffUser();
  const account = str(form, "client_account_id");
  if (!me || !UUID.test(account)) return;
  const supabase = await createClient();
  const now = new Date().toISOString();
  await supabase.from("client_offboarding").update({ completed_at: now }).eq("client_account_id", account);
  const { data: ob } = await supabase.from("client_offboarding").select("deliverable_id").eq("client_account_id", account).single();
  if (ob?.deliverable_id) {
    await supabase.from("client_deliverables").update({ status: "delivered", delivered_at: now }).eq("id", ob.deliverable_id).is("delivered_at", null);
  }
  const outcome = str(form, "outcome", 300);
  await supabase
    .from("client_accounts")
    .update({ status: "completed", ...(outcome ? { outcome } : {}) })
    .eq("id", account);
  refresh("/dashboard/offboarding", "/dashboard/clients", "/dashboard/projects", `/dashboard/clients/${account}`);
}

export async function cancelOffboarding(form: FormData) {
  const me = await staffUser();
  const account = str(form, "client_account_id");
  if (!me || !UUID.test(account)) return;
  const supabase = await createClient();
  // The deliverable it started with goes too, unless it was delivered.
  const { data: ob } = await supabase.from("client_offboarding").select("deliverable_id").eq("client_account_id", account).single();
  await supabase.from("client_offboarding").delete().eq("client_account_id", account);
  if (ob?.deliverable_id) await supabase.from("client_deliverables").delete().eq("id", ob.deliverable_id).is("delivered_at", null);
  refresh("/dashboard/offboarding");
}

// --- Intake forms ---
export async function createIntakeForm() {
  const me = await staffUser();
  if (!me) return { error: "Staff only." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("intake_forms")
    .insert({ title: "New intake form", fields: [] })
    .select("id")
    .single();
  if (error || !data) return { error: error?.message ?? "Couldn't make the form." };
  refresh("/dashboard/intake");
  return { id: data.id };
}

export async function saveIntakeForm(input: { id: string; title: string; description: string; active: boolean; fields: IntakeField[] }) {
  const me = await staffUser();
  if (!me || !UUID.test(input.id)) return { error: "Staff only." };
  const title = input.title.trim().slice(0, 200);
  if (!title) return { error: "Give the form a title." };
  const fields = input.fields
    .filter((f) => f.label.trim())
    .slice(0, 100)
    .map((f) => ({
      id: /^[a-z0-9_-]{1,40}$/i.test(f.id) ? f.id : crypto.randomUUID().slice(0, 8),
      label: f.label.trim().slice(0, 300),
      help: (f.help ?? "").trim().slice(0, 500),
      type: ["short", "long", "select", "checkbox", "date"].includes(f.type) ? f.type : "short",
      required: Boolean(f.required),
      options: f.type === "select" ? (f.options ?? []).map((o) => o.trim().slice(0, 200)).filter(Boolean).slice(0, 50) : [],
    }));
  const supabase = await createClient();
  const { error } = await supabase
    .from("intake_forms")
    .update({
      title,
      description: input.description.trim().slice(0, 2000),
      active: input.active,
      fields: fields as unknown as Json,
      updated_at: new Date().toISOString(),
    })
    .eq("id", input.id);
  if (error) return { error: error.message };
  refresh("/dashboard/intake", "/portal");
  return { ok: true };
}

export async function deleteIntakeForm(form: FormData) {
  const me = await staffUser();
  const id = str(form, "id");
  if (!me || !UUID.test(id)) return;
  const supabase = await createClient();
  await supabase.from("intake_forms").delete().eq("id", id);
  refresh("/dashboard/intake");
}

// Emails the account owner a link to leave feedback, and logs it.
export async function requestFeedback(form: FormData) {
  const me = await staffUser();
  const account = str(form, "client_account_id");
  if (!me || !UUID.test(account)) return;
  const db = createAdminClient();
  // The people picked (checked against the account), or else the owner.
  const picked = new Set(readPeople(form.get("people")).map((p) => p.id));
  const { data: team } = await db.from("profiles").select("id, email, first_name, name, role").eq("client_account_id", account);
  const to = (team ?? []).filter((p) => p.email && (picked.size ? picked.has(p.id) : p.role === "client_owner"));
  if (!to.length) return;
  const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.tcoptimize.com").replace(/\/$/, "");
  for (const person of to) {
    const first = person.first_name || person.name?.split(" ")[0] || "there";
    await sendEmail({
      to: person.email!,
      subject: "How did your OTC setup go?",
      heading: "We'd love your feedback",
      body: `Hi ${first},\n\nThank you for working with us on your Open to Close setup. Would you take a minute to tell us how it went? Your feedback helps us make every setup better.`,
      ctaLabel: "Leave feedback",
      ctaUrl: `${site}/portal/feedback`,
    });
  }
  await db.from("client_communications").insert({
    client_account_id: account,
    channel: "email",
    direction: "out",
    subject: "Asked for feedback",
    body: `Feedback request emailed to ${to.map((p) => p.email).join(", ")}.`,
    created_by: me.id,
    people: to.map((p) => ({ id: p.id, name: p.name || p.first_name || p.email, email: p.email })) as unknown as Json,
  });
  refresh("/dashboard/offboarding", "/dashboard/communications");
}

// --- Onboarding ---
export async function setOnboarded(form: FormData) {
  const me = await staffUser();
  const account = str(form, "client_account_id");
  if (!me || !UUID.test(account)) return;
  const supabase = await createClient();
  await supabase
    .from("client_accounts")
    .update({ onboarded_at: form.get("done") === "1" ? new Date().toISOString() : null })
    .eq("id", account);
  refresh("/dashboard/onboarding");
}

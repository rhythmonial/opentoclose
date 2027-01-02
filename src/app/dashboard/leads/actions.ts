"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function addLead(formData: FormData) {
  const supabase = await createClient();

  await supabase.from("leads").insert({
    name: String(formData.get("name")),
    email: String(formData.get("email")),
    phone: String(formData.get("phone") ?? "") || null,
    notes: String(formData.get("notes") ?? "") || null,
    source: "manual",
  });

  revalidatePath("/dashboard/contacts/leads");
  revalidatePath("/dashboard/setups");
}

export async function updateLeadStatus(formData: FormData) {
  const supabase = await createClient();
  const leadId = String(formData.get("lead_id"));
  const status = String(formData.get("status"));
  const lostReason = String(formData.get("lost_reason") ?? "").trim().slice(0, 1000);
  const now = new Date().toISOString();

  // Lost files the lead under archived, with why and when.
  await supabase
    .from("leads")
    .update(
      status === "lost"
        ? { status, lost_reason: lostReason || null, lost_at: now, archived_at: now, updated_at: now }
        : // Any other status brings it back to the open leads.
          { status: status as never, lost_reason: null, lost_at: null, archived_at: null, updated_at: now },
    )
    .eq("id", leadId);

  revalidatePath("/dashboard/contacts/leads");
  revalidatePath("/dashboard/setups");
  revalidatePath("/dashboard");
}

export async function updateLeadNotes(formData: FormData) {
  const supabase = await createClient();
  const leadId = String(formData.get("lead_id"));
  const notes = String(formData.get("notes") ?? "");

  await supabase
    .from("leads")
    .update({ notes: notes || null, updated_at: new Date().toISOString() })
    .eq("id", leadId);

  revalidatePath("/dashboard/contacts/leads");
  revalidatePath("/dashboard/setups");
}

export async function deleteLead(formData: FormData) {
  const supabase = await createClient();
  const leadId = String(formData.get("lead_id"));

  await supabase.from("leads").delete().eq("id", leadId);

  revalidatePath("/dashboard/contacts/leads");
  revalidatePath("/dashboard/setups");
  revalidatePath("/dashboard");
}

export async function setLeadArchived(formData: FormData) {
  const supabase = await createClient();
  const leadId = String(formData.get("lead_id"));
  const archived = formData.get("archived") === "true";

  await supabase
    .from("leads")
    .update({
      archived_at: archived ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", leadId);

  revalidatePath("/dashboard/contacts/leads");
  revalidatePath("/dashboard/setups");
  revalidatePath("/dashboard");
}

// A follow-up with a lead (a call, email, text...): kept on their contact
// record by email, and it counts as a change (so the lead isn't "gone
// quiet" on the dashboard).
const FOLLOW_CHANNELS = ["call", "email", "text", "meeting", "social", "note"];
export async function addFollowUp(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const leadId = String(formData.get("lead_id") ?? "");
  const body = String(formData.get("body") ?? "").trim().slice(0, 5000);
  const channel = String(formData.get("channel") ?? "note");
  const date = String(formData.get("occurred_on") ?? "");
  const remind = String(formData.get("remind_on") ?? "");
  if (!user || !/^[0-9a-f-]{36}$/i.test(leadId) || !body) return;
  const { data: lead } = await supabase.from("leads").select("email").eq("id", leadId).maybeSingle();
  if (!lead) return;
  await supabase.from("contact_followups").insert({
    email: lead.email.trim().toLowerCase(),
    lead_id: leadId,
    channel: FOLLOW_CHANNELS.includes(channel) ? channel : "note",
    body,
    occurred_at: /^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date}T12:00:00-05:00` : new Date().toISOString(),
    created_by: user.id,
    remind_on: /^\d{4}-\d{2}-\d{2}$/.test(remind) ? remind : null,
  });
  await supabase.from("leads").update({ updated_at: new Date().toISOString() }).eq("id", leadId);
  revalidatePath("/dashboard/contacts/leads");
  revalidatePath("/dashboard/contacts");
  revalidatePath("/dashboard");
}

export async function deleteFollowUp(formData: FormData) {
  const supabase = await createClient();
  const id = String(formData.get("id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  await supabase.from("contact_followups").delete().eq("id", id);
  revalidatePath("/dashboard/contacts/leads");
  revalidatePath("/dashboard/contacts");
}

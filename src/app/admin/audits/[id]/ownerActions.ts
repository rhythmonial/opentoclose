"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "../staff";
import type { Tables } from "@/lib/supabase/types";

// An audit's team owner: one of the contacts. Pick one from the contacts,
// make a new one, or fix their details.

const UUID = /^[0-9a-f-]{36}$/i;
const clean = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");
type Result = { ok: boolean; error?: string };
export type OwnerContact = Pick<Tables<"email_contacts">, "id" | "email" | "first_name" | "last_name" | "company" | "phone">;
export type OwnerInput = { first_name: string; last_name: string; email: string; phone: string; company: string };
const COLS = "id, email, first_name, last_name, company, phone";

export async function searchOwnerContacts(query: string): Promise<OwnerContact[]> {
  const supabase = await requireStaff();
  // Keeps the search text from being read as part of the filter syntax.
  const q = clean(query, 60).replace(/[%,()*\\]/g, " ").trim();
  let req = supabase.from("email_contacts").select(COLS).order("updated_at", { ascending: false }).limit(8);
  if (q) req = req.or(`email.ilike.%${q}%,first_name.ilike.%${q}%,last_name.ilike.%${q}%,company.ilike.%${q}%`);
  const { data } = await req;
  return data ?? [];
}

export async function setAuditOwner(auditId: string, contactId: string | null): Promise<Result> {
  if (!UUID.test(auditId) || (contactId && !UUID.test(contactId))) return { ok: false, error: "Something's off." };
  const supabase = await requireStaff();
  const { error } = await supabase.from("audit_requests").update({ owner_contact_id: contactId }).eq("id", auditId);
  if (error) return { ok: false, error: error.message };
  revalidatePath(`/admin/audits/${auditId}`);
  return { ok: true };
}

function fields(input: OwnerInput): { row?: Omit<OwnerInput, "email"> & { email: string }; error?: string } {
  const email = clean(input.email, 254).toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "Enter a valid email." };
  return {
    row: {
      email,
      first_name: clean(input.first_name),
      last_name: clean(input.last_name),
      phone: clean(input.phone, 40),
      company: clean(input.company),
    },
  };
}

// A new contact (or the existing one with that email) as this audit's owner.
export async function createAuditOwner(auditId: string, input: OwnerInput): Promise<Result> {
  if (!UUID.test(auditId)) return { ok: false, error: "Something's off." };
  const { row, error: bad } = fields(input);
  if (!row) return { ok: false, error: bad };
  const supabase = await requireStaff();
  const { data: existing } = await supabase.from("email_contacts").select("id").ilike("email", row.email).maybeSingle();
  let id = existing?.id;
  if (!id) {
    const { data, error } = await supabase
      .from("email_contacts")
      .insert({
        email: row.email,
        first_name: row.first_name || null,
        last_name: row.last_name || null,
        phone: row.phone || null,
        company: row.company || null,
        source: "audit",
        stage: "client",
      })
      .select("id")
      .single();
    if (error) return { ok: false, error: error.message };
    id = data.id;
  }
  return setAuditOwner(auditId, id);
}

export async function updateOwnerContact(id: string, input: OwnerInput): Promise<Result> {
  if (!UUID.test(id)) return { ok: false, error: "Something's off." };
  const { row, error: bad } = fields(input);
  if (!row) return { ok: false, error: bad };
  const supabase = await requireStaff();
  const { error } = await supabase
    .from("email_contacts")
    .update({
      email: row.email,
      first_name: row.first_name || null,
      last_name: row.last_name || null,
      phone: row.phone || null,
      company: row.company || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) return { ok: false, error: error.message.includes("email_contacts_email_key") ? "Another contact has that email." : error.message };
  revalidatePath("/admin/audits/[id]", "page");
  return { ok: true };
}

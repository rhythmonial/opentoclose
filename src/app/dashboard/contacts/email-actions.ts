"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isStage, type ContactStage } from "@/lib/contactStages";
import { listFrom } from "@/lib/contactConnections";
import type { Tables, TablesInsert } from "@/lib/supabase/types";

// The Contacts tab: add, edit, import, tag, set stages, unsubscribe and
// delete. Runs as the signed-in staff member, so the staff-only policies
// apply.

type Result = { ok: boolean; error?: string };
const UUID = /^[0-9a-f-]{36}$/i;
const ids = (list: string[]) => list.filter((id) => UUID.test(id)).slice(0, 5000);
const clean = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const tagName = (t: string) =>
  t
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9 _-]+/g, "")
    .replace(/\s+/g, "-")
    .slice(0, 40);
export type ContactInput = {
  id?: string;
  email: string;
  first_name: string;
  last_name: string;
  company: string;
  phone: string;
  tags: string[];
  sources: string[];
  states: string[];
  tools: string[];
  notes: string;
  stage: ContactStage;
  unsubscribed: boolean;
};
// Sources, states and tools keep their own spelling ("SmartSuite").
const names = (list: string[] | undefined, max = 30) => listFrom((list ?? []).map((v) => clean(v, 60)).join(","), max);

function done() {
  revalidatePath("/dashboard/contacts");
}

export async function saveContact(input: ContactInput): Promise<Result & { id?: string }> {
  const email = clean(input.email, 254).toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: "Enter a valid email." };
  const supabase = await createClient();
  const row = {
    email,
    first_name: clean(input.first_name) || null,
    last_name: clean(input.last_name) || null,
    company: clean(input.company) || null,
    phone: clean(input.phone, 40) || null,
    tags: [...new Set(input.tags.map(tagName).filter(Boolean))].slice(0, 30),
    sources: names(input.sources),
    states: names(input.states, 60),
    tools: names(input.tools),
    notes: clean(input.notes, 5000) || null,
    stage: isStage(input.stage) ? input.stage : "subscriber",
    updated_at: new Date().toISOString(),
  };
  if (input.id && UUID.test(input.id)) {
    const { data: current } = await supabase.from("email_contacts").select("unsubscribed_at").eq("id", input.id).maybeSingle();
    if (!current) return { ok: false, error: "That lead no longer exists." };
    const unsubscribed_at = input.unsubscribed ? (current.unsubscribed_at ?? new Date().toISOString()) : null;
    const { error } = await supabase.from("email_contacts").update({ ...row, unsubscribed_at }).eq("id", input.id);
    if (error) return { ok: false, error: error.message.includes("email_contacts_email_key") ? "Another lead has that email." : error.message };
    done();
    return { ok: true, id: input.id };
  }
  const { data, error } = await supabase
    .from("email_contacts")
    .insert({ ...row, source: "manual", unsubscribed_at: input.unsubscribed ? new Date().toISOString() : null })
    .select("id")
    .single();
  if (error) return { ok: false, error: error.message.includes("email_contacts_email_key") ? "That email is already a lead." : error.message };
  done();
  return { ok: true, id: data.id };
}

export type ImportRow = {
  email: string;
  first_name?: string;
  last_name?: string;
  company?: string;
  phone?: string;
  stage?: ContactStage;
  tags?: string[];
  sources?: string[];
  states?: string[];
  tools?: string[];
  notes?: string;
};

// One chunk of an import (the page sends them in chunks).
export async function importContacts(
  rows: ImportRow[],
  tags: string[],
  imports: string[] = [],
): Promise<Result & { added?: number; updated?: number; skipped?: number }> {
  if (!Array.isArray(rows) || rows.length > 1000) return { ok: false, error: "Too many rows at once." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("email_contacts_import", {
    rows: rows.map((r) => ({
      email: clean(r.email, 254),
      first_name: clean(r.first_name),
      last_name: clean(r.last_name),
      company: clean(r.company),
      phone: clean(r.phone, 40),
      stage: isStage(r.stage) ? r.stage : "subscriber",
      tags: (r.tags ?? []).map(tagName).filter(Boolean).slice(0, 20),
      sources: names(r.sources),
      states: names(r.states, 60),
      tools: names(r.tools),
      notes: clean(r.notes, 5000),
    })),
    add_tags: [...new Set(tags.map(tagName).filter(Boolean))].slice(0, 10),
    add_imports: [...new Set(imports.map(tagName).filter(Boolean))].slice(0, 5),
  });
  if (error) return { ok: false, error: error.message };
  done();
  const d = (data ?? {}) as { added?: number; updated?: number; skipped?: number };
  return { ok: true, added: d.added ?? 0, updated: d.updated ?? 0, skipped: d.skipped ?? 0 };
}

export async function tagContacts(list: string[], tag: string, add: boolean): Promise<Result> {
  const t = tagName(tag);
  if (!t) return { ok: false, error: "Enter a tag." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("email_contacts_tag", { ids: ids(list), tag: t, add });
  if (error) return { ok: false, error: error.message };
  done();
  return { ok: true };
}

// Ids go in the request's web address, so they're sent in small groups.
function groups(list: string[]) {
  const all = ids(list);
  const out: string[][] = [];
  for (let i = 0; i < all.length; i += 150) out.push(all.slice(i, i + 150));
  return out;
}

export async function setContactsUnsubscribed(list: string[], unsubscribed: boolean): Promise<Result> {
  const supabase = await createClient();
  for (const group of groups(list)) {
    const q = supabase.from("email_contacts");
    const { error } = unsubscribed
      ? await q.update({ unsubscribed_at: new Date().toISOString() }).in("id", group).is("unsubscribed_at", null)
      : await q.update({ unsubscribed_at: null }).in("id", group);
    if (error) return { ok: false, error: error.message };
  }
  done();
  return { ok: true };
}

// Moves contacts to a stage (by hand, so up or down).
export async function setContactsStage(list: string[], stage: string): Promise<Result> {
  if (!isStage(stage)) return { ok: false, error: "Unknown stage." };
  const supabase = await createClient();
  for (const group of groups(list)) {
    const { error } = await supabase.from("email_contacts").update({ stage, updated_at: new Date().toISOString() }).in("id", group);
    if (error) return { ok: false, error: error.message };
  }
  done();
  return { ok: true };
}

export async function deleteContacts(list: string[]): Promise<Result> {
  const supabase = await createClient();
  for (const group of groups(list)) {
    const { error } = await supabase.from("email_contacts").delete().in("id", group);
    if (error) return { ok: false, error: error.message };
  }
  done();
  return { ok: true };
}

// Adds someone to a contact's team ("team"), takes them off it ("none",
// which also keeps a same-domain teammate off), or clears that (undo).
export async function linkContacts(one: string, two: string, link: boolean, kind: "team" | "none" = "team"): Promise<Result> {
  if (!UUID.test(one) || !UUID.test(two) || one === two) return { ok: false, error: "Pick another contact." };
  const [a, b] = one < two ? [one, two] : [two, one];
  const supabase = await createClient();
  const { error } = link
    ? await supabase.from("email_contact_links").upsert({ a, b, kind: kind === "none" ? "none" : "team" }, { onConflict: "a,b" })
    : await supabase.from("email_contact_links").delete().eq("a", a).eq("b", b);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

// A new teammate: their own name and email, the company copied.
export async function createTeammate(
  fromId: string,
  input: { email: string; first_name?: string; last_name?: string },
): Promise<Result & { contact?: Tables<"email_contacts"> }> {
  if (!UUID.test(fromId)) return { ok: false, error: "Unknown contact." };
  const email = clean(input.email, 254).toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: "Enter a valid email." };
  const supabase = await createClient();
  const { data: from } = await supabase.from("email_contacts").select("company, stage").eq("id", fromId).maybeSingle();
  if (!from) return { ok: false, error: "That contact no longer exists." };
  const row: TablesInsert<"email_contacts"> = {
    email,
    first_name: clean(input.first_name) || null,
    last_name: clean(input.last_name) || null,
    company: from.company,
    stage: "lead",
    source: "manual",
  };
  const { data: created, error } = await supabase.from("email_contacts").insert(row).select("*").single();
  if (error) return { ok: false, error: error.message.includes("email_contacts_email_key") ? "That email is already a contact. Search for it instead." : error.message };
  const res = await linkContacts(fromId, created.id, true, "team");
  if (!res.ok) return res;
  return { ok: true, contact: created };
}

// The contact (if any) that already has this email, as its primary or an
// extra one.
async function ownerOf(supabase: Awaited<ReturnType<typeof createClient>>, email: string) {
  const { data } = await supabase
    .from("email_contacts")
    .select("id, email, first_name, last_name")
    .or(`email.ilike.${email.replace(/[,()]/g, "")},emails.cs.{"${email.replace(/["{},()]/g, "")}"}`)
    .limit(1);
  return data?.[0] ?? null;
}

// Another email for a contact. If another contact already has it, says
// who, so the two can be merged.
export async function addContactEmail(
  id: string,
  rawEmail: string,
): Promise<Result & { emails?: string[]; owner?: { id: string; name: string } }> {
  const email = clean(rawEmail, 254).toLowerCase();
  if (!UUID.test(id)) return { ok: false, error: "Unknown contact." };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: "Enter a valid email." };
  const supabase = await createClient();
  const owner = await ownerOf(supabase, email);
  if (owner && owner.id !== id) {
    return { ok: false, owner: { id: owner.id, name: [owner.first_name, owner.last_name].filter(Boolean).join(" ") || owner.email } };
  }
  const { data: c } = await supabase.from("email_contacts").select("email, emails").eq("id", id).maybeSingle();
  if (!c) return { ok: false, error: "That contact no longer exists." };
  if (c.email.toLowerCase() === email || c.emails.includes(email)) return { ok: true, emails: c.emails };
  const emails = [...c.emails, email];
  const { error } = await supabase.from("email_contacts").update({ emails, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) return { ok: false, error: error.message };
  done();
  return { ok: true, emails };
}

export async function removeContactEmail(id: string, email: string): Promise<Result & { emails?: string[] }> {
  if (!UUID.test(id)) return { ok: false, error: "Unknown contact." };
  const supabase = await createClient();
  const { data: c } = await supabase.from("email_contacts").select("emails").eq("id", id).maybeSingle();
  if (!c) return { ok: false, error: "That contact no longer exists." };
  const emails = c.emails.filter((e) => e !== email);
  const { error } = await supabase.from("email_contacts").update({ emails, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) return { ok: false, error: error.message };
  done();
  return { ok: true, emails };
}

// Stars one of the extra emails: it becomes the primary (campaigns go to
// it) and the old primary becomes an extra one.
export async function makePrimaryEmail(id: string, email: string): Promise<Result & { email?: string; emails?: string[] }> {
  if (!UUID.test(id)) return { ok: false, error: "Unknown contact." };
  const supabase = await createClient();
  const { data: c } = await supabase.from("email_contacts").select("email, emails").eq("id", id).maybeSingle();
  if (!c) return { ok: false, error: "That contact no longer exists." };
  if (!c.emails.includes(email)) return { ok: false, error: "That email isn't on this contact." };
  const emails = [c.email, ...c.emails.filter((e) => e !== email)];
  const { error } = await supabase.from("email_contacts").update({ email, emails, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) return { ok: false, error: error.message };
  done();
  return { ok: true, email, emails };
}

// Merges another contact into this one (its emails, tags, sources, states,
// tools, imports, notes and sends come over; it's deleted).
export async function mergeContacts(keep: string, other: string): Promise<Result & { contact?: Tables<"email_contacts"> }> {
  if (!UUID.test(keep) || !UUID.test(other) || keep === other) return { ok: false, error: "Pick another contact." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("merge_email_contacts", { keep, other });
  if (error) return { ok: false, error: error.message };
  const { data } = await supabase.from("email_contacts").select("*").eq("id", keep).maybeSingle();
  done();
  return { ok: true, contact: data ?? undefined };
}

// One contact's tags, as edited in the table.
export async function setContactTags(id: string, tags: string[]): Promise<Result> {
  if (!UUID.test(id)) return { ok: false, error: "Unknown contact." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("email_contacts")
    .update({ tags: [...new Set(tags.map(tagName).filter(Boolean))].slice(0, 30), updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) return { ok: false, error: error.message };
  done();
  return { ok: true };
}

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

// Connects two contacts as the same person (another email) or teammates,
// or undoes it. The card updates itself, so the page isn't refreshed.
export async function linkContacts(one: string, two: string, link: boolean, kind: "person" | "team" = "person"): Promise<Result> {
  if (!UUID.test(one) || !UUID.test(two) || one === two) return { ok: false, error: "Pick another contact." };
  const [a, b] = one < two ? [one, two] : [two, one];
  const supabase = await createClient();
  const { error } = link
    ? await supabase.from("email_contact_links").upsert({ a, b, kind: kind === "team" ? "team" : "person" }, { onConflict: "a,b" })
    : await supabase.from("email_contact_links").delete().eq("a", a).eq("b", b);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

// A new contact connected to another: the same person under a new email
// (everything copied but the email and imports), or a teammate (their own
// name and email, the company copied).
export async function createConnectedContact(
  fromId: string,
  kind: "person" | "team",
  input: { email: string; first_name?: string; last_name?: string },
): Promise<Result & { contact?: Tables<"email_contacts"> }> {
  if (!UUID.test(fromId)) return { ok: false, error: "Unknown contact." };
  const email = clean(input.email, 254).toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: "Enter a valid email." };
  const supabase = await createClient();
  const { data: from } = await supabase.from("email_contacts").select("*").eq("id", fromId).maybeSingle();
  if (!from) return { ok: false, error: "That contact no longer exists." };
  const row: TablesInsert<"email_contacts"> =
    kind === "person"
      ? {
          email,
          first_name: from.first_name,
          last_name: from.last_name,
          company: from.company,
          phone: from.phone,
          states: from.states,
          tools: from.tools,
          tags: from.tags,
          sources: from.sources,
          stage: from.stage,
          notes: from.notes,
          source: "manual",
        }
      : {
          email,
          first_name: clean(input.first_name) || null,
          last_name: clean(input.last_name) || null,
          company: from.company,
          source: "manual",
        };
  const { data: created, error } = await supabase.from("email_contacts").insert(row).select("*").single();
  if (error) return { ok: false, error: error.message.includes("email_contacts_email_key") ? "That email is already a contact. Search for it instead." : error.message };
  const res = await linkContacts(fromId, created.id, true, kind);
  if (!res.ok) return res;
  return { ok: true, contact: created };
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

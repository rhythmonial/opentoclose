"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { addEntryAsIdea, checkSource } from "@/lib/ideaSources";

async function dev() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  return profile?.role === "dev" ? supabase : null;
}

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

function cleanUrl(raw: string) {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    // Drop Facebook/Google tracking bits so the same page isn't saved twice.
    for (const k of [...u.searchParams.keys()]) {
      if (/^(fbclid|gclid|utm_.+)$/i.test(k)) u.searchParams.delete(k);
    }
    return u.toString();
  } catch {
    return null;
  }
}

const refresh = () => {
  revalidatePath("/dashboard/resources");
  revalidatePath("/dashboard/socials");
};

export async function addSource(formData: FormData) {
  const supabase = await dev();
  const url = cleanUrl(text(formData, "url"));
  if (!supabase || !url) return;
  const { data: source } = await supabase
    .from("idea_sources")
    .insert({
      name: text(formData, "name") || new URL(url).hostname,
      url,
      notes: text(formData, "notes") || null,
      watch: formData.get("watch") === "on",
    })
    .select("*")
    .single();
  // Read it right away so its current entries show (none become ideas yet).
  if (source) await checkSource(supabase, source);
  refresh();
}

export async function saveSource(formData: FormData) {
  const supabase = await dev();
  const url = cleanUrl(text(formData, "url"));
  if (!supabase || !url) return;
  await supabase
    .from("idea_sources")
    .update({
      name: text(formData, "name") || new URL(url).hostname,
      url,
      notes: text(formData, "notes") || null,
      watch: formData.get("watch") === "on",
    })
    .eq("id", text(formData, "id"));
  refresh();
}

export async function deleteSource(formData: FormData) {
  const supabase = await dev();
  if (!supabase) return;
  // Ideas already added stay in Production.
  await supabase.from("idea_sources").delete().eq("id", text(formData, "id"));
  refresh();
}

export async function checkSourceNow(formData: FormData) {
  const supabase = await dev();
  if (!supabase) return;
  const { data: source } = await supabase.from("idea_sources").select("*").eq("id", text(formData, "id")).single();
  if (source) await checkSource(supabase, source);
  refresh();
}

export async function addEntryIdea(formData: FormData) {
  const supabase = await dev();
  if (!supabase) return;
  const sourceId = text(formData, "source_id");
  const [{ data: source }, { data: entry }] = await Promise.all([
    supabase.from("idea_sources").select("*").eq("id", sourceId).single(),
    supabase
      .from("idea_source_entries")
      .select("*")
      .eq("source_id", sourceId)
      .eq("entry_key", text(formData, "entry_key"))
      .single(),
  ]);
  if (!source || !entry || entry.video_id) return;
  await addEntryAsIdea(supabase, source, {
    key: entry.entry_key,
    title: entry.title,
    link: entry.link,
    summary: entry.summary,
    date: entry.entry_date,
  });
  refresh();
}

// Trash on an entry: it moves to Deleted, and since it stays recorded,
// later checks never add it again.
export async function dismissEntry(formData: FormData) {
  const supabase = await dev();
  if (!supabase) return;
  await supabase
    .from("idea_source_entries")
    .update({ dismissed_at: new Date().toISOString(), is_new: false })
    .eq("source_id", text(formData, "source_id"))
    .eq("entry_key", text(formData, "entry_key"));
  refresh();
}

export async function restoreEntry(formData: FormData) {
  const supabase = await dev();
  if (!supabase) return;
  await supabase
    .from("idea_source_entries")
    .update({ dismissed_at: null })
    .eq("source_id", text(formData, "source_id"))
    .eq("entry_key", text(formData, "entry_key"));
  refresh();
}

// Opening the Sources tab clears the "new" bubbles. Nothing is revalidated,
// so the New tags stay on the page until the next visit.
export async function markSourcesSeen() {
  const supabase = await dev();
  if (!supabase) return;
  await supabase.from("idea_source_entries").update({ is_new: false }).eq("is_new", true);
}

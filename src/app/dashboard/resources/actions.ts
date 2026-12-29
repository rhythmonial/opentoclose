"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { customViewers } from "@/lib/customViewers";

const CATEGORIES = ["training", "replay", "faq", "custom"];

function revalidate() {
  revalidatePath("/dashboard/production");
  revalidatePath("/dashboard/library");
  revalidatePath("/resources");
}

function readFields(formData: FormData) {
  const url = String(formData.get("url") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim();
  return {
    title: String(formData.get("title") ?? "").trim(),
    url: url || null,
    body: body || null,
  };
}

export async function addResourceItem(formData: FormData) {
  const category = String(formData.get("category") ?? "");
  const fields = readFields(formData);
  if (!CATEGORIES.includes(category) || !fields.title) return;

  const supabase = await createClient();
  // Custom videos are for the contacts picked; the others are for everyone.
  const viewers = category === "custom" ? await customViewers(supabase, formData) : null;
  if (viewers && viewers.viewer_emails.length === 0) return;
  const { data: last } = await supabase
    .from("resource_items")
    .select("sort_order")
    .eq("category", category)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();

  await supabase.from("resource_items").insert({
    category,
    ...fields,
    ...(viewers ?? {}),
    sort_order: (last?.sort_order ?? 0) + 1,
  });

  revalidate();
}

export async function updateResourceItem(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const fields = readFields(formData);
  if (!fields.title) return;

  const supabase = await createClient();
  // Only a Custom video changes who it's for (and needs at least one).
  const viewers = formData.has("contacts_field") ? await customViewers(supabase, formData) : null;
  await supabase
    .from("resource_items")
    .update(viewers && viewers.viewer_emails.length > 0 ? { ...fields, ...viewers } : fields)
    .eq("id", id);

  revalidate();
}

export async function deleteResourceItem(formData: FormData) {
  const id = String(formData.get("id") ?? "");

  const supabase = await createClient();
  await supabase.from("resource_items").delete().eq("id", id);

  revalidate();
}

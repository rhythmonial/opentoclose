"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { staffUser } from "@/lib/staff";

const UUID = /^[0-9a-f-]{36}$/i;
const str = (f: FormData, k: string, max = 20000) => String(f.get(k) ?? "").replace(/\r/g, "").trim().slice(0, max);

function refresh() {
  revalidatePath("/dashboard/emails");
  revalidatePath("/admin/audits", "layout");
}

export async function addCannedEmail(form: FormData) {
  const me = await staffUser();
  const label = str(form, "label", 200);
  if (!me || !label) return;
  const supabase = await createClient();
  await supabase.from("canned_emails").insert({
    label,
    category: str(form, "category", 100) || "My canned emails",
    subject: str(form, "subject", 500),
    body: str(form, "body"),
    sort_order: 100,
  });
  refresh();
}

export async function updateCannedEmail(form: FormData) {
  const me = await staffUser();
  const id = str(form, "id");
  const label = str(form, "label", 200);
  if (!me || !UUID.test(id) || !label) return;
  const supabase = await createClient();
  const { data: row } = await supabase.from("canned_emails").select("key").eq("id", id).single();
  await supabase
    .from("canned_emails")
    .update({
      label,
      subject: str(form, "subject", 500),
      body: str(form, "body"),
      // The built-in ones keep their section.
      ...(row?.key ? {} : { category: str(form, "category", 100) || "My canned emails" }),
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);
  refresh();
}

// Only ones you added can be deleted; the built-in ones stay.
export async function deleteCannedEmail(form: FormData) {
  const me = await staffUser();
  const id = str(form, "id");
  if (!me || !UUID.test(id)) return;
  const supabase = await createClient();
  await supabase.from("canned_emails").delete().eq("id", id).is("key", null);
  refresh();
}

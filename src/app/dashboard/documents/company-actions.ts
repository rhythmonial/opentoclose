"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { staffUser } from "@/lib/staff";

// Files > Company: folders, placeholders (a document still to upload) and
// uploaded files. Dev only (row security checks it too).
const UUID = /^[0-9a-f-]{36}$/i;
const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
const parentOf = (f: FormData) => (UUID.test(str(f, "parent_id")) ? str(f, "parent_id") : null);

async function dev() {
  const me = await staffUser();
  return me?.isDev ? me : null;
}
const refresh = () => revalidatePath("/dashboard/documents");

export async function addCompanyItem(form: FormData) {
  const kind = str(form, "kind") === "placeholder" ? "placeholder" : "folder";
  const name = str(form, "name");
  if (!(await dev()) || !name) return;
  const supabase = await createClient();
  await supabase.from("company_files").insert({ kind, name, parent_id: parentOf(form), note: str(form, "note", 1000) });
  refresh();
}

export async function renameCompanyItem(form: FormData) {
  const id = str(form, "id");
  const name = str(form, "name");
  if (!(await dev()) || !UUID.test(id) || !name) return;
  const supabase = await createClient();
  await supabase.from("company_files").update({ name, note: str(form, "note", 1000), updated_at: new Date().toISOString() }).eq("id", id);
  refresh();
}

// After the browser uploads a file: saves it, filling in the placeholder
// it was uploaded to (if any).
export async function recordCompanyFile(file: {
  parentId: string | null;
  placeholderId: string | null;
  name: string;
  path: string;
  size: number;
  mime: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (!(await dev())) return { ok: false, error: "Only you can add company files." };
  if (!file.path.startsWith("company/")) return { ok: false, error: "That upload didn't go through." };
  const supabase = await createClient();
  const fields = { storage_path: file.path, size_bytes: file.size, mime_type: file.mime.slice(0, 200), updated_at: new Date().toISOString() };
  const { error } =
    file.placeholderId && UUID.test(file.placeholderId)
      ? await supabase.from("company_files").update({ ...fields, kind: "file" }).eq("id", file.placeholderId)
      : await supabase.from("company_files").insert({
          ...fields,
          kind: "file",
          name: file.name.slice(0, 200),
          parent_id: file.parentId && UUID.test(file.parentId) ? file.parentId : null,
        });
  refresh();
  return error ? { ok: false, error: error.message } : { ok: true };
}

// Deletes an item, and for a folder everything in it, files included.
export async function deleteCompanyItem(form: FormData) {
  const id = str(form, "id");
  if (!(await dev()) || !UUID.test(id)) return;
  const supabase = await createClient();
  const { data: all } = await supabase.from("company_files").select("id, parent_id, storage_path");
  const gone = new Set([id]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const r of all ?? []) {
      if (r.parent_id && gone.has(r.parent_id) && !gone.has(r.id)) {
        gone.add(r.id);
        grew = true;
      }
    }
  }
  const paths = (all ?? []).filter((r) => gone.has(r.id) && r.storage_path).map((r) => r.storage_path!);
  if (paths.length) await supabase.storage.from("company-files").remove(paths);
  await supabase.from("company_files").delete().eq("id", id);
  refresh();
}

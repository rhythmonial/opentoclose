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

// The next place at the end of a folder (or of the folders).
async function nextOrder(supabase: Awaited<ReturnType<typeof createClient>>, parentId: string | null) {
  const q = supabase.from("company_files").select("sort_order").order("sort_order", { ascending: false }).limit(1);
  const { data } = await (parentId ? q.eq("parent_id", parentId) : q.is("parent_id", null)).maybeSingle();
  return (data?.sort_order ?? 0) + 1;
}

// A folder (at the top), or in a folder a placeholder or a linked doc (a
// Google Doc or any other https link).
const urlOf = (f: FormData) => (/^https:\/\/\S+$/.test(str(f, "url", 2000)) ? str(f, "url", 2000) : null);
export async function addCompanyItem(form: FormData) {
  const raw = str(form, "kind");
  const kind = raw === "placeholder" || raw === "link" ? raw : "folder";
  const name = str(form, "name");
  const parent_id = kind === "folder" ? null : parentOf(form);
  const url = kind === "link" ? urlOf(form) : null;
  if (!(await dev()) || !name || (kind !== "folder" && !parent_id) || (kind === "link" && !url)) return;
  const supabase = await createClient();
  await supabase
    .from("company_files")
    .insert({ kind, name, parent_id, url, note: str(form, "note", 1000), sort_order: await nextOrder(supabase, parent_id) });
  refresh();
}

// Drag and drop: the documents and placeholders of a folder, in their new
// order (one dragged in from another folder moves here).
export async function orderCompanyItems(folderId: string, ids: string[]) {
  if (!(await dev()) || !UUID.test(folderId) || !ids.every((i) => UUID.test(i))) return;
  const supabase = await createClient();
  const { data: folder } = await supabase.from("company_files").select("kind").eq("id", folderId).maybeSingle();
  if (folder?.kind !== "folder") return;
  for (const [i, id] of ids.entries()) {
    await supabase.from("company_files").update({ parent_id: folderId, sort_order: i + 1 }).eq("id", id).neq("kind", "folder");
  }
  refresh();
}

export async function renameCompanyItem(form: FormData) {
  const id = str(form, "id");
  const name = str(form, "name");
  if (!(await dev()) || !UUID.test(id) || !name) return;
  const supabase = await createClient();
  const url = urlOf(form);
  await supabase
    .from("company_files")
    .update({ name, note: str(form, "note", 1000), ...(url ? { url } : {}), updated_at: new Date().toISOString() })
    .eq("id", id);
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
  const parentId = file.parentId && UUID.test(file.parentId) ? file.parentId : null;
  if (!parentId && !file.placeholderId) return { ok: false, error: "Pick a folder for it." };
  const supabase = await createClient();
  const fields = { storage_path: file.path, size_bytes: file.size, mime_type: file.mime.slice(0, 200), updated_at: new Date().toISOString() };
  const { error } =
    file.placeholderId && UUID.test(file.placeholderId)
      ? await supabase.from("company_files").update({ ...fields, kind: "file" }).eq("id", file.placeholderId)
      : await supabase.from("company_files").insert({
          ...fields,
          kind: "file",
          name: file.name.slice(0, 200),
          parent_id: parentId,
          sort_order: await nextOrder(supabase, parentId),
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

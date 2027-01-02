import { createClient } from "@/lib/supabase/server";
import { CompanyTree, type CompanyItem } from "./CompanyTree";

// Files > Company: your own documents, in folders, with placeholders for
// ones still to upload. Uploaded files open through links good for an hour.
export async function CompanySection({ open }: { open?: string }) {
  const supabase = await createClient();
  const { data } = await supabase.from("company_files").select("*").order("sort_order").order("name");
  const all = data ?? [];
  const files = all.filter((r) => r.kind === "file" && r.storage_path);
  const { data: urls } = files.length
    ? await supabase.storage.from("company-files").createSignedUrls(files.map((r) => r.storage_path!), 60 * 60)
    : { data: [] };
  const urlOf = new Map((urls ?? []).map((u) => [u.path, u.signedUrl] as const));
  const items: CompanyItem[] = all.map((r) => ({
    id: r.id,
    parent_id: r.parent_id,
    kind: r.kind,
    name: r.name,
    note: r.note,
    size_bytes: r.size_bytes,
    updated_at: r.updated_at,
    sort_order: r.sort_order,
    url: r.kind === "link" ? r.url : r.storage_path ? (urlOf.get(r.storage_path) ?? null) : null,
  }));
  return <CompanyTree items={items} initialOpen={(open ?? "").split(",").filter(Boolean)} />;
}

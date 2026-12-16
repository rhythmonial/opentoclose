"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "../../staff";
import { fileNumber, SLIDES_BUCKET } from "@/lib/auditSlides";
import { siteOrigin } from "@/lib/site-origin";
import { isYmd, ymdToTimestamp } from "@/lib/audits";

type Result = { ok: boolean; error?: string };
const UUID = /^[0-9a-f-]{36}$/i;

// New screenshots (already uploaded to storage): each becomes a slide,
// placed by the number its file name starts with, or after the rest.
export async function addSlides(
  auditId: string,
  files: { file_name: string; image_path: string }[],
): Promise<Result & { slides?: { id: string; position: number; file_name: string; image_path: string }[] }> {
  if (!UUID.test(auditId)) return { ok: false, error: "Unknown audit." };
  const supabase = await requireStaff();
  const { data: last } = await supabase
    .from("audit_slides")
    .select("position")
    .eq("audit_id", auditId)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();
  let next = Math.floor(Number(last?.position ?? 0)) + 1;
  const sorted = [...files].sort((a, b) => a.file_name.localeCompare(b.file_name, "en", { numeric: true }));
  const rows = sorted
    .filter((f) => f.image_path.startsWith(`${auditId}/`))
    .map((f) => ({
      audit_id: auditId,
      file_name: f.file_name.slice(0, 200),
      image_path: f.image_path,
      position: fileNumber(f.file_name) ?? next++,
    }));
  const { data, error } = await supabase.from("audit_slides").insert(rows).select("id, position, file_name, image_path");
  if (error) return { ok: false, error: error.message };
  revalidatePath(`/admin/audits/${auditId}/presentation`);
  return { ok: true, slides: data ?? [] };
}

export async function updateSlide(
  id: string,
  change: { title?: string; items?: string[]; hidden_items?: string[]; notes?: string },
): Promise<Result> {
  if (!UUID.test(id)) return { ok: false, error: "Unknown slide." };
  const supabase = await requireStaff();
  const row: { title?: string; items?: string[]; hidden_items?: string[]; notes?: string } = {};
  if (change.title !== undefined) row.title = change.title.slice(0, 300);
  if (change.notes !== undefined) row.notes = change.notes.slice(0, 4000);
  if (change.items !== undefined) row.items = [...new Set(change.items)].slice(0, 100);
  if (change.hidden_items !== undefined) row.hidden_items = [...new Set(change.hidden_items)].slice(0, 100);
  const { error } = await supabase.from("audit_slides").update(row).eq("id", id);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function deleteSlide(id: string): Promise<Result> {
  if (!UUID.test(id)) return { ok: false, error: "Unknown slide." };
  const supabase = await requireStaff();
  const { data: slide } = await supabase.from("audit_slides").select("image_path").eq("id", id).maybeSingle();
  if (!slide) return { ok: true };
  const { error } = await supabase.from("audit_slides").delete().eq("id", id);
  if (error) return { ok: false, error: error.message };
  await supabase.storage.from(SLIDES_BUCKET).remove([slide.image_path]);
  return { ok: true };
}

// Makes the client's slideshow the audit's walkthrough link (used in the
// Send Report email and the report).
export async function setWalkthroughLink(auditId: string): Promise<Result & { url?: string }> {
  if (!UUID.test(auditId)) return { ok: false, error: "Unknown audit." };
  const supabase = await requireStaff();
  const url = `${await siteOrigin()}/audit/slides/${auditId}`;
  const { error } = await supabase.from("audit_requests").update({ video_link: url }).eq("id", auditId);
  if (error) return { ok: false, error: error.message };
  revalidatePath(`/admin/audits/${auditId}`);
  return { ok: true, url };
}

// The audit's delivery date (YYYY-MM-DD, or null to clear it), the same one
// as on the audit page.
export async function setDeliveredDate(auditId: string, ymd: string | null): Promise<Result> {
  if (!UUID.test(auditId)) return { ok: false, error: "Unknown audit." };
  if (ymd !== null && !isYmd(ymd)) return { ok: false, error: "Pick a valid date." };
  const supabase = await requireStaff();
  const { error } = await supabase
    .from("audit_requests")
    .update({ delivered_at: ymd ? ymdToTimestamp(ymd) : null, updated_at: new Date().toISOString() })
    .eq("id", auditId);
  if (error) return { ok: false, error: error.message };
  revalidatePath(`/admin/audits/${auditId}`);
  revalidatePath("/dashboard/clients");
  return { ok: true };
}

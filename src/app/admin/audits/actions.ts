"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "./staff";
import { cleanReport } from "@/lib/auditReport";
import { encryptCredential } from "@/lib/auditCredentials";
import { auditReportLink } from "@/lib/auditReportFile";
import { siteOrigin } from "@/lib/site-origin";
import { standardLink, upsellLink } from "@/lib/paymentLinks";
import { DELIVERED_OR_LATER, easternYmd, isAuditStatus, isYmd, PAID_OR_LATER, upsellAmount, ymdToTimestamp } from "@/lib/audits";

const UUID = /^[0-9a-f-]{36}$/i;
const isLink = (v: string) => /^https?:\/\//i.test(v);

function refresh(id: string) {
  revalidatePath(`/admin/audits/${id}`);
  revalidatePath("/dashboard/clients");
}

// Saves an audit request from its page: status, audit date, delivered
// date, video and report links, upsell hours and notes. Moving it to in progress
// (or later) stamps the paid date; to delivered or upsold with no
// delivered date picked, today.
export async function updateAuditRequest(form: FormData) {
  const id = String(form.get("id") ?? "");
  if (!UUID.test(id)) redirect("/dashboard/clients");
  const supabase = await requireStaff();
  const { data: current } = await supabase.from("audit_requests").select("paid_at, fee").eq("id", id).maybeSingle();
  if (!current) redirect("/dashboard/clients");

  const status = String(form.get("status") ?? "");
  const auditDate = String(form.get("audit_date") ?? "").trim();
  const deliveredDate = String(form.get("delivered_date") ?? "").trim();
  const notes = String(form.get("notes") ?? "").trim().slice(0, 10000);
  const video = String(form.get("video_link") ?? "").trim().slice(0, 1000);
  const reportLink = String(form.get("report_link") ?? "").trim().slice(0, 1000);
  const username = String(form.get("otc_username") ?? "").trim().slice(0, 200);
  const password = String(form.get("otc_password") ?? "").slice(0, 200);
  const hoursRaw = String(form.get("upsell_hours") ?? "").trim();
  const upsellHours = hoursRaw === "" ? null : Number(hoursRaw);
  const back = `/admin/audits/${id}`;
  if (!isAuditStatus(status)) redirect(`${back}?error=Pick+a+status.`);
  if (auditDate && !isYmd(auditDate)) redirect(`${back}?error=Pick+a+valid+audit+date.`);
  if (deliveredDate && !isYmd(deliveredDate)) redirect(`${back}?error=Pick+a+valid+delivered+date.`);
  if (upsellHours !== null && (!Number.isFinite(upsellHours) || upsellHours < 0 || upsellHours > 9999))
    redirect(`${back}?error=Upsell+hours+must+be+a+number.`);
  if (video && !isLink(video)) redirect(`${back}?error=Presentation+link+must+start+with+http.`);
  if (reportLink && !isLink(reportLink)) redirect(`${back}?error=Report+link+must+start+with+http.`);


  const now = new Date().toISOString();
  const deliveredAt = deliveredDate
    ? ymdToTimestamp(deliveredDate)
    : DELIVERED_OR_LATER.includes(status)
      ? now
      : null;
  const { error } = await supabase
    .from("audit_requests")
    .update({
      status,
      audit_date: auditDate || null,
      delivered_at: deliveredAt,
      notes: notes || null,
      video_link: video || null,
      report_link: reportLink || null,
      otc_username: username || null,
      otc_password_enc: password ? encryptCredential(password) : null,
      // Its amount: the hours at the hourly rate, less the audit fee.
      upsell_hours: upsellHours,
      upsell_amount: upsellAmount(upsellHours, current.fee),
      ...(PAID_OR_LATER.includes(status) && !current.paid_at ? { paid_at: now } : {}),
      updated_at: now,
    })
    .eq("id", id);
  if (error) redirect(`${back}?error=${encodeURIComponent(error.message)}`);
  // The upsell's pay link (and the standard hourly and bundle links the
  // Send Report email offers), made or updated to match its amount.
  try {
    const { data: a } = await supabase.from("audit_requests").select("id, name, team_name, upsell_hours, fee").eq("id", id).maybeSingle();
    if (a) await upsellLink(a);
    if (upsellHours) await Promise.all([standardLink("hourly"), standardLink("bundle")]);
  } catch (err) {
    console.error(`Couldn't make the pay links for audit ${id}:`, err);
    refresh(id);
    redirect(`${back}?error=${encodeURIComponent("Saved, but the Stripe pay link couldn't be made. Try saving again.")}`);
  }
  refresh(id);
  redirect("/dashboard/clients");
}

// Deletes an audit request (its page asks to confirm first), then back to
// the Clients page.
export async function deleteAuditRequest(id: string): Promise<{ ok: boolean; error?: string }> {
  if (!UUID.test(id)) return { ok: false, error: "Unknown request." };
  const supabase = await requireStaff();
  const { error } = await supabase.from("audit_requests").delete().eq("id", id);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/dashboard/clients");
  redirect("/dashboard/clients");
}

// From the Clients page table: a request's status or audit date, saved as
// it's picked.
export async function quickUpdateAudit(
  id: string,
  patch: { status?: string; audit_date?: string },
): Promise<{ ok: boolean; error?: string }> {
  if (!UUID.test(id)) return { ok: false, error: "Unknown request." };
  const supabase = await requireStaff();
  const { data: current } = await supabase
    .from("audit_requests")
    .select("paid_at, delivered_at")
    .eq("id", id)
    .maybeSingle();
  if (!current) return { ok: false, error: "Unknown request." };
  const now = new Date().toISOString();
  const update: {
    status?: string;
    audit_date?: string | null;
    paid_at?: string;
    delivered_at?: string;
    updated_at: string;
  } = { updated_at: now };
  if (patch.status !== undefined) {
    if (!isAuditStatus(patch.status)) return { ok: false, error: "Pick a status." };
    update.status = patch.status;
    if (PAID_OR_LATER.includes(patch.status) && !current.paid_at) update.paid_at = now;
    if (DELIVERED_OR_LATER.includes(patch.status) && !current.delivered_at) update.delivered_at = now;
  }
  if (patch.audit_date !== undefined) {
    if (patch.audit_date && !isYmd(patch.audit_date)) return { ok: false, error: "Pick a valid date." };
    update.audit_date = patch.audit_date || null;
  }
  const { error } = await supabase.from("audit_requests").update(update).eq("id", id);
  if (error) return { ok: false, error: error.message };
  refresh(id);
  return { ok: true };
}

// Saves an audit's report form (and whether it's complete).
export async function saveAuditReport(
  id: string,
  report: unknown,
  complete: boolean,
): Promise<{ ok: boolean; error?: string }> {
  if (!UUID.test(id)) return { ok: false, error: "Unknown request." };
  const supabase = await requireStaff();
  const { data: current } = await supabase
    .from("audit_requests")
    .select("report_completed_at")
    .eq("id", id)
    .maybeSingle();
  if (!current) return { ok: false, error: "Unknown request." };
  const now = new Date().toISOString();
  const { error } = await supabase
    .from("audit_requests")
    .update({
      report: cleanReport(report),
      report_completed_at: complete ? (current.report_completed_at ?? now) : null,
      updated_at: now,
    })
    .eq("id", id);
  if (error) return { ok: false, error: error.message };
  refresh(id);
  revalidatePath(`/admin/audits/${id}/report`);
  return { ok: true };
}

// Printing the report to PDF delivers it: today becomes its delivered date
// (unless it already has one). Returns the date (YYYY-MM-DD, Eastern).
export async function markReportDelivered(id: string): Promise<{ ok: boolean; delivered?: string; error?: string }> {
  if (!UUID.test(id)) return { ok: false, error: "Unknown request." };
  const supabase = await requireStaff();
  const { data: current } = await supabase.from("audit_requests").select("delivered_at").eq("id", id).maybeSingle();
  if (!current) return { ok: false, error: "Unknown request." };
  let deliveredAt = current.delivered_at;
  if (!deliveredAt) {
    deliveredAt = new Date().toISOString();
    const { error } = await supabase
      .from("audit_requests")
      .update({ delivered_at: deliveredAt, updated_at: deliveredAt })
      .eq("id", id);
    if (error) return { ok: false, error: error.message };
    refresh(id);
  }
  return { ok: true, delivered: easternYmd(deliveredAt) };
}

// Create Report: the report's client link goes in its Report link field
// (the report is marked complete first, so the link works).
export async function createReportLink(id: string): Promise<{ ok: boolean; url?: string; error?: string }> {
  if (!UUID.test(id)) return { ok: false, error: "Unknown request." };
  const supabase = await requireStaff();
  const url = auditReportLink(await siteOrigin(), id);
  const { error } = await supabase.from("audit_requests").update({ report_link: url }).eq("id", id);
  if (error) return { ok: false, error: error.message };
  refresh(id);
  return { ok: true, url };
}

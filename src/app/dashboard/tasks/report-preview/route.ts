import { createClient } from "@/lib/supabase/server";
import { auditReportPdf } from "@/lib/auditReportPdf";
import { loadAuditChecklist } from "@/lib/auditChecklistServer";
import { cleanReport } from "@/lib/auditReport";
import { AUDIT_FEE } from "@/lib/audits";
import type { ChecklistStep, ChecklistValues } from "@/lib/auditChecklist";
import { siteOrigin } from "@/lib/site-origin";

// A sample answer for every item, so the preview shows each one's wording.
function sampleValues(checklist: ChecklistStep[]): ChecklistValues {
  const v: ChecklistValues = {};
  for (const step of checklist)
    for (const sec of step.sections)
      for (const item of sec.items) {
        switch (item.type) {
          case "text":
          case "textarea":
            v[item.key] = `Sample ${item.label.toLowerCase()}`;
            break;
          case "select":
            if (item.options[0]) v[item.key] = item.options[0];
            break;
          case "multiselect":
          case "checklist":
            v[item.key] = item.options.slice(0, 2);
            break;
          case "number":
            v[item.key] = item.percent ? "75" : "12";
            break;
          case "check":
            v[item.key] = true;
            if (item.detail) v[`${item.key}__detail`] = item.detail.options?.slice(0, 2) ?? "Sample detail";
            break;
          case "yesno":
            v[item.key] = "no";
            break;
          case "toggle":
            v[item.key] = false;
            break;
          case "duplicates":
            v[item.key] = "Sample Template\nSample Template\nAnother Template";
            break;
          case "prefixes":
            v[item.key] = "B - Buyer Welcome\nB - Buyer Closing\nListing Prep";
            break;
        }
      }
  return v;
}

// Staff: the audit report as a client gets it, with every item filled in
// with a sample answer, to check how the report reads.
export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new Response("Please sign in.", { status: 401 });
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (profile?.role !== "dev" && profile?.role !== "dev_admin") return new Response("Staff only.", { status: 403 });

  const origin = await siteOrigin();
  let logo: Uint8Array | null = null;
  try {
    const res = await fetch(`${origin}/brand/logo-mark.png`);
    if (res.ok) logo = new Uint8Array(await res.arrayBuffer());
  } catch {}
  const checklist = await loadAuditChecklist();
  const today = new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  const pdf = await auditReportPdf({
    name: "Sample Client",
    team: "Sample Team",
    auditDate: today,
    delivered: today,
    videoLink: null,
    report: cleanReport({ checklist: sampleValues(checklist) }),
    logo,
    fee: AUDIT_FEE,
    payUrl: `${origin}/audit`,
    checklist,
  });
  return new Response(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'inline; filename="OTC Audit Report - Sample.pdf"',
      "Cache-Control": "no-store",
    },
  });
}

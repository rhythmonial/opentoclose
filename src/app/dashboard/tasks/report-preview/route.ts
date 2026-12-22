import { createClient } from "@/lib/supabase/server";
import { auditReportPdf } from "@/lib/auditReportPdf";
import { loadAuditChecklist } from "@/lib/auditChecklistServer";
import { cleanReport } from "@/lib/auditReport";
import { AUDIT_FEE } from "@/lib/audits";
import { sampleValues } from "@/lib/sampleAudit";
import { siteOrigin } from "@/lib/site-origin";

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

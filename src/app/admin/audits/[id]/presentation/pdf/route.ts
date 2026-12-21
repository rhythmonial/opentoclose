import { notFound } from "next/navigation";
import { requireStaff } from "../../../staff";
import { cleanReport } from "@/lib/auditReport";
import { reportEntries } from "@/lib/auditReportPdf";
import { loadAuditChecklist } from "@/lib/auditChecklistServer";
import { SLIDES_BUCKET } from "@/lib/auditSlides";
import { easternYmd, formatYmd } from "@/lib/audits";
import { presentationPdf } from "@/lib/presentationPdf";
import { siteOrigin } from "@/lib/site-origin";

// Downloads an audit's presentation as a PDF.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await requireStaff();
  const { data: r } = await supabase.from("audit_requests").select("*").eq("id", id).maybeSingle();
  if (!r) notFound();
  const { data: rows } = await supabase.from("audit_slides").select("*").eq("audit_id", id).order("position").order("file_name");
  const checklist = await loadAuditChecklist();
  const entries = reportEntries(cleanReport(r.report).checklist, checklist);
  const slides = await Promise.all(
    (rows ?? []).map(async (s) => {
      const { data } = await supabase.storage.from(SLIDES_BUCKET).download(s.image_path);
      return {
        title: s.title,
        tasks: s.items.filter((k) => entries[k]).map((k) => entries[k]),
        notes: s.notes,
        image: data ? new Uint8Array(await data.arrayBuffer()) : null,
      };
    }),
  );
  const origin = await siteOrigin();
  const load = async (path: string) => {
    try {
      const res = await fetch(`${origin}${path}`);
      return res.ok ? new Uint8Array(await res.arrayBuffer()) : null;
    } catch {
      return null;
    }
  };
  const pdf = await presentationPdf({
    name: r.name,
    team: r.team_name,
    auditDate: r.audit_date ? formatYmd(r.audit_date) : null,
    deliveredDate: r.delivered_at ? formatYmd(easternYmd(r.delivered_at)) : null,
    fee: r.fee,
    slides,
    logo: await load("/brand/logo-mark.png"),
    logoDark: await load("/brand/logo-mark-dark.png"),
    payUrl: `${origin}/audit/setup/${id}`,
  });
  const file = `OTC Audit Presentation - ${r.name} (${r.team_name})`.replace(/[^\w ().-]+/g, "").slice(0, 120);
  return new Response(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${file}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}

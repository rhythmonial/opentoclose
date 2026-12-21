import type { Metadata } from "next";
import { createAdminClient } from "@/lib/supabase/admin";
import { easternYmd, formatYmd } from "@/lib/audits";
import { SLIDES_BUCKET } from "@/lib/auditSlides";
import { reportEntries } from "@/lib/auditReportPdf";
import { loadAuditChecklist } from "@/lib/auditChecklistServer";
import { cleanReport } from "@/lib/auditReport";
import { Slideshow, type ShowSlide } from "./Slideshow";

export const metadata: Metadata = { title: "OTC Audit Walkthrough | OTC Setup with Josie", robots: { index: false } };

// The walkthrough link sent to a client: their audit's slideshow, without
// signing in, once the report is complete. The link is the request's
// private id; screenshots come through short-lived links.
export default async function AuditSlidesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const notReady = (
    <main className="flex min-h-screen items-center justify-center bg-bg p-6 text-center text-sm text-ink-soft">
      This walkthrough isn&rsquo;t available yet. Please reply to your audit email and we&rsquo;ll help.
    </main>
  );
  if (!/^[0-9a-f-]{36}$/i.test(id)) return notReady;
  const db = createAdminClient();
  const { data: r } = await db.from("audit_requests").select("id, name, team_name, audit_date, delivered_at, fee, report_completed_at, report").eq("id", id).maybeSingle();
  if (!r || !r.report_completed_at) return notReady;
  const { data: rows } = await db.from("audit_slides").select("*").eq("audit_id", id).order("position").order("file_name");
  const paths = (rows ?? []).map((s) => s.image_path);
  const { data: signed } = paths.length ? await db.storage.from(SLIDES_BUCKET).createSignedUrls(paths, 60 * 60 * 12) : { data: [] };
  const urlFor = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));
  const checklist = await loadAuditChecklist();
  const entries = reportEntries(cleanReport(r.report).checklist, checklist);
  const slides: ShowSlide[] = (rows ?? []).map((s) => ({
    id: s.id,
    title: s.title,
    tasks: s.items.filter((k) => entries[k]).map((k) => entries[k]),
    notes: s.notes,
    url: urlFor.get(s.image_path) ?? null,
  }));

  return (
    <Slideshow
      name={r.name}
      team={r.team_name}
      auditDate={r.audit_date ? formatYmd(r.audit_date) : null}
      deliveredDate={r.delivered_at ? formatYmd(easternYmd(r.delivered_at)) : null}
      auditId={id}
      fee={r.fee}
      slides={slides}
    />
  );
}

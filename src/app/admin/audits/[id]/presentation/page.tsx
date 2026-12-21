import { notFound } from "next/navigation";
import { cleanReport } from "@/lib/auditReport";
import { easternYmd, formatYmd } from "@/lib/audits";
import { slideOptions, SLIDES_BUCKET } from "@/lib/auditSlides";
import { reportEntries } from "@/lib/auditReportPdf";
import { loadAuditChecklist } from "@/lib/auditChecklistServer";
import { siteOrigin } from "@/lib/site-origin";
import { requireStaff } from "../../staff";
import { PresentationEditor, type EditorSlide } from "./PresentationEditor";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { title: "Presentation" };
  const supabase = await requireStaff();
  const { data: r } = await supabase.from("audit_requests").select("name, team_name").eq("id", id).maybeSingle();
  return { title: r ? `Presentation - ${r.name} (${r.team_name})` : "Presentation" };
}

// Builds an audit's presentation: upload the numbered screenshots, then give
// each slide a title and the report items (one, or a whole section) it
// covers.
export default async function PresentationPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ slide?: string }>;
}) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await requireStaff();
  const { data: r } = await supabase.from("audit_requests").select("*").eq("id", id).maybeSingle();
  if (!r) notFound();
  const { data: rows } = await supabase.from("audit_slides").select("*").eq("audit_id", id).order("position").order("file_name");
  const paths = (rows ?? []).map((s) => s.image_path);
  const { data: signed } = paths.length
    ? await supabase.storage.from(SLIDES_BUCKET).createSignedUrls(paths, 60 * 60 * 6)
    : { data: [] };
  const urlFor = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));
  const slides: EditorSlide[] = (rows ?? []).map((s) => ({
    id: s.id,
    position: Number(s.position),
    file_name: s.file_name,
    title: s.title,
    items: s.items,
    hidden_items: s.hidden_items,
    notes: s.notes,
    url: urlFor.get(s.image_path) ?? null,
  }));
  const { slide } = await searchParams;
  const checklist = await loadAuditChecklist();
  const entries = reportEntries(cleanReport(r.report).checklist, checklist);
  const origin = await siteOrigin();

  return (
    <PresentationEditor
      auditId={r.id}
      name={r.name}
      team={r.team_name}
      auditDate={r.audit_date ? formatYmd(r.audit_date) : null}
      initialDelivered={r.delivered_at ? easternYmd(r.delivered_at) : null}
      fee={r.fee}
      initialSlides={slides}
      groups={slideOptions(entries, checklist)}
      entries={entries}
      clientUrl={`${origin}/audit/slides/${r.id}`}
      walkthroughSet={r.video_link === `${origin}/audit/slides/${r.id}`}
      complete={Boolean(r.report_completed_at)}
      initialSelected={slide ?? "cover"}
    />
  );
}

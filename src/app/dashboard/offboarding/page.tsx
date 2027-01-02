import { redirect } from "next/navigation";

// Offboarding is Setups > Deliverables (and Feedback) now, and each
// client's page.
export default async function OffboardingPage({ searchParams }: { searchParams: Promise<{ view?: string; client?: string }> }) {
  const sp = await searchParams;
  const q = new URLSearchParams({ view: sp.view === "feedback" ? "feedback" : "deliverables" });
  if (sp.client) q.set("client", sp.client);
  redirect(`/dashboard/setups?${q}`);
}

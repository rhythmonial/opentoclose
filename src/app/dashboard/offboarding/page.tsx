import type { Metadata } from "next";
import { requireStaffPage } from "@/lib/staff";
import { FeedbackSection } from "./FeedbackSection";
import { OffboardingSection } from "./OffboardingSection";

export const metadata: Metadata = { title: "Offboarding | OTC Setup with Josie" };

// Clients > Offboarding: each client's deliverable with its offboarding
// checklist (one opens from the address, ?client=), then client feedback.
export default async function OffboardingPage({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  await requireStaffPage();
  const sp = await searchParams;
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <h1 className="font-display text-2xl font-bold text-navy">Offboarding</h1>
      <OffboardingSection openId={sp.client} />
      <details id="feedback" className="mt-10 scroll-mt-24 rounded-xl border border-border bg-surface p-4">
        <summary className="cursor-pointer font-display text-base font-bold text-ink">Client feedback</summary>
        <FeedbackSection />
      </details>
    </main>
  );
}

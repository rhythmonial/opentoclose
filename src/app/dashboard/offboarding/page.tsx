import type { Metadata } from "next";
import Link from "next/link";
import { requireStaffPage } from "@/lib/staff";
import { FeedbackSection } from "./FeedbackSection";
import { OffboardingSection } from "./OffboardingSection";

export const metadata: Metadata = { title: "Offboarding | OTC Setup with Josie" };

const VIEWS = [
  ["deliverables", "Deliverables"],
  ["feedback", "Feedback"],
] as const;

// Clients > Offboarding: Deliverables (each client's deliverable with its
// offboarding checklist; an open one is ?client=) and Feedback. The tab is
// in the address (?view=).
export default async function OffboardingPage({ searchParams }: { searchParams: Promise<{ view?: string; client?: string }> }) {
  await requireStaffPage();
  const sp = await searchParams;
  const view = sp.view === "feedback" ? "feedback" : "deliverables";
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <h1 className="font-display text-2xl font-bold text-navy">Offboarding</h1>
      <nav className="mt-6 flex gap-6 border-b border-border">
        {VIEWS.map(([key, label]) => (
          <Link
            key={key}
            href={`/dashboard/offboarding?view=${key}`}
            className={`border-b-2 px-1 pb-2 text-sm font-semibold ${
              view === key ? "border-accent text-accent" : "border-transparent text-ink-soft hover:text-ink"
            }`}
          >
            {label}
          </Link>
        ))}
      </nav>
      {view === "deliverables" ? <OffboardingSection openId={sp.client} /> : <FeedbackSection />}
    </main>
  );
}

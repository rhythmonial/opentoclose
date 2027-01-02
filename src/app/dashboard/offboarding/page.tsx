import type { Metadata } from "next";
import Link from "next/link";
import { requireStaffPage } from "@/lib/staff";
import { DeliverablesSection } from "./DeliverablesSection";
import { FeedbackSection } from "./FeedbackSection";
import { OffboardingSection } from "./OffboardingSection";

export const metadata: Metadata = { title: "Offboarding | OTC Setup with Josie" };

const VIEWS = [
  ["deliverables", "Deliverables"],
  ["feedback", "Feedback"],
  ["offboarding", "Offboarding"],
] as const;

// Clients > Offboarding: what's owed to clients (deliverables), their
// feedback, and the offboarding checklist, one tab each (?view=).
export default async function OffboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; client?: string; status?: string }>;
}) {
  await requireStaffPage();
  const sp = await searchParams;
  const view = VIEWS.some(([k]) => k === sp.view) ? sp.view : "deliverables";
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <h1 className="font-display text-2xl font-bold text-navy">Offboarding</h1>
      <nav className="mt-4 flex gap-6 border-b border-border">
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
      <div className="mt-2">
        {view === "deliverables" && <DeliverablesSection sp={sp} />}
        {view === "feedback" && <FeedbackSection />}
        {view === "offboarding" && <OffboardingSection />}
      </div>
    </main>
  );
}

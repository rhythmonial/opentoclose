import type { Metadata } from "next";
import { MarketingFooter } from "@/components/MarketingFooter";
import { AUDIT_TEXT_NUMBER } from "@/lib/audits";
import { AuditLogo } from "../../AuditLogo";

export const metadata: Metadata = { title: "Thank you | OTC Setup with Josie", robots: { index: false } };

// After paying for setup hours from an audit's report or presentation (or
// when the checkout couldn't open).
export default async function UpsellThanksPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="flex flex-1 flex-col bg-bg">
      <div className="mx-auto w-full max-w-2xl px-4 py-12">
        <AuditLogo className="mb-6" />
        {error ? (
          <div className="rounded-xl border border-border bg-surface p-6 text-center">
            <h1 className="font-display text-2xl font-bold text-navy">Payment couldn&rsquo;t open</h1>
            <p className="mt-2 text-sm text-ink-soft">
              Something went wrong opening checkout. Please reply to your audit email or text {AUDIT_TEXT_NUMBER} and we&rsquo;ll send you a link.
            </p>
          </div>
        ) : (
          <div className="rounded-xl border border-success/30 bg-success-soft p-6 text-center">
            <h1 className="font-display text-2xl font-bold text-success">You&rsquo;re all set!</h1>
            <p className="mt-2 text-sm text-ink-soft">
              Thank you! Your payment went through, and your audit fee was credited. I&rsquo;ll be in touch within one business day to get your
              updates scheduled.
            </p>
          </div>
        )}
      </div>
      <MarketingFooter />
    </main>
  );
}

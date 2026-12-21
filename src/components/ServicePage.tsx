import Link from "next/link";
import { MarketingFooter } from "@/components/MarketingFooter";
import { AuditLogo } from "@/app/audit/AuditLogo";

// A page about one service, in the look of the audit page: the navy header
// with the pitch, a card with what's included and the terms, and a button.
export function ServicePage({
  eyebrow,
  title,
  intro,
  checks,
  terms,
  note,
  cta,
}: {
  eyebrow: string;
  title: string;
  intro: string[];
  checks: [string, string][];
  terms: [string, string][];
  note?: string;
  cta: { href: string; label: string };
}) {
  return (
    <main className="flex flex-1 flex-col bg-bg">
      <section className="bg-navy text-white">
        <div className="mx-auto max-w-3xl px-5 py-12 sm:px-6">
          <div className="text-center">
            <AuditLogo onDark className="mb-6" />
            <div className="font-caption text-xs font-semibold uppercase tracking-wide text-gold">{eyebrow}</div>
            <h1 className="mt-3 font-display text-3xl font-bold sm:text-4xl">{title}</h1>
            {intro.map((p) => (
              <p key={p} className="mx-auto mt-3 max-w-2xl text-sm text-white/80 sm:text-base">
                {p}
              </p>
            ))}
          </div>
          <div className="mx-auto mt-8 max-w-2xl rounded-xl bg-surface p-5 text-center shadow-sm">
            <h2 className="font-caption text-xs font-semibold uppercase tracking-wide text-navy">Service Outline</h2>
            <ul className="mt-3 flex flex-col gap-2.5 text-sm text-navy">
              {checks.map(([label, text]) => (
                <li key={label}>
                  <span aria-hidden className="mr-1.5 text-gold">
                    &#10003;
                  </span>
                  <span className="font-semibold">{label}:</span> {text}
                </li>
              ))}
            </ul>
            <dl className="mt-5 flex flex-col gap-2 border-t border-border-soft pt-4 text-sm text-navy">
              {terms.map(([label, text]) => (
                <div key={label}>
                  <dt className="inline font-semibold">{label}:</dt> <dd className="inline">{text}</dd>
                </div>
              ))}
            </dl>
          </div>
          {note && <p className="mx-auto mt-5 max-w-2xl text-center text-sm font-semibold text-gold">{note}</p>}
          <div className="mt-6 text-center">
            <Link href={cta.href} className="inline-block rounded-lg bg-gold px-8 py-2.5 text-sm font-semibold text-navy">
              {cta.label}
            </Link>
          </div>
        </div>
      </section>
      <MarketingFooter />
    </main>
  );
}

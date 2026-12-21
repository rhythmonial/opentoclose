import { MarketingFooter } from "@/components/MarketingFooter";

// The layout for the Privacy Policy and Terms of Service pages.
export function LegalPage({
  title,
  updated,
  sections,
}: {
  title: string;
  updated: string;
  sections: { heading: string; body: React.ReactNode }[];
}) {
  return (
    <main className="flex flex-1 flex-col bg-bg">
      <section className="bg-navy text-white">
        <div className="mx-auto max-w-3xl px-5 py-12 sm:px-6">
          <h1 className="font-display text-3xl font-bold sm:text-4xl">{title}</h1>
          <p className="mt-2 text-sm text-white/75">Last updated {updated}</p>
        </div>
      </section>
      <section className="bg-surface">
        <div className="mx-auto flex max-w-3xl flex-col gap-7 px-5 py-12 text-[15px] leading-relaxed text-ink sm:px-6">
          {sections.map((s) => (
            <div key={s.heading}>
              <h2 className="font-display text-lg font-bold text-ink">{s.heading}</h2>
              <div className="mt-2 flex flex-col gap-3 text-ink-soft [&_a]:font-semibold [&_a]:text-accent [&_li]:ml-5 [&_li]:list-disc">
                {s.body}
              </div>
            </div>
          ))}
        </div>
      </section>
      <MarketingFooter />
    </main>
  );
}

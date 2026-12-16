// The slides of an audit's presentation, 16:9: the cover, a screenshot
// slide (title, tasks and instructions in a column down the left, the
// screenshot on the right, the brand top right) and the closing slide.
/* eslint-disable @next/next/no-img-element -- screenshots come from short-lived storage links */
import { UPSELL_BUNDLE, UPSELL_HOURLY_RATE } from "@/lib/audits";

const FRAME = "relative flex aspect-video w-full flex-col overflow-hidden rounded-xl shadow-sm ring-1 ring-black/5";

export function CoverSlide({
  name,
  team,
  auditDate,
  deliveredDate = null,
}: {
  name: string;
  team: string;
  auditDate: string | null;
  deliveredDate?: string | null;
}) {
  return (
    <div className={`${FRAME} items-center justify-center bg-navy text-center text-white`}>
      <img src="/brand/logo-mark-dark.png" alt="" className="mb-[3%] h-[14%] w-auto" />
      <div className="font-caption text-[1.6cqw] font-semibold uppercase tracking-wide text-gold">OTC Audit Walkthrough</div>
      <div className="mt-[1.5%] font-display text-[4.2cqw] font-bold leading-tight">{team || name}</div>
      {team && <div className="mt-[1%] text-[2cqw] text-white/80">Prepared for {name}</div>}
      {auditDate && <div className="mt-[3%] text-[1.5cqw] text-white/60">Audit date: {auditDate}</div>}
      {deliveredDate && <div className="mt-[0.6%] text-[1.5cqw] text-white/60">Delivery date: {deliveredDate}</div>}
      <div className="absolute bottom-[5%] text-[1.3cqw] text-white/60">OTC Setup with Josie</div>
    </div>
  );
}

export function ScreenshotSlide({
  number,
  title,
  tasks,
  notes,
  imageUrl,
}: {
  number?: number;
  title: string;
  tasks: { label: string; text: string }[];
  notes: string;
  imageUrl: string | null;
}) {
  return (
    <div className={`${FRAME} flex-row bg-white`}>
      {/* The text: a column down the left. */}
      <div className="flex w-[34%] shrink-0 flex-col gap-[0.9cqw] overflow-hidden py-[4%] pl-[3.5%] pr-[2%]">
        <h2 className="font-display text-[2.3cqw] font-bold leading-tight text-navy">{title || "Untitled slide"}</h2>
        {tasks.length > 0 && (
          <ul className="flex flex-col gap-[0.8cqw] text-ink">
            {tasks.map((t) => (
              <li key={t.label} className="flex items-start gap-[0.7cqw]">
                <span aria-hidden className="mt-[0.3cqw] inline-block h-[1.1cqw] w-[1.1cqw] shrink-0 rounded-[0.2cqw] border-[0.15cqw] border-navy" />
                <span className="min-w-0">
                  <span className="block text-[1.3cqw] font-semibold leading-snug">{t.label}</span>
                  {t.text && <span className="block whitespace-pre-line text-[1.05cqw] leading-snug text-ink-soft">{t.text}</span>}
                </span>
              </li>
            ))}
          </ul>
        )}
        {notes.trim() && <p className="whitespace-pre-line text-[1.1cqw] leading-snug text-ink-soft">{notes}</p>}
      </div>
      {/* The screenshot: right side, centered top to bottom, with the brand
          above it on the right. */}
      <div className="relative flex min-w-0 flex-1 items-center justify-end py-[7%] pr-[3%]">
        <div className="absolute right-[3%] top-[3%] flex items-center gap-[0.7cqw]">
          <img src="/brand/logo-mark.png" alt="" className="h-[2.4cqw] w-auto" />
          <span className="font-display text-[1.3cqw] font-bold text-navy">OTC Setup with Josie</span>
        </div>
        {/* The page number, bottom right. */}
        {number !== undefined && (
          <span className="absolute bottom-[3%] right-[3%] font-caption text-[1.2cqw] font-semibold tabular-nums text-ink-faint">{number}</span>
        )}
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={title}
            className="max-h-full max-w-full rounded-[0.6cqw] object-contain shadow-[0_0_0_1px_rgba(0,0,0,0.08),0_0.4cqw_1.2cqw_rgba(0,0,0,0.08)]"
          />
        ) : (
          <div className="text-[1.4cqw] text-ink-faint">Screenshot unavailable</div>
        )}
      </div>
    </div>
  );
}

// The price boxes open checkout for this audit (with the audit fee credited).
export function ClosingSlide({ fee, auditId }: { fee: number; auditId: string }) {
  return (
    <div className={`${FRAME} items-center justify-center bg-navy px-[10%] text-center text-white`}>
      <div className="font-caption text-[1.6cqw] font-semibold uppercase tracking-wide text-gold">What&rsquo;s next</div>
      <div className="mt-[1.5%] font-display text-[3.8cqw] font-bold leading-tight">Want us to make these updates?</div>
      <div className="mt-[3%] grid w-full grid-cols-2 gap-[2.5%]">
        {[
          { plan: "hourly", price: `$${UPSELL_HOURLY_RATE}`, unit: "per hour", note: "Pay as you go for the updates you'd like done." },
          { plan: "bundle", price: `$${UPSELL_BUNDLE.price}`, unit: `for ${UPSELL_BUNDLE.hours} hours`, note: "The 10-hour bundle, about $100/hour." },
        ].map((o) => (
          <a
            key={o.unit}
            href={`/audit/upsell/${auditId}?plan=${o.plan}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex flex-col items-center rounded-[1cqw] border-[0.3cqw] border-gold bg-white p-[4%] text-center transition hover:-translate-y-0.5 hover:shadow-lg"
          >
            <div className="font-display text-[3cqw] font-bold leading-tight text-navy">{o.price}</div>
            <div className="text-[1.4cqw] font-semibold text-accent">{o.unit}</div>
            <div className="mt-[3%] text-[1.35cqw] leading-snug text-ink-soft">{o.note}</div>
          </a>
        ))}
      </div>
      <p className="mt-[3%] text-[1.6cqw] leading-snug text-white/85">Your ${fee} audit fee is credited toward either one.</p>
      <p className="mt-[1.5%] text-[1.8cqw] leading-snug text-white/85">Click a box to get started.</p>
      <div className="absolute bottom-[5%] text-[1.3cqw] text-gold">Thank you! &middot; Josie Cruz &middot; OTC Setup with Josie</div>
    </div>
  );
}

// Wraps a slide so its text sizes (cqw) follow the slide's width.
export function SlideBox({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`w-full [container-type:inline-size] ${className}`}>{children}</div>;
}

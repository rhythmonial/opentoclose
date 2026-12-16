// The slides of an audit's presentation, 16:9: the cover, a screenshot
// slide (title, tasks and instructions on top, the screenshot centered
// along the bottom) and the closing slide.
/* eslint-disable @next/next/no-img-element -- screenshots come from short-lived storage links */
import { AUDIT_TEXT_NUMBER, UPSELL_HOURLY_RATE } from "@/lib/audits";

const FRAME = "relative flex aspect-video w-full flex-col overflow-hidden rounded-xl shadow-sm ring-1 ring-black/5";

export function CoverSlide({ name, team, auditDate }: { name: string; team: string; auditDate: string | null }) {
  return (
    <div className={`${FRAME} items-center justify-center bg-navy text-center text-white`}>
      <img src="/brand/logo-mark-dark.png" alt="" className="mb-[3%] h-[14%] w-auto" />
      <div className="font-caption text-[1.6cqw] font-semibold uppercase tracking-wide text-gold">OTC Audit Walkthrough</div>
      <div className="mt-[1.5%] font-display text-[4.2cqw] font-bold leading-tight">{team || name}</div>
      {team && <div className="mt-[1%] text-[2cqw] text-white/80">Prepared for {name}</div>}
      {auditDate && <div className="mt-[3%] text-[1.5cqw] text-white/60">Audit date: {auditDate}</div>}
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
    <div className={`${FRAME} bg-white`}>
      <div className="flex shrink-0 flex-col gap-[0.8cqw] px-[4%] pt-[3%]">
        <div className="flex items-baseline gap-[1.2cqw]">
          {number !== undefined && <span className="font-caption text-[1.5cqw] font-bold text-gold">{number}</span>}
          <h2 className="font-display text-[2.6cqw] font-bold leading-tight text-navy">{title || "Untitled slide"}</h2>
        </div>
        {tasks.length > 0 && (
          <ul className="flex flex-col gap-[0.6cqw] text-ink">
            {tasks.map((t) => (
              <li key={t.label} className="flex items-start gap-[0.8cqw]">
                <span aria-hidden className="mt-[0.35cqw] inline-block h-[1.2cqw] w-[1.2cqw] shrink-0 rounded-[0.2cqw] border-[0.15cqw] border-navy" />
                <span className="min-w-0">
                  <span className="block text-[1.45cqw] font-semibold leading-snug">{t.label}</span>
                  {t.text && <span className="block whitespace-pre-line text-[1.2cqw] leading-snug text-ink-soft">{t.text}</span>}
                </span>
              </li>
            ))}
          </ul>
        )}
        {notes.trim() && <p className="whitespace-pre-line text-[1.3cqw] text-ink-soft">{notes}</p>}
      </div>
      {/* The screenshot fills what's left, centered along the bottom. */}
      <div className="flex min-h-0 flex-1 items-end justify-center px-[4%] pt-[1.5%]">
        {imageUrl ? (
          <img src={imageUrl} alt={title} className="max-h-full max-w-full rounded-t-[0.6cqw] object-contain object-bottom shadow-[0_0_0_1px_rgba(0,0,0,0.08)]" />
        ) : (
          <div className="mb-[3%] text-[1.4cqw] text-ink-faint">Screenshot unavailable</div>
        )}
      </div>
    </div>
  );
}

export function ClosingSlide({ fee }: { fee: number }) {
  return (
    <div className={`${FRAME} items-center justify-center bg-navy px-[10%] text-center text-white`}>
      <div className="font-caption text-[1.6cqw] font-semibold uppercase tracking-wide text-gold">What&rsquo;s next</div>
      <div className="mt-[1.5%] font-display text-[3.8cqw] font-bold leading-tight">Want us to make these updates?</div>
      <p className="mt-[2.5%] text-[1.8cqw] leading-snug text-white/85">
        Implementation is ${UPSELL_HOURLY_RATE}/hour, and your ${fee} audit fee is credited toward it.
      </p>
      <p className="mt-[1.5%] text-[1.8cqw] leading-snug text-white/85">
        Reply to your report email or text {AUDIT_TEXT_NUMBER} to get started.
      </p>
      <div className="absolute bottom-[5%] text-[1.3cqw] text-white/60">Thank you! &middot; Josie Cruz &middot; OTC Setup with Josie</div>
    </div>
  );
}

// Wraps a slide so its text sizes (cqw) follow the slide's width.
export function SlideBox({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`w-full [container-type:inline-size] ${className}`}>{children}</div>;
}

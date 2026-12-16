"use client";

import { useEffect, useRef, useState } from "react";
import { ClosingSlide, CoverSlide, ScreenshotSlide, SlideBox } from "@/components/AuditSlide";

export type ShowSlide = { id: string; title: string; tasks: { label: string; text: string }[]; notes: string; url: string | null };

// The client's walkthrough: cover, each screenshot slide, closing. Arrow
// keys, the buttons or a swipe move between slides; the slide number is in
// the address so a reload keeps the place.
export function Slideshow({
  name,
  team,
  auditDate,
  deliveredDate,
  auditId,
  fee,
  slides,
}: {
  name: string;
  team: string;
  auditDate: string | null;
  deliveredDate: string | null;
  auditId: string;
  fee: number;
  slides: ShowSlide[];
}) {
  const total = slides.length + 2;
  const [i, setI] = useState(0);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const n = Number(new URLSearchParams(window.location.search).get("s"));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the place from the address once
    if (n >= 1 && n <= total) setI(n - 1);
  }, [total]);

  const go = (next: number) => {
    const n = Math.max(0, Math.min(total - 1, next));
    setI(n);
    const url = new URL(window.location.href);
    if (n === 0) url.searchParams.delete("s");
    else url.searchParams.set("s", String(n + 1));
    window.history.replaceState(null, "", url);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === "PageDown" || e.key === " ") go(i + 1);
      if (e.key === "ArrowLeft" || e.key === "PageUp") go(i - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i]);

  // Swipe on phones.
  const touch = useRef<number | null>(null);

  const slide =
    i === 0 ? (
      <CoverSlide name={name} team={team} auditDate={auditDate} deliveredDate={deliveredDate} />
    ) : i === total - 1 ? (
      <ClosingSlide fee={fee} auditId={auditId} />
    ) : (
      <ScreenshotSlide
        number={i}
        title={slides[i - 1].title}
        tasks={slides[i - 1].tasks}
        notes={slides[i - 1].notes}
        imageUrl={slides[i - 1].url}
      />
    );

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-ink/95 p-3 sm:p-6">
      <div
        ref={box}
        className="w-full max-w-[min(100%,calc((100vh-7rem)*16/9))]"
        onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (touch.current === null) return;
          const dx = e.changedTouches[0].clientX - touch.current;
          if (Math.abs(dx) > 50) go(dx < 0 ? i + 1 : i - 1);
          touch.current = null;
        }}
      >
        <SlideBox>{slide}</SlideBox>
      </div>
      <div className="flex items-center gap-3 text-sm text-white/80">
        <button
          type="button"
          onClick={() => go(i - 1)}
          disabled={i === 0}
          aria-label="Previous slide"
          className="rounded-lg bg-white/10 px-4 py-2 font-semibold hover:bg-white/20 disabled:opacity-30"
        >
          &larr; Back
        </button>
        <span className="min-w-[5rem] text-center tabular-nums">
          {i + 1} / {total}
        </span>
        <button
          type="button"
          onClick={() => go(i + 1)}
          disabled={i === total - 1}
          aria-label="Next slide"
          className="rounded-lg bg-white/10 px-4 py-2 font-semibold hover:bg-white/20 disabled:opacity-30"
        >
          Next &rarr;
        </button>
        <button
          type="button"
          onClick={() => (document.fullscreenElement ? document.exitFullscreen() : box.current?.parentElement?.requestFullscreen())}
          className="hidden rounded-lg bg-white/10 px-3 py-2 hover:bg-white/20 sm:block"
          aria-label="Full screen"
          title="Full screen"
        >
          &#x26F6;
        </button>
      </div>
    </main>
  );
}

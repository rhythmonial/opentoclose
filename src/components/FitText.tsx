"use client";

import { useLayoutEffect, useRef } from "react";

// One line of text that shrinks its font (down to `min` px) until it fits
// its box, and grows back up to `max` px when there's room.
export function FitText({ text, max = 28, min = 14, className = "" }: { text: string; max?: number; min?: number; className?: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      let size = max;
      el.style.fontSize = `${size}px`;
      while (size > min && el.scrollWidth > el.clientWidth) {
        size -= 1;
        el.style.fontSize = `${size}px`;
      }
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el.parentElement ?? el);
    return () => ro.disconnect();
  }, [text, max, min]);
  return (
    <h1 ref={ref} className={`min-w-0 flex-1 overflow-hidden whitespace-nowrap ${className}`} style={{ fontSize: max }}>
      {text}
    </h1>
  );
}

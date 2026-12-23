"use client";

// A step builder pillar: closed when the page loads, and opening it opens
// every section in it (the arrow by its name closes them again). Its open
// state isn't kept in the address or reset by saving a change.
export function PillarDetails({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <details
      data-group="pillar"
      className={className}
      onToggle={(e) => {
        const pillar = e.currentTarget;
        if (e.target !== pillar || !pillar.open) return;
        pillar.querySelectorAll<HTMLDetailsElement>('details[data-group="section"]').forEach((d) => {
          d.open = true;
        });
      }}
    >
      {children}
    </details>
  );
}

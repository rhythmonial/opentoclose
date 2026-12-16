"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { setUrlParam } from "@/lib/urlState";
import { SLIDES_BUCKET, type ReportEntry, type SlideOptionGroup } from "@/lib/auditSlides";
import { ClosingSlide, CoverSlide, ScreenshotSlide, SlideBox } from "@/components/AuditSlide";
import { CopyIcon } from "@/components/CopyButton";
import { ConfirmDeleteButton } from "@/components/ConfirmDeleteButton";
import { addSlides, deleteSlide, setDeliveredDate, setWalkthroughLink, updateSlide } from "./actions";
import { formatYmd } from "@/lib/audits";

export type EditorSlide = {
  id: string;
  position: number;
  file_name: string;
  title: string;
  items: string[];
  // Taken off the slide: shaded in the builder, not on the slide, and not
  // back in the list to assign.
  hidden_items: string[];
  notes: string;
  url: string | null;
};

const INPUT = "w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm text-ink outline-none focus:border-accent";

// The presentation builder: slides down the left (cover, screenshots in file
// number order, closing), the chosen slide in the middle with its title,
// tasks and instructions, and the report's items on the right to assign.
// An item used on a slide leaves the list.
export function PresentationEditor({
  auditId,
  name,
  team,
  auditDate,
  initialDelivered,
  fee,
  initialSlides,
  groups,
  entries,
  clientUrl,
  walkthroughSet,
  complete,
  initialSelected,
}: {
  auditId: string;
  name: string;
  team: string;
  auditDate: string | null;
  // The delivery date (YYYY-MM-DD), the same as the audit page's.
  initialDelivered: string | null;
  fee: number;
  initialSlides: EditorSlide[];
  groups: SlideOptionGroup[];
  entries: Record<string, ReportEntry>;
  clientUrl: string;
  walkthroughSet: boolean;
  complete: boolean;
  initialSelected: string;
}) {
  const [slides, setSlides] = useState(initialSlides);
  const [selected, setSelected] = useState(initialSelected);
  const [uploading, setUploading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isWalkthrough, setIsWalkthrough] = useState(walkthroughSet);
  const [delivered, setDelivered] = useState(initialDelivered);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  async function saveDelivered(ymd: string | null) {
    const before = delivered;
    setDelivered(ymd);
    const res = await setDeliveredDate(auditId, ymd);
    if (!res.ok) {
      setDelivered(before);
      setError(res.error ?? "Couldn't save the delivery date.");
    }
  }
  const fileInput = useRef<HTMLInputElement>(null);

  const ordered = useMemo(
    () => [...slides].sort((a, b) => a.position - b.position || a.file_name.localeCompare(b.file_name, "en", { numeric: true })),
    [slides],
  );
  const used = useMemo(() => new Set(slides.flatMap((s) => [...s.items, ...s.hidden_items])), [slides]);
  const current = ordered.find((s) => s.id === selected) ?? null;
  const select = (id: string) => {
    setSelected(id);
    setUrlParam("slide", id === "cover" ? "" : id);
  };

  // Saves a slide's change a moment after the last keystroke.
  const timers = useRef(new Map<string, number>());
  function change(id: string, patch: Partial<Pick<EditorSlide, "title" | "items" | "hidden_items" | "notes">>, now = false) {
    setSlides((all) => all.map((s) => (s.id === id ? { ...s, ...patch } : s)));
    const run = async () => {
      timers.current.delete(id);
      const res = await updateSlide(id, patch);
      if (!res.ok) setError(res.error ?? "Couldn't save.");
    };
    window.clearTimeout(timers.current.get(id));
    if (now) void run();
    else timers.current.set(id, window.setTimeout(run, 600));
  }

  async function upload(files: FileList | null) {
    if (!files || files.length === 0) return;
    setError(null);
    const supabase = createClient();
    const done: { file_name: string; image_path: string }[] = [];
    const list = [...files].filter((f) => f.type.startsWith("image/"));
    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      setUploading(`Uploading ${i + 1} of ${list.length}…`);
      const ext = (f.name.split(".").pop() ?? "png").toLowerCase().replace(/[^a-z0-9]/g, "") || "png";
      const path = `${auditId}/${crypto.randomUUID()}.${ext}`;
      const { error: upErr } = await supabase.storage.from(SLIDES_BUCKET).upload(path, f, { contentType: f.type });
      if (upErr) {
        setError(`${f.name}: ${upErr.message}`);
        continue;
      }
      done.push({ file_name: f.name, image_path: path });
    }
    if (done.length) {
      setUploading("Adding slides…");
      const res = await addSlides(auditId, done);
      if (!res.ok || !res.slides) setError(res.error ?? "Couldn't add the slides.");
      else {
        // Show each new screenshot from the file just chosen.
        const local = new Map(list.map((f) => [f.name, URL.createObjectURL(f)]));
        const added = res.slides.map((s) => ({
          id: s.id,
          position: Number(s.position),
          file_name: s.file_name,
          title: "",
          items: [],
          hidden_items: [],
          notes: "",
          url: local.get(s.file_name) ?? null,
        }));
        setSlides((all) => [...all, ...added]);
        const first = [...added].sort((a, b) => a.position - b.position)[0];
        if (first) select(first.id);
      }
    }
    setUploading(null);
    if (fileInput.current) fileInput.current.value = "";
  }

  // Adds report items to the chosen slide (an item, or a whole section).
  // A slide with no title yet takes the name of the section they're in.
  function assign(keys: string[], title: string) {
    if (!current) return;
    const items = [...current.items, ...keys.filter((k) => !current.items.includes(k))];
    const hidden_items = current.hidden_items.filter((k) => !keys.includes(k));
    change(current.id, current.title.trim() ? { items, hidden_items } : { items, hidden_items, title }, true);
  }

  async function remove(id: string) {
    const res = await deleteSlide(id);
    if (!res.ok) return setError(res.error ?? "Couldn't delete it.");
    const i = ordered.findIndex((s) => s.id === id);
    setSlides((all) => all.filter((s) => s.id !== id));
    const nextId = ordered[i + 1]?.id ?? ordered[i - 1]?.id ?? "cover";
    select(nextId);
  }

  // Arrow keys move between slides (when not typing).
  useEffect(() => {
    const ids = ["cover", ...ordered.map((s) => s.id), "closing"];
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [contenteditable]")) return;
      const i = ids.indexOf(selected);
      if (e.key === "ArrowDown" || e.key === "ArrowRight") select(ids[Math.min(ids.length - 1, i + 1)]);
      if (e.key === "ArrowUp" || e.key === "ArrowLeft") select(ids[Math.max(0, i - 1)]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ordered, selected]);

  const remaining = groups
    .map((g) => ({ ...g, items: g.items.filter((it) => !used.has(it.key)) }))
    .filter((g) => g.items.length > 0);
  const assignedCount = groups.reduce((n, g) => n + g.items.filter((it) => used.has(it.key)).length, 0);
  const totalCount = groups.reduce((n, g) => n + g.items.length, 0);

  return (
    <main className="flex min-h-screen flex-col bg-bg">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-3 border-b border-border bg-surface px-4 py-3">
        <div className="min-w-0">
          <div className="font-caption text-[11px] font-semibold uppercase tracking-wide text-ink-faint">Presentation</div>
          <div className="truncate font-display text-lg font-bold text-navy">
            {team} <span className="font-normal text-ink-soft">&middot; {name}</span>
          </div>
        </div>
        <span className="text-xs text-ink-faint">
          {assignedCount} of {totalCount} report items on slides
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => void upload(e.target.files)}
          />
          <button
            type="button"
            disabled={Boolean(uploading)}
            onClick={() => fileInput.current?.click()}
            className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {uploading ?? "Upload screenshots"}
          </button>
          <a
            href={clientUrl}
            target="_blank"
            rel="noreferrer"
            className="rounded-lg border border-accent px-4 py-2 text-sm font-semibold text-accent"
            title={complete ? "Open the slideshow the client sees" : "Run Create Presentation from the report first, so the link works"}
          >
            Preview slideshow
          </a>
          <span className="flex items-center gap-1 rounded-lg border border-border px-2 py-1.5 text-xs text-ink-soft">
            <CopyIcon text={clientUrl} /> Client link
          </span>
          <button
            type="button"
            onClick={async () => {
              const res = await setWalkthroughLink(auditId);
              if (!res.ok) setError(res.error ?? "Couldn't save.");
              else setIsWalkthrough(true);
            }}
            className={`rounded-lg px-3 py-2 text-xs font-semibold ${isWalkthrough ? "bg-success-soft text-success" : "border border-border text-ink-soft hover:text-ink"}`}
            title="Put this slideshow's link in the audit's Presentation field (used in the Send Report email and the report)"
          >
            {isWalkthrough ? "✓ Presentation link" : "Use as presentation link"}
          </button>
        </div>
      </div>
      {error && (
        <div className="mx-4 mt-3 rounded-lg border border-danger/30 bg-danger/5 px-4 py-2 text-sm text-danger">
          {error}{" "}
          <button type="button" onClick={() => setError(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      <div className="grid flex-1 grid-cols-1 gap-4 p-4 lg:grid-cols-[13rem_minmax(0,1fr)_20rem]">
        {/* Slides */}
        <nav className="flex flex-col gap-2 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto">
          <SlideTab active={selected === "cover"} onClick={() => select("cover")} label="Cover" />
          {ordered.map((s, i) => (
            <SlideTab
              key={s.id}
              active={selected === s.id}
              onClick={() => select(s.id)}
              number={i + 1}
              label={s.title || s.file_name}
              faint={!s.title}
              thumb={s.url}
              count={s.items.length}
            />
          ))}
          {ordered.length === 0 && (
            <p className="rounded-lg border border-dashed border-border p-3 text-xs text-ink-faint">
              Upload your screenshots, numbered in report order (1.png, 2.png…).
            </p>
          )}
          <SlideTab active={selected === "closing"} onClick={() => select("closing")} label="Closing" />
        </nav>

        {/* The chosen slide */}
        <section className="flex min-w-0 flex-col gap-4">
          <SlideBox>
            {selected === "cover" ? (
              <CoverSlide name={name} team={team} auditDate={auditDate} deliveredDate={delivered ? formatYmd(delivered) : null} />
            ) : selected === "closing" ? (
              <ClosingSlide fee={fee} auditId={auditId} />
            ) : current ? (
              <ScreenshotSlide
                number={ordered.indexOf(current) + 1}
                title={current.title}
                tasks={current.items.map((k) => entries[k] ?? { label: k, text: "" })}
                notes={current.notes}
                imageUrl={current.url}
              />
            ) : (
              <div className="flex aspect-video items-center justify-center rounded-xl border border-dashed border-border text-sm text-ink-faint">
                Pick a slide
              </div>
            )}
          </SlideBox>

          {/* The cover's delivery date (the audit page's Delivery Date). */}
          {selected === "cover" && (
            <div className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-surface p-4">
              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-ink-soft">Delivery date</span>
                <input
                  type="date"
                  value={delivered ?? ""}
                  onChange={(e) => void saveDelivered(e.target.value || null)}
                  className={`${INPUT} w-auto`}
                />
              </label>
              {delivered ? (
                <button type="button" onClick={() => void saveDelivered(null)} className="pb-2 text-xs text-ink-faint underline">
                  Remove
                </button>
              ) : (
                <span className="pb-2 text-xs text-ink-faint">Not set. Add it from the list on the right, or pick a date.</span>
              )}
            </div>
          )}

          {current && (
            <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4">
              <div className="flex items-center gap-2 text-xs text-ink-faint">
                <span>{current.file_name}</span>
                <span className="ml-auto">
                  <ConfirmDeleteButton title="Delete this slide" size="sm" onConfirm={() => void remove(current.id)} />
                </span>
              </div>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-ink-soft">Title</span>
                <input value={current.title} onChange={(e) => change(current.id, { title: e.target.value })} className={INPUT} />
              </label>
              <div className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-ink-soft">Tasks (pick from the list on the right)</span>
                {current.items.length === 0 ? (
                  <p className="text-xs text-ink-faint">No tasks yet.</p>
                ) : (
                  <ul className="flex flex-col gap-1">
                    {current.items.map((k) => (
                      <li key={k} className="flex items-start gap-2 rounded-lg bg-bg px-3 py-1.5 text-sm">
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold text-ink">{entries[k]?.label ?? k}</span>
                          {entries[k]?.text && <span className="line-clamp-2 block text-xs text-ink-soft">{entries[k].text}</span>}
                        </span>
                        <button
                          type="button"
                          aria-label={`Take ${entries[k]?.label ?? k} off this slide`}
                          onClick={() =>
                            change(
                              current.id,
                              { items: current.items.filter((x) => x !== k), hidden_items: [...current.hidden_items, k] },
                              true,
                            )
                          }
                          className="text-ink-faint hover:text-danger"
                        >
                          &times;
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {/* Taken off this slide: shaded, click to put back. */}
                {current.hidden_items.length > 0 && (
                  <ul className="mt-1 flex flex-col gap-1">
                    {current.hidden_items.map((k) => (
                      <li key={k} className="flex items-start gap-2 rounded-lg border border-dashed border-border px-3 py-1.5 text-sm opacity-50 hover:opacity-80">
                        <button
                          type="button"
                          title="Put it back on this slide"
                          onClick={() =>
                            change(
                              current.id,
                              { items: [...current.items, k], hidden_items: current.hidden_items.filter((x) => x !== k) },
                              true,
                            )
                          }
                          className="min-w-0 flex-1 text-left"
                        >
                          <span className="block font-semibold text-ink line-through decoration-ink-faint">{entries[k]?.label ?? k}</span>
                          <span className="block text-xs text-ink-faint">Hidden on this slide. Click to show it again.</span>
                        </button>
                        <button
                          type="button"
                          title="Send it back to the list of items to assign"
                          onClick={() => change(current.id, { hidden_items: current.hidden_items.filter((x) => x !== k) }, true)}
                          className="shrink-0 text-xs text-ink-faint underline"
                        >
                          Back to list
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-ink-soft">Instructions (optional)</span>
                <textarea
                  value={current.notes}
                  onChange={(e) => change(current.id, { notes: e.target.value })}
                  rows={3}
                  placeholder="Where to click, what to look for…"
                  className={INPUT}
                />
              </label>
            </div>
          )}
        </section>

        {/* Report items to assign */}
        <aside className="flex flex-col gap-3 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto">
          <div className="flex items-center gap-2">
            <span className="min-w-0 flex-1 text-xs font-semibold text-ink-soft">
              {current ? "Click to add to this slide" : "Pick a screenshot slide to add report items"}
            </span>
            {/* On to the next slide. */}
            <button
              type="button"
              disabled={selected === "closing"}
              onClick={() => {
                const ids = ["cover", ...ordered.map((s) => s.id), "closing"];
                select(ids[Math.min(ids.length - 1, ids.indexOf(selected) + 1)]);
              }}
              className="shrink-0 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
            >
              Next &rarr;
            </button>
          </div>
          {/* The delivery date, first: today, added to the cover with a click. */}
          {!delivered && (
            <button
              type="button"
              onClick={() => {
                void saveDelivered(today);
                select("cover");
              }}
              title="Add today as the delivery date on the cover (change it below the slide)"
              className="flex flex-col rounded-xl border border-border bg-surface px-3 py-2 text-left hover:bg-accent-soft/40"
            >
              <span className="text-sm font-bold text-navy">Delivery date</span>
              <span className="text-xs text-ink-soft">{formatYmd(today)} &middot; click to add to the cover</span>
            </button>
          )}
          {remaining.length === 0 && <p className="text-xs text-ink-faint">Every report item is on a slide.</p>}
          {remaining.map((g) => (
            <div key={g.id} className="rounded-xl border border-border bg-surface">
              <button
                type="button"
                disabled={!current}
                onClick={() => assign(g.items.map((it) => it.key), g.title)}
                title="Add the whole section to this slide"
                className="flex w-full items-baseline justify-between gap-2 rounded-t-xl border-b border-border-soft px-3 py-2 text-left hover:bg-accent-soft/40 disabled:cursor-default disabled:hover:bg-transparent"
              >
                <span className="text-sm font-bold text-navy">{g.title}</span>
                <span className="shrink-0 text-[11px] text-ink-faint">{g.title === g.step ? "" : g.step}</span>
              </button>
              <ul className="flex flex-col py-1">
                {g.items.map((it) => (
                  <li key={it.key}>
                    <button
                      type="button"
                      disabled={!current}
                      onClick={() => assign([it.key], g.title)}
                      title={it.text}
                      className="w-full px-3 py-1.5 text-left text-sm text-ink hover:bg-accent-soft/40 disabled:cursor-default disabled:text-ink-soft disabled:hover:bg-transparent"
                    >
                      <span className="block font-semibold">{it.label}</span>
                      {it.text && <span className="line-clamp-2 block text-xs font-normal text-ink-soft">{it.text}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </aside>
      </div>
    </main>
  );
}

function SlideTab({
  active,
  onClick,
  label,
  number,
  faint = false,
  thumb,
  count,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  number?: number;
  faint?: boolean;
  thumb?: string | null;
  count?: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left ${active ? "border-accent bg-accent-soft/40" : "border-border bg-surface hover:border-accent/50"}`}
    >
      {number !== undefined && <span className="w-5 shrink-0 text-center text-xs font-bold text-gold">{number}</span>}
      {thumb ? (
        // eslint-disable-next-line @next/next/no-img-element -- short-lived storage link
        <img src={thumb} alt="" className="h-8 w-12 shrink-0 rounded object-cover" />
      ) : null}
      <span className={`min-w-0 flex-1 truncate text-xs ${faint ? "text-ink-faint" : "font-semibold text-ink"}`}>{label}</span>
      {count ? <span className="shrink-0 rounded-full bg-bg px-1.5 text-[10px] text-ink-faint">{count}</span> : null}
    </button>
  );
}

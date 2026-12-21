"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { AUDIT_CHECKLIST, CLIENT_TEXT_FIELDS, reportLabel, type AuditOverrides, type ChecklistItem } from "@/lib/auditChecklist";
import { UrlDetails } from "@/components/UrlDetails";
import { saveAuditOverride } from "./audit-actions";

const FACTS = new Set(["select", "multiselect", "number", "checklist"]);
const TYPE_LABELS: Record<string, string> = {
  text: "Text",
  textarea: "Notes",
  select: "Pick one",
  multiselect: "Pick any",
  checklist: "Checklist",
  number: "Number",
  check: "Checkbox",
  yesno: "Yes / No",
  toggle: "Toggle",
  duplicates: "Duplicates",
  prefixes: "Prefixes",
};
const fieldLabel = (f: (typeof CLIENT_TEXT_FIELDS)[number], type: string) =>
  f === "report"
    ? type === "duplicates" || type === "prefixes"
      ? "Client text (before the list)"
      : "Client description"
    : f === "reportYes"
      ? "Client text if yes"
      : f === "reportNo"
        ? "Client text if no"
        : f === "reportOn"
          ? "Client text if checked"
          : f === "reportOff"
            ? "Client text if not checked"
            : "Client text if none have a prefix";
const iconButton =
  "inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md align-middle disabled:opacity-50";

// Saves one edit; the original back when it's cleared or unchanged.
function useOverride(id: string, original: string, initial: string | undefined) {
  const [saved, setSaved] = useState(initial ?? original);
  const [status, setStatus] = useState<"" | "saving" | "error">("");
  const save = async (next: string) => {
    const clean = next.trim() === "" ? original : next;
    if (clean === saved) return clean;
    setStatus("saving");
    const r = await saveAuditOverride(id, clean === original ? "" : clean);
    if (r.ok) {
      setSaved(clean);
      setStatus("");
    } else setStatus("error");
    return clean;
  };
  return { saved, status, save, edited: saved !== original };
}

// A name with a pencil, like the lesson builder's: the pencil swaps it for
// a box with save and cancel. Sits inside a <summary>, so clicks and keys
// don't open or close it.
function AuditRename({ id, original, initial }: { id: string; original: string; initial: string | undefined }) {
  const { saved, status, save, edited } = useOverride(id, original, initial);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(saved);
  const commit = () => {
    setEditing(false);
    void save(draft);
  };
  if (editing) {
    return (
      <span
        className="inline-flex items-center gap-1 align-middle"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        onKeyUp={(e) => {
          e.stopPropagation();
          if (e.key === " ") e.preventDefault();
        }}
      >
        <input
          autoFocus
          value={draft}
          aria-label={`New name for ${saved}`}
          onChange={(e) => setDraft(e.target.value)}
          onFocus={(e) => e.target.select()}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter") {
              e.preventDefault();
              commit();
            } else if (e.key === "Escape") {
              e.preventDefault();
              setEditing(false);
            }
          }}
          size={Math.max(draft.length, 8)}
          className="max-w-full rounded-md border border-accent bg-surface px-2 py-0.5 font-[inherit] text-[length:inherit] normal-case tracking-normal text-ink outline-none"
        />
        <button type="button" title="Save" aria-label="Save name" onClick={commit} className={`${iconButton} text-success hover:bg-success-soft`}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20 6 9 17l-5-5" />
          </svg>
        </button>
        <button type="button" title="Cancel" aria-label="Cancel rename" onClick={() => setEditing(false)} className={`${iconButton} text-danger hover:bg-danger/10`}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      </span>
    );
  }
  return (
    <>
      {saved}
      <button
        type="button"
        title="Rename"
        aria-label={`Rename ${saved}`}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setDraft(saved);
          setEditing(true);
        }}
        className={`ml-1.5 ${iconButton} text-ink-faint hover:bg-surface hover:text-ink`}
      >
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M12 20h9" />
          <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
        </svg>
      </button>
      {edited && (
        <span
          title={`Originally "${original}". Click to go back to it.`}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            void save(original);
          }}
          className="ml-1 cursor-pointer rounded-full bg-accent-soft px-1.5 py-px align-middle font-sans text-[10px] font-semibold normal-case tracking-normal text-accent"
        >
          Edited &middot; Reset
        </span>
      )}
      {status === "error" && <span className="ml-1 align-middle text-[10px] font-normal normal-case text-danger">Couldn&rsquo;t save</span>}
    </>
  );
}

// A box for the client's wording that grows to fit its text (no scrollbar
// or drag handle). Saves when you leave it; empty goes back to the original.
function ClientText({ id, original, initial, label }: { id: string; original: string; initial: string | undefined; label: string }) {
  const { saved, status, save, edited } = useOverride(id, original, initial);
  const [value, setValue] = useState(saved);
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      if (!el.offsetWidth) return;
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight + 2}px`;
    };
    fit();
    // Inside closed rows it has no size yet: fit it once it's shown (or
    // when the page width changes).
    let width = el.offsetWidth;
    const ro = new ResizeObserver(() => {
      if (el.offsetWidth === width) return;
      width = el.offsetWidth;
      fit();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [value]);
  return (
    <label className="flex flex-col gap-1">
      <span className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-ink-faint">
        {label}
        {edited && <span className="rounded-full bg-accent-soft px-1.5 py-px normal-case tracking-normal text-accent">Edited</span>}
        {edited && (
          <button type="button" onClick={async () => setValue(await save(original))} className="normal-case tracking-normal text-accent hover:underline">
            Reset
          </button>
        )}
        {status === "saving" && <span className="normal-case tracking-normal">Saving...</span>}
        {status === "error" && <span className="normal-case tracking-normal text-danger">Couldn&rsquo;t save</span>}
      </span>
      <textarea
        ref={ref}
        rows={1}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={async (e) => setValue(await save(e.target.value))}
        className={`block w-full resize-none overflow-hidden rounded-md border bg-bg px-2.5 py-1.5 text-sm leading-relaxed text-ink outline-none focus:border-accent ${
          edited ? "border-accent/60" : "border-border"
        }`}
      />
    </label>
  );
}

// An item (like a lesson): its name in the row, and when opened, the
// client's version and descriptions.
function ItemRow({ item, o, open }: { item: ChecklistItem; o: AuditOverrides; open: boolean }) {
  const client = reportLabel(item);
  const fields = CLIENT_TEXT_FIELDS.filter((f) => f in item && typeof (item as Record<string, unknown>)[f] === "string");
  return (
    <UrlDetails param={`ai-${item.key}`} open={open} className="rounded-lg border border-border bg-surface px-4 py-2 open:pb-4">
      <summary className="flex cursor-pointer flex-wrap items-center gap-2 text-sm font-bold text-ink">
        <span>
          <AuditRename id={`label:${item.key}`} original={item.label} initial={o[`label:${item.key}`]} />
        </span>
        <span className="rounded-full bg-border-soft px-2 py-0.5 text-[10px] font-semibold text-ink-soft">{TYPE_LABELS[item.type] ?? item.type}</span>
        {FACTS.has(item.type) && <span className="text-[11px] font-normal text-ink-faint">Fact (not a to-do)</span>}
        {client === null && <span className="text-[11px] font-normal text-ink-faint">Not in the client&rsquo;s report</span>}
      </summary>
      <div className="mt-3 flex flex-col gap-3">
        {client !== null && (
          <ClientText id={`client_label:${item.key}`} original={client} initial={o[`client_label:${item.key}`]} label="Client's version" />
        )}
        {fields.map((f) => (
          <ClientText
            key={f}
            id={`${f}:${item.key}`}
            original={(item as Record<string, unknown>)[f] as string}
            initial={o[`${f}:${item.key}`]}
            label={fieldLabel(f, item.type)}
          />
        ))}
        {client === null && fields.length === 0 && <p className="text-xs text-ink-faint">Nothing from this item shows in the report.</p>}
      </div>
    </UrlDetails>
  );
}

// Audit Setups, laid out like the lesson builder: the audit form's steps
// are pillars, their sections are sections, and their items open in place.
// What's open is kept in the address (?audit-<step>, ?audit-<step>-<n>, ?ai-<item>).
export function AuditChecklistEditor({ overrides, open }: { overrides: AuditOverrides; open: string[] }) {
  const isOpen = (k: string) => open.includes(k);
  return (
    <div className="mt-3 flex flex-col gap-3">
      {AUDIT_CHECKLIST.map((step, si) => {
        const count = step.sections.reduce((n, s) => n + s.items.length, 0);
        const seenGroups = new Set<string>();
        return (
          <UrlDetails key={step.key} param={`audit-${step.key}`} open={isOpen(`audit-${step.key}`)} className="rounded-xl border border-border-soft bg-bg p-4">
            <summary className="cursor-pointer font-display text-base font-bold text-ink">
              <span className="mr-1 text-ink-faint">{si + 1}.</span>
              <AuditRename id={`step:${step.key}`} original={step.title} initial={overrides[`step:${step.key}`]} />
              <span className="ml-1.5 text-xs font-normal text-ink-faint">({count})</span>
            </summary>
            {step.sections.map((sec, i) => {
              const firstOfGroup = sec.group && !seenGroups.has(sec.group);
              if (sec.group) seenGroups.add(sec.group);
              const items = (
                <div className="mt-2 flex flex-col gap-2">
                  {sec.items.map((item) => (
                    <ItemRow key={item.key} item={item} o={overrides} open={isOpen(`ai-${item.key}`)} />
                  ))}
                </div>
              );
              return (
                <div key={i} className="mt-4">
                  {firstOfGroup && (
                    <div className="mb-2 font-caption text-xs font-bold uppercase tracking-wide text-ink-soft">
                      <AuditRename id={`group:${step.key}:${sec.group}`} original={sec.group!} initial={overrides[`group:${step.key}:${sec.group}`]} />
                    </div>
                  )}
                  {sec.title ? (
                    <UrlDetails param={`audit-${step.key}-${i}`} open={isOpen(`audit-${step.key}-${i}`)} className={sec.group ? "pl-3" : ""}>
                      <summary className="cursor-pointer font-caption text-xs font-bold uppercase leading-7 tracking-wide text-ink-faint">
                        <AuditRename id={`section:${step.key}:${i}`} original={sec.title} initial={overrides[`section:${step.key}:${i}`]} />
                        <span className="ml-1.5 text-[10px] font-normal normal-case text-ink-faint">({sec.items.length})</span>
                      </summary>
                      {items}
                    </UrlDetails>
                  ) : (
                    items
                  )}
                </div>
              );
            })}
          </UrlDetails>
        );
      })}
    </div>
  );
}

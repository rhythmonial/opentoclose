"use client";

import { useLayoutEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AUDIT_CHECKLIST,
  CLIENT_TEXT_FIELDS,
  reportLabel,
  withSectionIds,
  type ChecklistItem,
  type ChecklistStep,
} from "@/lib/auditChecklist";
import { UrlDetails } from "@/components/UrlDetails";
import { editAuditChecklist, type AuditEdit, type NewItemType } from "./audit-actions";

const ORIGINAL = withSectionIds(AUDIT_CHECKLIST);
const ORIGINAL_ITEMS = new Map(ORIGINAL.flatMap((s) => s.sections.flatMap((sec) => sec.items.map((i) => [i.key, i] as const))));
const ORIGINAL_SECTIONS = new Map(ORIGINAL.flatMap((s) => s.sections.map((sec) => [sec.id!, sec] as const)));

const FACTS = new Set(["select", "multiselect", "number", "checklist"]);
const TYPE_LABELS: Record<string, string> = {
  text: "Text",
  textarea: "Notes",
  select: "Dropdown",
  multiselect: "Dropdown (pick any)",
  checklist: "Checklist",
  number: "Number",
  check: "Checkbox",
  yesno: "Yes / No",
  toggle: "Toggle",
  duplicates: "Duplicates",
  prefixes: "Prefixes",
};
const NEW_TYPES: { value: "check" | "dropdown" | "textarea"; label: string }[] = [
  { value: "check", label: "Checkbox" },
  { value: "dropdown", label: "Dropdown" },
  { value: "textarea", label: "Notes" },
];
const HAS_OPTIONS = new Set(["select", "multiselect", "checklist"]);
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
const iconButton = "inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md align-middle disabled:opacity-40";
const ctrl = "flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-surface text-ink-soft hover:text-ink disabled:opacity-30";
const smallInput = "rounded-md border border-border bg-surface px-2 py-1 text-sm text-ink outline-none focus:border-accent";

// Runs one change, then reloads the page's data in place.
function useEdit() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = (edit: AuditEdit) =>
    new Promise<boolean>((resolve) =>
      start(async () => {
        const r = await editAuditChecklist(edit);
        if (!r.ok) window.alert(r.error ?? "Couldn't save that.");
        router.refresh();
        resolve(r.ok);
      }),
    );
  return { run, pending };
}

// A name with a pencil, like the lesson builder's. Sits inside a <summary>,
// so clicks and keys don't open or close it.
function AuditRename({ value, original, onSave }: { value: string; original?: string; onSave: (v: string) => Promise<boolean> }) {
  const [shown, setShown] = useState(value);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const edited = original !== undefined && shown !== original;
  const commit = async (next: string) => {
    setEditing(false);
    const clean = next.trim();
    if (clean === shown) return;
    setShown(clean || original || shown);
    await onSave(clean);
  };
  const stop = (e: React.SyntheticEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };
  if (editing) {
    return (
      <span
        className="inline-flex items-center gap-1 align-middle"
        onClick={stop}
        onKeyUp={(e) => {
          e.stopPropagation();
          if (e.key === " ") e.preventDefault();
        }}
      >
        <input
          autoFocus
          value={draft}
          aria-label={`New name for ${shown}`}
          onChange={(e) => setDraft(e.target.value)}
          onFocus={(e) => e.target.select()}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter") {
              e.preventDefault();
              void commit(draft);
            } else if (e.key === "Escape") {
              e.preventDefault();
              setEditing(false);
            }
          }}
          size={Math.max(draft.length, 8)}
          className="max-w-full rounded-md border border-accent bg-surface px-2 py-0.5 font-[inherit] text-[length:inherit] normal-case tracking-normal text-ink outline-none"
        />
        <button type="button" title="Save" aria-label="Save name" onClick={() => void commit(draft)} className={`${iconButton} text-success hover:bg-success-soft`}>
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
      {shown}
      <button
        type="button"
        title="Rename"
        aria-label={`Rename ${shown}`}
        onClick={(e) => {
          stop(e);
          setDraft(shown);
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
            stop(e);
            void commit("");
          }}
          className="ml-1 cursor-pointer rounded-full bg-accent-soft px-1.5 py-px align-middle font-sans text-[10px] font-semibold normal-case tracking-normal text-accent"
        >
          Edited &middot; Reset
        </span>
      )}
    </>
  );
}

// A box for the client's wording that grows to fit its text (no scrollbar
// or drag handle). Saves when you leave it; empty goes back to the original.
function ClientText({
  value,
  original,
  label,
  onSave,
}: {
  value: string;
  original?: string;
  label: string;
  onSave: (v: string) => Promise<boolean>;
}) {
  const [text, setText] = useState(value);
  const [saved, setSaved] = useState(value);
  const ref = useRef<HTMLTextAreaElement>(null);
  const edited = original !== undefined && saved !== original;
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
  }, [text]);
  const save = async (next: string) => {
    const clean = next.trim() === "" && original !== undefined ? original : next;
    setText(clean);
    if (clean === saved) return;
    setSaved(clean);
    await onSave(clean === original ? "" : clean);
  };
  return (
    <label className="flex flex-col gap-1">
      <span className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-ink-faint">
        {label}
        {edited && <span className="rounded-full bg-accent-soft px-1.5 py-px normal-case tracking-normal text-accent">Edited</span>}
        {edited && (
          <button type="button" onClick={() => void save(original!)} className="normal-case tracking-normal text-accent hover:underline">
            Reset
          </button>
        )}
      </span>
      <textarea
        ref={ref}
        rows={1}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={(e) => void save(e.target.value)}
        className={`block w-full resize-none overflow-hidden rounded-md border bg-bg px-2.5 py-1.5 text-sm leading-relaxed text-ink outline-none focus:border-accent ${
          edited ? "border-accent/60" : "border-border"
        }`}
      />
    </label>
  );
}

function Arrow({ dir }: { dir: "up" | "down" }) {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={dir === "up" ? "m18 15-6-6-6 6" : "m6 9 6 6 6-6"} />
    </svg>
  );
}

// Up, down, move to and delete, beside a pillar, section or item.
function Controls({
  name,
  kind,
  first,
  last,
  onMove,
  moveTo,
  onDelete,
}: {
  name: string;
  kind: string;
  first: boolean;
  last: boolean;
  onMove: (dir: "up" | "down") => void;
  moveTo?: { options: { value: string; label: string }[]; onPick: (to: string) => void };
  onDelete: () => void;
}) {
  return (
    <div className="flex items-center gap-1.5">
      {moveTo && moveTo.options.length > 0 && (
        <select
          value=""
          aria-label={`Move ${name} to`}
          title={`Move this ${kind} to another ${kind === "item" ? "section" : "pillar"}`}
          onChange={(e) => e.target.value && moveTo.onPick(e.target.value)}
          className="h-7 w-[3.75rem] shrink-0 cursor-pointer appearance-none truncate rounded-lg border border-border bg-surface px-1.5 text-center text-xs font-medium text-ink-soft outline-none hover:text-ink focus:border-accent"
        >
          <option value="" disabled>
            Move &#9662;
          </option>
          {moveTo.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}
      <button type="button" disabled={first} onClick={() => onMove("up")} title={`Move ${name} up`} aria-label={`Move ${name} up`} className={ctrl}>
        <Arrow dir="up" />
      </button>
      <button type="button" disabled={last} onClick={() => onMove("down")} title={`Move ${name} down`} aria-label={`Move ${name} down`} className={ctrl}>
        <Arrow dir="down" />
      </button>
      <button
        type="button"
        onClick={() =>
          window.confirm(
            `Delete the ${kind} "${name}"${kind === "item" ? "" : " and everything in it, its lessons too"}? Audits already filled in keep their answers, but it won't show on the form or reports.${kind === "item" ? "" : " Deleted lessons can be restored from Recently deleted."}`,
          ) && onDelete()
        }
        title={`Delete ${name}`}
        aria-label={`Delete ${name}`}
        className={`${ctrl} hover:border-danger hover:text-danger`}
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M3 6h18" />
          <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
          <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
        </svg>
      </button>
    </div>
  );
}

// "+ Add ...": a link that opens a small form.
function AddForm({
  label,
  placeholder,
  withItemFields = false,
  onAdd,
}: {
  label: string;
  placeholder: string;
  withItemFields?: boolean;
  onAdd: (v: { name: string; type: NewItemType; report: string; options: string[] }) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [type, setType] = useState<"check" | "dropdown" | "textarea">("check");
  const [multi, setMulti] = useState(false);
  const [options, setOptions] = useState("");
  const [report, setReport] = useState("");
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-xs font-semibold text-accent hover:underline">
        + {label}
      </button>
    );
  }
  return (
    <form
      className="flex flex-col gap-2 rounded-lg border border-dashed border-border bg-surface p-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!name.trim()) return;
        const t: NewItemType = type === "dropdown" ? (multi ? "multiselect" : "select") : type;
        if (await onAdd({ name, type: t, report, options: options.split("\n") })) {
          setName("");
          setReport("");
          setOptions("");
          setOpen(false);
        }
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder={placeholder} className={`${smallInput} min-w-[200px] flex-1`} />
        {withItemFields && (
          <select value={type} onChange={(e) => setType(e.target.value as typeof type)} aria-label="Item type" className={smallInput}>
            {NEW_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        )}
      </div>
      {withItemFields && type === "check" && (
        <textarea
          value={report}
          onChange={(e) => setReport(e.target.value)}
          rows={2}
          placeholder="What the client's report says when it's checked (optional)"
          className={`${smallInput} resize-y`}
        />
      )}
      {withItemFields && type === "dropdown" && (
        <>
          <textarea
            value={options}
            onChange={(e) => setOptions(e.target.value)}
            rows={4}
            placeholder={"The choices, one per line"}
            className={`${smallInput} resize-y`}
          />
          <label className="flex items-center gap-2 text-xs text-ink-soft">
            <input type="checkbox" checked={multi} onChange={(e) => setMulti(e.target.checked)} />
            Allow picking more than one
          </label>
        </>
      )}
      {withItemFields && type === "textarea" && (
        <p className="text-xs text-ink-faint">A blank box on the audit form. What you type there shows in the client&rsquo;s report.</p>
      )}
      <div className="flex items-center gap-2">
        <button type="submit" className="rounded-md bg-accent px-3 py-1 text-xs font-semibold text-white">
          Add
        </button>
        <button type="button" onClick={() => setOpen(false)} className="text-xs font-semibold text-ink-soft hover:text-ink">
          Cancel
        </button>
      </div>
    </form>
  );
}

// Beside an item's pencil, like the lessons' staff box: checked when it's a
// task we can do without the client's approval.
function NoApprovalToggle({ item, run }: { item: ChecklistItem; run: (e: AuditEdit) => Promise<boolean> }) {
  const [checked, setChecked] = useState(Boolean(item.noApproval));
  // A button, not a label and checkbox: inside the row's <summary>, a
  // click on a label opens or closes the row instead of ticking the box.
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label="No client approval needed"
      title={checked ? "We can do this without the client's approval" : "Mark as a task we can do without the client's approval"}
      onClick={async (e) => {
        e.preventDefault();
        e.stopPropagation();
        const next = !checked;
        setChecked(next);
        if (!(await run({ kind: "noApproval", itemKey: item.key, value: next }))) setChecked(!next);
      }}
      className={`ml-1.5 inline-flex h-4 w-4 items-center justify-center rounded border align-middle text-[10px] font-bold leading-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
        checked ? "border-accent bg-accent text-white" : "border-ink-faint bg-surface hover:border-accent"
      }`}
    >
      {checked ? "\u2713" : ""}
    </button>
  );
}

// A dropdown's choices: rename one in its box, move it, remove it, or add
// one. Each change saves the whole list.
function OptionsEditor({ item, run }: { item: ChecklistItem & { options: string[] }; run: (e: AuditEdit) => Promise<boolean> }) {
  const [list, setList] = useState(item.options);
  const [draft, setDraft] = useState("");
  const save = async (next: string[]) => {
    setList(next);
    await run({ kind: "options", itemKey: item.key, options: next });
  };
  return (
    <div className="flex flex-col gap-1">
      <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-faint">
        Choices <span className="normal-case tracking-normal">({list.length})</span>
      </span>
      <ul className="flex flex-col gap-1">
        {list.map((o, i) => (
          <li key={`${i}:${o}`} className="flex items-center gap-1.5">
            <input
              defaultValue={o}
              aria-label={`Choice ${i + 1}`}
              onBlur={(e) => {
                const v = e.target.value.trim();
                if (v && v !== o) void save(list.map((x, j) => (j === i ? v : x)));
                else e.target.value = o;
              }}
              onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), e.currentTarget.blur())}
              className={`${smallInput} min-w-0 flex-1`}
            />
            <button type="button" disabled={i === 0} onClick={() => void save(list.map((x, j) => (j === i - 1 ? list[i] : j === i ? list[i - 1] : x)))} aria-label={`Move ${o} up`} className={ctrl}>
              <Arrow dir="up" />
            </button>
            <button type="button" disabled={i === list.length - 1} onClick={() => void save(list.map((x, j) => (j === i + 1 ? list[i] : j === i ? list[i + 1] : x)))} aria-label={`Move ${o} down`} className={ctrl}>
              <Arrow dir="down" />
            </button>
            <button type="button" onClick={() => void save(list.filter((_, j) => j !== i))} title={`Remove ${o}`} aria-label={`Remove ${o}`} className={`${ctrl} hover:border-danger hover:text-danger`}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </li>
        ))}
      </ul>
      <form
        className="flex items-center gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          const v = draft.trim();
          if (!v || list.includes(v)) return;
          setDraft("");
          void save([...list, v]);
        }}
      >
        <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Add a choice" className={`${smallInput} min-w-0 flex-1`} />
        <button type="submit" className="rounded-md bg-accent px-3 py-1 text-xs font-semibold text-white">
          Add
        </button>
      </form>
    </div>
  );
}

// An item (like a lesson): its name in the row, and when opened, the
// client's version and descriptions.
function ItemRow({
  item,
  open,
  first,
  last,
  sectionOptions,
  run,
}: {
  item: ChecklistItem;
  open: boolean;
  first: boolean;
  last: boolean;
  sectionOptions: { value: string; label: string }[];
  run: (e: AuditEdit) => Promise<boolean>;
}) {
  const orig = ORIGINAL_ITEMS.get(item.key);
  const client = reportLabel(item);
  const origClient = orig ? reportLabel(orig) : undefined;
  const fields = CLIENT_TEXT_FIELDS.filter((f) => f in item && typeof (item as Record<string, unknown>)[f] === "string");
  return (
    <div className="relative">
      <UrlDetails param={`ai-${item.key}`} open={open} className="rounded-lg border border-border bg-surface px-4 py-2 open:pb-4">
        <summary className="flex cursor-pointer flex-wrap items-center gap-2 pr-56 text-sm font-bold text-ink">
          <span>
            <AuditRename key={item.label} value={item.label} original={orig?.label} onSave={(v) => run({ kind: "renameItem", itemKey: item.key, value: v })} />
            <NoApprovalToggle item={item} run={run} />
          </span>
          <span className="rounded-full bg-border-soft px-2 py-0.5 text-[10px] font-semibold text-ink-soft">{TYPE_LABELS[item.type] ?? item.type}</span>
          {FACTS.has(item.type) && <span className="text-[11px] font-normal text-ink-faint">Fact (not a to-do)</span>}
          {client === null && <span className="text-[11px] font-normal text-ink-faint">Not in the client&rsquo;s report</span>}
        </summary>
        <div className="mt-3 flex flex-col gap-3">
          {HAS_OPTIONS.has(item.type) && "options" in item && <OptionsEditor item={item} run={run} />}
          {client !== null && (
            <ClientText
              key={`cl:${client}`}
              value={client}
              original={origClient ?? item.label}
              label="Client's version"
              onSave={(v) => run({ kind: "text", itemKey: item.key, field: "client_label", value: v })}
            />
          )}
          {fields.map((f) => {
            const value = (item as Record<string, unknown>)[f] as string;
            const original = orig ? ((orig as Record<string, unknown>)[f] as string | undefined) : undefined;
            return (
              <ClientText
                key={`${f}:${value}`}
                value={value}
                original={original}
                label={fieldLabel(f, item.type)}
                onSave={(v) => run({ kind: "text", itemKey: item.key, field: f, value: v })}
              />
            );
          })}
          {client === null && fields.length === 0 && <p className="text-xs text-ink-faint">Nothing from this item shows in the report.</p>}
        </div>
      </UrlDetails>
      <div className="absolute right-3 top-1.5">
        <Controls
          name={item.label}
          kind="item"
          first={first}
          last={last}
          onMove={(dir) => void run({ kind: "move", target: "item", id: item.key, dir })}
          moveTo={{ options: sectionOptions, onPick: (to) => void run({ kind: "moveTo", target: "item", id: item.key, to }) }}
          onDelete={() => void run({ kind: "delete", target: "item", id: item.key })}
        />
      </div>
    </div>
  );
}

// Audit Setups, laid out like the lesson builder: the audit form's steps
// are pillars, their sections are sections, and their items open in place.
// Pillars, sections and items can be added, moved and deleted. What's open
// is kept in the address (?audit-<pillar>, ?as-<section>, ?ai-<item>).
// Existing Setups' builder: the audit's pillars and sections, each section
// with its lesson (instructions, video, published) above its audit items.
export function AuditChecklistEditor({
  checklist,
  open,
  lessons = {},
}: {
  checklist: ChecklistStep[];
  open: string[];
  // Each section's lesson panel, by section id.
  lessons?: Record<string, React.ReactNode>;
}) {
  const { run, pending } = useEdit();
  const isOpen = (k: string) => open.includes(k);
  const pillarOptions = checklist.map((s, i) => ({ value: s.key, label: `${i + 1}. ${s.title}` }));
  const allSections = checklist.flatMap((s, si) =>
    s.sections.map((sec) => ({ value: sec.id!, label: `${si + 1}. ${sec.title ?? s.title}` })),
  );
  return (
    <div className={`mt-3 flex flex-col gap-3 ${pending ? "opacity-70" : ""}`}>
      {checklist.map((step, si) => {
        const count = step.sections.reduce((n, s) => n + s.items.length, 0);
        const seenGroups = new Set<string>();
        const origStep = ORIGINAL.find((s) => s.key === step.key);
        return (
          <div key={step.key} className="relative">
            <UrlDetails param={`audit-${step.key}`} open={isOpen(`audit-${step.key}`)} className="rounded-xl border border-border-soft bg-bg p-4">
              <summary className="cursor-pointer pr-28 font-display text-base font-bold text-ink">
                <span className="mr-1 text-ink-faint">{si + 1}.</span>
                <AuditRename key={step.title} value={step.title} original={origStep?.title} onSave={(v) => run({ kind: "renameStep", stepKey: step.key, value: v })} />
                <span className="ml-1.5 text-xs font-normal text-ink-faint">({count})</span>
              </summary>
              {step.sections.map((sec, i) => {
                const firstOfGroup = sec.group && !seenGroups.has(sec.group);
                if (sec.group) seenGroups.add(sec.group);
                const origSec = ORIGINAL_SECTIONS.get(sec.id!);
                const name = sec.title ?? step.title;
                return (
                  <div key={sec.id} className="mt-4">
                    {firstOfGroup && (
                      <div className="mb-2 font-caption text-xs font-bold uppercase tracking-wide text-ink-soft">
                        <AuditRename
                          key={sec.group}
                          value={sec.group!}
                          onSave={(v) => run({ kind: "renameGroup", stepKey: step.key, group: sec.group!, value: v })}
                        />
                      </div>
                    )}
                    <div className={`relative ${sec.group ? "pl-3" : ""}`}>
                      <UrlDetails param={`as-${sec.id}`} open={isOpen(`as-${sec.id}`)}>
                        <summary className="cursor-pointer pr-60 font-caption text-xs font-bold uppercase leading-7 tracking-wide text-ink-faint">
                          <AuditRename
                            key={name}
                            value={name}
                            original={origSec?.title}
                            onSave={(v) => run({ kind: "renameSection", sectionId: sec.id!, value: v })}
                          />
                          <span className="ml-1.5 text-[10px] font-normal normal-case text-ink-faint">({sec.items.length})</span>
                        </summary>
                        {lessons[sec.id!] && (
                          <div className="mt-2">
                            <div className="mb-1 text-[10px] font-bold uppercase font-caption tracking-wide text-ink-faint">Lesson</div>
                            {lessons[sec.id!]}
                          </div>
                        )}
                        <div className="mt-3 flex flex-col gap-2">
                          <div className="text-[10px] font-bold uppercase font-caption tracking-wide text-ink-faint">Audit items</div>
                          {sec.items.map((item, ii) => (
                            <ItemRow
                              key={item.key}
                              item={item}
                              open={isOpen(`ai-${item.key}`)}
                              first={ii === 0}
                              last={ii === sec.items.length - 1}
                              sectionOptions={allSections.filter((o) => o.value !== sec.id)}
                              run={run}
                            />
                          ))}
                          {sec.items.length === 0 && <p className="text-xs text-ink-faint">None: this section is only a lesson, and isn&rsquo;t on the audit form.</p>}
                          <div>
                            <AddForm
                              label="Add an item"
                              placeholder="Item name (as it shows on the audit form)"
                              withItemFields
                              onAdd={({ name: label, type, report, options }) => run({ kind: "addItem", sectionId: sec.id!, label, type, report, options })}
                            />
                          </div>
                        </div>
                      </UrlDetails>
                      <div className="absolute right-0 top-0">
                        <Controls
                          name={name}
                          kind="section"
                          first={i === 0}
                          last={i === step.sections.length - 1}
                          onMove={(dir) => void run({ kind: "move", target: "section", id: sec.id!, dir })}
                          moveTo={{
                            options: pillarOptions.filter((o) => o.value !== step.key),
                            onPick: (to) => void run({ kind: "moveTo", target: "section", id: sec.id!, to }),
                          }}
                          onDelete={() => void run({ kind: "delete", target: "section", id: sec.id! })}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
              <div className="mt-4">
                <AddForm label="Add a section" placeholder="Section name" onAdd={({ name }) => run({ kind: "addSection", stepKey: step.key, title: name })} />
              </div>
            </UrlDetails>
            <div className="absolute right-4 top-3.5">
              <Controls
                name={step.title}
                kind="pillar"
                first={si === 0}
                last={si === checklist.length - 1}
                onMove={(dir) => void run({ kind: "move", target: "step", id: step.key, dir })}
                onDelete={() => void run({ kind: "delete", target: "step", id: step.key })}
              />
            </div>
          </div>
        );
      })}
      <div className="rounded-xl border border-dashed border-border bg-bg p-4">
        <AddForm label="Add a pillar" placeholder="Pillar name" onAdd={({ name }) => run({ kind: "addPillar", title: name })} />
      </div>
    </div>
  );
}

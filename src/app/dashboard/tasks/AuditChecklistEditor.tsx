"use client";

import { useState } from "react";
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

// One editable name or text: shows the edit (or the original), saves when
// you leave the box, and an empty box goes back to the original.
function OverrideField({
  id,
  original,
  initial,
  label,
  multiline = false,
  big = false,
}: {
  id: string;
  original: string;
  initial: string | undefined;
  label?: string;
  multiline?: boolean;
  big?: boolean;
}) {
  const [value, setValue] = useState(initial ?? original);
  const [saved, setSaved] = useState(initial ?? original);
  const [status, setStatus] = useState<"" | "saving" | "error">("");
  const edited = saved !== original;
  const save = async (next: string) => {
    const clean = next.trim() === "" ? original : next;
    setValue(clean);
    if (clean === saved) return;
    setStatus("saving");
    const r = await saveAuditOverride(id, clean === original ? "" : clean);
    if (r.ok) {
      setSaved(clean);
      setStatus("");
    } else setStatus("error");
  };
  const cls = `w-full rounded-md border bg-bg px-2.5 py-1.5 text-ink outline-none focus:border-accent ${
    edited ? "border-accent/60" : "border-border"
  } ${big ? "font-display text-base font-bold" : "text-sm"}`;
  return (
    <label className="flex flex-col gap-1">
      {(label || edited || status) && (
        <span className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-ink-faint">
          {label}
          {edited && <span className="rounded-full bg-accent-soft px-1.5 py-px normal-case tracking-normal text-accent">Edited</span>}
          {edited && (
            <button type="button" onClick={() => save(original)} className="normal-case tracking-normal text-accent hover:underline">
              Reset
            </button>
          )}
          {status === "saving" && <span className="normal-case tracking-normal">Saving...</span>}
          {status === "error" && <span className="normal-case tracking-normal text-danger">Couldn&rsquo;t save</span>}
        </span>
      )}
      {multiline ? (
        <textarea value={value} rows={3} onChange={(e) => setValue(e.target.value)} onBlur={(e) => save(e.target.value)} className={cls} />
      ) : (
        <input value={value} onChange={(e) => setValue(e.target.value)} onBlur={(e) => save(e.target.value)} className={cls} />
      )}
    </label>
  );
}

function ItemEditor({ item, o }: { item: ChecklistItem; o: AuditOverrides }) {
  const client = reportLabel(item);
  const fields = CLIENT_TEXT_FIELDS.filter((f) => f in item && typeof (item as Record<string, unknown>)[f] === "string");
  return (
    <li className="flex flex-col gap-2 rounded-lg border border-border-soft bg-bg/50 p-3">
      <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink-faint">
        <span className="rounded-full bg-border-soft px-2 py-0.5 font-semibold text-ink-soft">{TYPE_LABELS[item.type] ?? item.type}</span>
        {FACTS.has(item.type) && <span>Fact in the report (not a to-do)</span>}
        {client === null && <span>Not shown in the client&rsquo;s report</span>}
      </div>
      <div className={`grid gap-2 ${client !== null ? "sm:grid-cols-2" : ""}`}>
        <OverrideField id={`label:${item.key}`} original={item.label} initial={o[`label:${item.key}`]} label="Name on the audit form" />
        {client !== null && (
          <OverrideField id={`client_label:${item.key}`} original={client} initial={o[`client_label:${item.key}`]} label="Client's version" />
        )}
      </div>
      {fields.map((f) => (
        <OverrideField
          key={f}
          id={`${f}:${item.key}`}
          original={(item as Record<string, unknown>)[f] as string}
          initial={o[`${f}:${item.key}`]}
          label={fieldLabel(f, item.type)}
          multiline
        />
      ))}
    </li>
  );
}

// Audit Setups: the audit form's steps (sections), sections (subsections)
// and items, with their names and the client's version of each to edit.
// Each step opens on its own (?audit-<step>=open).
export function AuditChecklistEditor({ overrides, openSteps }: { overrides: AuditOverrides; openSteps: string[] }) {
  return (
    <div className="mt-3 flex flex-col gap-3">
      {AUDIT_CHECKLIST.map((step, si) => {
        const count = step.sections.reduce((n, s) => n + s.items.length, 0);
        const seenGroups = new Set<string>();
        return (
          <UrlDetails key={step.key} param={`audit-${step.key}`} open={openSteps.includes(step.key)} className="rounded-xl border border-border bg-surface">
            <summary className="cursor-pointer px-5 py-3 font-display text-base font-bold text-ink">
              <span className="text-ink-faint">{si + 1}.</span> {overrides[`step:${step.key}`] || step.title}{" "}
              <span className="text-sm font-normal text-ink-faint">({count} items)</span>
            </summary>
            <div className="flex flex-col gap-4 border-t border-border-soft px-5 py-4">
              <OverrideField id={`step:${step.key}`} original={step.title} initial={overrides[`step:${step.key}`]} label="Section name" big />
              {step.sections.map((sec, i) => {
                const firstOfGroup = sec.group && !seenGroups.has(sec.group);
                if (sec.group) seenGroups.add(sec.group);
                return (
                  <div key={i} className="flex flex-col gap-2">
                    {firstOfGroup && (
                      <OverrideField
                        id={`group:${step.key}:${sec.group}`}
                        original={sec.group!}
                        initial={overrides[`group:${step.key}:${sec.group}`]}
                        label="Group heading"
                      />
                    )}
                    {sec.title && (
                      <OverrideField
                        id={`section:${step.key}:${i}`}
                        original={sec.title}
                        initial={overrides[`section:${step.key}:${i}`]}
                        label="Subsection name"
                      />
                    )}
                    <ul className="flex flex-col gap-2 border-l-2 border-border-soft pl-3">
                      {sec.items.map((item) => (
                        <ItemEditor key={item.key} item={item} o={overrides} />
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          </UrlDetails>
        );
      })}
    </div>
  );
}

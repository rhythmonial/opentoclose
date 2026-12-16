// An audit's presentation: the report items that can go on its slides
// (everything that shows in the client's report), grouped by step and
// section, and the order slides take from their file names.
import { AUDIT_CHECKLIST, reportLabel, type ChecklistItem, type ChecklistValues } from "@/lib/auditChecklist";

export type SlideOption = { key: string; label: string };
export type SlideOptionGroup = { id: string; title: string; step: string; items: SlideOption[] };

// Whether an item has an answer that shows in the report.
function answered(item: ChecklistItem, values: ChecklistValues) {
  if (reportLabel(item) === null) return false;
  if (item.type === "toggle") return true;
  const v = values[item.key];
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === "string") return v.trim() !== "";
  return v === true;
}

// The report's items, grouped by section (a step without section titles is
// one group), in report order.
export function slideOptions(values: ChecklistValues): SlideOptionGroup[] {
  const groups: SlideOptionGroup[] = [];
  for (const step of AUDIT_CHECKLIST) {
    step.sections.forEach((sec, i) => {
      const items = sec.items
        .filter((item) => answered(item, values))
        .map((item) => ({ key: item.key, label: reportLabel(item) ?? item.label }));
      if (items.length === 0) return;
      const title = sec.title ?? step.title;
      groups.push({ id: `${step.key}:${i}`, title, step: step.title, items });
    });
  }
  return groups;
}

// Every item's slide label, for items already on slides.
export function itemLabels(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const step of AUDIT_CHECKLIST)
    for (const sec of step.sections) for (const item of sec.items) out[item.key] = reportLabel(item) ?? item.label;
  return out;
}

// "03 - Teams.png" -> 3: the number a file name starts with (null if none).
export function fileNumber(name: string): number | null {
  const m = name.match(/^\s*(\d+(?:\.\d+)?)/);
  return m ? Number(m[1]) : null;
}

export const SLIDES_BUCKET = "audit-slides";

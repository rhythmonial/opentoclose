// An audit's presentation: the report items that can go on its slides
// (everything that shows in the client's report), grouped by step and
// section, and the order slides take from their file names.
import { AUDIT_CHECKLIST, type ChecklistStep } from "@/lib/auditChecklist";

// A report item as the client sees it: the task's heading and its text.
export type ReportEntry = { label: string; text: string };
export type SlideOption = { key: string; label: string; text: string };
export type SlideOptionGroup = { id: string; title: string; step: string; items: SlideOption[] };

// The items in the client's report, grouped by section (a step without
// section titles is one group), in report order.
export function slideOptions(entries: Record<string, ReportEntry>, checklist: ChecklistStep[] = AUDIT_CHECKLIST): SlideOptionGroup[] {
  const groups: SlideOptionGroup[] = [];
  for (const step of checklist) {
    step.sections.forEach((sec, i) => {
      const items = sec.items.filter((item) => entries[item.key]).map((item) => ({ key: item.key, ...entries[item.key] }));
      if (items.length === 0) return;
      const title = sec.title ?? step.title;
      groups.push({ id: sec.id ?? `${step.key}:${i}`, title, step: step.title, items });
    });
  }
  return groups;
}

// "03 - Teams.png" -> 3: the number a file name starts with (null if none).
export function fileNumber(name: string): number | null {
  const m = name.match(/^\s*(\d+(?:\.\d+)?)/);
  return m ? Number(m[1]) : null;
}

export const SLIDES_BUCKET = "audit-slides";

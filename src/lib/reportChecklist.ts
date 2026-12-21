import "server-only";
import { AUDIT_CHECKLIST, type ChecklistStep, type ChecklistValues } from "@/lib/auditChecklist";
import { itemOutput } from "@/lib/auditReportPdf";

// Report Checklist (Existing Setups > Getting Started > Account Review): the
// to-dos from a client's audit report, grouped as the report groups them.
// Each report section is tied to a pillar or section of the Existing Setups
// checklist; its to-dos tick themselves once every published lesson there is
// complete. Names below must match the lesson builder's pillar and section
// names (renaming one there means renaming it here).
type Target = { pillar?: string; section?: string };

const TARGETS: Record<string, Target> = {
  account: { section: "Billing & Organization" },
  integrations: { section: "Integrations" },
  settings: { section: "Global Settings" },
  health: { section: "Health Analysis" },
  "fields:Field Groups": { section: "Field Organization" },
  "fields:Field Sections": { section: "Field Organization" },
  "fields:Fields": { section: "Field Setup" },
  smart_blocks: { section: "Smart Block Plan" },
  "templates:Task Templates": { section: "Task Templates" },
  "templates:Email Templates": { section: "Email Templates" },
  "templates:Document Templates": { section: "Document Templates" },
  "templates:Date Templates": { section: "Date Templates" },
  "templates:Text Templates": { section: "Text Templates" },
  "templates:Message Templates": { section: "Text Templates" },
  "templates:Field Templates": { section: "Field Templates" },
  "intake:Templates": { pillar: "Intake Form Setup" },
  "intake:Buyer Intake Form": { section: "Buyer Form" },
  "intake:Seller Intake Form": { section: "Seller Form" },
  "intake:Listing Intake Form": { section: "Listing Form" },
  "views:Properties View": { section: "Property Views" },
  "views:Tasks View": { section: "Task Views" },
  "views:Triggers View": { section: "Trigger Views" },
  "views:Submissions View": { section: "Submission Views" },
  "views:Dates View": { section: "Date Views" },
  "views:Contacts View": { section: "Contacts Views" },
};

export type ReportTodo = { key: string; label: string; text: string; list: string[] };
export type ReportTodoSection = { title: string | null; group: string | null; target: Target | null; todos: ReportTodo[] };
export type ReportTodoStep = { key: string; title: string; sections: ReportTodoSection[] };

// `checklist` is the audit checklist with Audit Setups' edits; sections are
// tied to the setup by their original titles, so renaming one doesn't
// untie it.
export function reportTodos(values: ChecklistValues, checklist: ChecklistStep[] = AUDIT_CHECKLIST): ReportTodoStep[] {
  const steps: ReportTodoStep[] = [];
  for (const [si, step] of checklist.entries()) {
    const sections: ReportTodoSection[] = [];
    for (const [i, sec] of step.sections.entries()) {
      const original = AUDIT_CHECKLIST[si]?.sections[i]?.title ?? sec.title;
      const todos: ReportTodo[] = [];
      for (const item of sec.items) {
        const o = itemOutput(item, values);
        if (!o || !o.todo || o.kind === "checklist") continue;
        todos.push({
          key: item.key,
          label: o.label,
          text: o.text === o.label ? "" : o.text,
          list: o.kind === "list" ? o.list : [],
        });
      }
      if (todos.length === 0) continue;
      const target = TARGETS[`${step.key}:${original ?? ""}`] ?? TARGETS[step.key] ?? null;
      sections.push({ title: sec.title ?? null, group: sec.group ?? null, target, todos });
    }
    if (sections.length) steps.push({ key: step.key, title: step.title, sections });
  }
  return steps;
}

// Whether a pillar or section is complete: it has published lessons and
// every one is approved.
export function targetDone(
  target: Target | null,
  lessons: { id: string; phase: string | null; section: string; is_published: boolean }[],
  approved: Set<string>,
): boolean {
  if (!target) return false;
  const same = (a: string | null, b: string) => (a ?? "").trim().toLowerCase() === b.trim().toLowerCase();
  const inTarget = lessons.filter(
    (l) => l.is_published && (target.section ? same(l.section, target.section) : same(l.phase, target.pillar ?? "")),
  );
  return inTarget.length > 0 && inTarget.every((l) => approved.has(l.id));
}

export const targetName = (t: Target | null) => (t ? (t.section ?? t.pillar ?? "") : "");

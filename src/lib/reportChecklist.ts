import "server-only";
import { AUDIT_CHECKLIST, type ChecklistStep, type ChecklistValues } from "@/lib/auditChecklist";
import { itemOutput } from "@/lib/auditReportPdf";

// Report Checklist (Existing Setups > Getting Started > Account Review): the
// to-dos from a client's audit report, grouped as the report groups them.
// Existing Setups' lessons mirror Audit Setups: one pillar per audit step,
// one lesson per audit section (sections with no title share one lesson
// for their step). A report section's to-dos belong to its lesson.

// The Existing Setups lesson key for an audit section.
export function lessonKeyFor(stepKey: string, sec: { id?: string; title?: string | null }, index: number): string {
  const raw = sec.title?.trim() ? (sec.id ?? `${stepKey}:${index}`) : stepKey;
  return `ex_${raw.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`;
}

// The Existing Setups lessons that match an audit checklist, in order:
// pillar = step, section = the audit section's group (else its title),
// lesson = the section's title (else the step's).
export function existingLessonsFor(checklist: ChecklistStep[]) {
  const out: { key: string; phase: string; section: string; title: string }[] = [];
  for (const step of checklist)
    step.sections.forEach((sec, i) => {
      const key = lessonKeyFor(step.key, sec, i);
      if (out.some((l) => l.key === key)) return;
      const title = sec.title?.trim() || step.title;
      out.push({ key, phase: step.title, section: sec.group?.trim() || title, title });
    });
  return out;
}

export const HEALTH_CLEANUP_KEY = "health_cleanup";

export type ReportTodo = { key: string; label: string; text: string; list: string[]; noApproval: boolean; instructions: string };
export type ReportTodoSection = { title: string | null; group: string | null; lessonKey: string; todos: ReportTodo[] };
export type ReportTodoStep = { key: string; title: string; sections: ReportTodoSection[] };

// `checklist` is the audit checklist as edited in Audit Setups; sections are
// tied to the setup by their ids, so renaming or moving one doesn't untie
// it (a new section goes by its pillar).
export function reportTodos(values: ChecklistValues, checklist: ChecklistStep[] = AUDIT_CHECKLIST): ReportTodoStep[] {
  const steps: ReportTodoStep[] = [];
  for (const step of checklist) {
    const sections: ReportTodoSection[] = [];
    for (const [i, sec] of step.sections.entries()) {
      const todos: ReportTodo[] = [];
      for (const item of sec.items) {
        const o = itemOutput(item, values);
        if (!o || !o.todo || o.kind === "checklist") continue;
        todos.push({
          key: item.key,
          label: o.label,
          text: o.text === o.label ? "" : o.text,
          list: o.kind === "list" ? o.list : [],
          noApproval: Boolean(item.noApproval),
          instructions: item.instructions ?? "",
        });
      }
      // Health Analysis: cleaning up its results is always on the plan,
      // after running it (when we couldn't).
      if (step.key === "health" && i === 0)
        todos.push({ key: HEALTH_CLEANUP_KEY, label: "Clean the Health Analysis results", text: "", list: [], noApproval: false, instructions: "" });
      if (todos.length === 0) continue;
      sections.push({ title: sec.title ?? null, group: sec.group ?? null, lessonKey: lessonKeyFor(step.key, sec, i), todos });
    }
    if (sections.length) steps.push({ key: step.key, title: step.title, sections });
  }
  return steps;
}

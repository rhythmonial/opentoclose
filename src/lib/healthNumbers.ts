import type { ChecklistStep, ChecklistValues } from "@/lib/auditChecklist";

// Health Analysis (Existing Setups): the health numbers from the audit
// form, with a Start (filled in first) and an End (once the setup's done).
// Saved in client_setup_checks under HEALTH_STEP_KEY, as notes
// { "start:<field>": value, "end:<field>": value }.
export const HEALTH_LESSON_KEY = "ex_health";
export const HEALTH_STEP_KEY = "ex_health";

export type HealthField = { key: string; label: string; options: string[]; percent: boolean; audit: string };

// The audit's number and dropdown fields for the health step: the ones
// filled on their audit form (all of them when none were).
export function healthFields(checklist: ChecklistStep[], values: ChecklistValues): HealthField[] {
  const step = checklist.find((s) => s.key === "health");
  if (!step) return [];
  const all: HealthField[] = step.sections.flatMap((sec) =>
    sec.items.flatMap((item) => {
      if (item.type !== "number" && item.type !== "select") return [];
      const v = values[item.key];
      return [
        {
          key: item.key,
          label: item.label,
          options: item.type === "select" ? item.options : [],
          percent: item.type === "number" && Boolean(item.percent),
          audit: typeof v === "string" ? v.trim() : "",
        },
      ];
    }),
  );
  const filled = all.filter((f) => f.audit);
  return filled.length ? filled : all;
}

// A field's Start: what was entered, else the audit's number.
export const healthStart = (f: HealthField, numbers: Record<string, string>) => numbers[`start:${f.key}`] ?? f.audit;

// Each field counts once, done when its End is in. (Start is prefilled
// from the audit, so it doesn't start the lesson.)
export function healthProgress(fields: HealthField[], numbers: Record<string, string>) {
  const started = fields.some((f) => numbers[`end:${f.key}`]?.trim());
  const done = fields.filter((f) => numbers[`end:${f.key}`]?.trim()).length;
  return { started, done, total: fields.length };
}

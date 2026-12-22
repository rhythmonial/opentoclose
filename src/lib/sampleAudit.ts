import type { ChecklistStep, ChecklistValues } from "@/lib/auditChecklist";

// A sample answer for every item, so the preview shows each one's wording.
export function sampleValues(checklist: ChecklistStep[]): ChecklistValues {
  const v: ChecklistValues = {};
  for (const step of checklist)
    for (const sec of step.sections)
      for (const item of sec.items) {
        switch (item.type) {
          case "text":
          case "textarea":
            v[item.key] = `Sample ${item.label.toLowerCase()}`;
            break;
          case "select":
            if (item.options[0]) v[item.key] = item.options[0];
            break;
          case "multiselect":
          case "checklist":
            v[item.key] = item.options.slice(0, 2);
            break;
          case "number":
            v[item.key] = item.percent ? "75" : "12";
            break;
          case "check":
            v[item.key] = true;
            if (item.detail) v[`${item.key}__detail`] = item.detail.options?.slice(0, 2) ?? "Sample detail";
            break;
          case "yesno":
            v[item.key] = "no";
            break;
          case "toggle":
            v[item.key] = false;
            break;
          case "duplicates":
            v[item.key] = "Sample Template\nSample Template\nAnother Template";
            break;
          case "prefixes":
            v[item.key] = "B - Buyer Welcome\nB - Buyer Closing\nListing Prep";
            break;
        }
      }
  return v;
}

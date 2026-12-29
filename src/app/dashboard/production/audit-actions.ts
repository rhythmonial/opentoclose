"use server";

import { syncExistingLessons } from "@/lib/existingLessons";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { loadAuditChecklist, ORIGINAL_CHECKLIST } from "@/lib/auditChecklistServer";
import { CLIENT_TEXT_FIELDS, type ChecklistItem, type ChecklistStep } from "@/lib/auditChecklist";
import type { Json } from "@/lib/supabase/types";

type TextField = "client_label" | (typeof CLIENT_TEXT_FIELDS)[number];
export type NewItemType = "check" | "select" | "multiselect" | "textarea";

export type AuditEdit =
  | { kind: "renameStep"; stepKey: string; value: string }
  | { kind: "renameSection"; sectionId: string; value: string }
  | { kind: "renameGroup"; stepKey: string; group: string; value: string }
  | { kind: "renameItem"; itemKey: string; value: string }
  | { kind: "text"; itemKey: string; field: TextField; value: string }
  | { kind: "noApproval"; itemKey: string; value: boolean }
  | { kind: "instructions"; itemKey: string; value: string }
  | { kind: "addPillar"; title: string }
  | { kind: "addSection"; stepKey: string; title: string }
  | { kind: "addItem"; sectionId: string; label: string; type: NewItemType; report: string; options: string[] }
  | { kind: "options"; itemKey: string; options: string[] }
  | { kind: "move"; target: "step" | "section" | "item"; id: string; dir: "up" | "down" }
  | { kind: "moveTo"; target: "section" | "item"; id: string; to: string }
  | { kind: "delete"; target: "step" | "section" | "item"; id: string };

const clip = (v: unknown, n = 20000) => String(v ?? "").replace(/\r\n/g, "\n").slice(0, n);
const newId = (prefix: string) => `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 10)}`;
// A dropdown's choices: trimmed, no blanks or repeats.
const cleanOptions = (list: unknown) =>
  [...new Set((Array.isArray(list) ? list : []).map((o) => clip(o, 200).trim()).filter(Boolean))].slice(0, 200);
const originalItem = (key: string) =>
  ORIGINAL_CHECKLIST.flatMap((s) => s.sections.flatMap((sec) => sec.items)).find((i) => i.key === key);
const swap = <T,>(list: T[], i: number, dir: "up" | "down") => {
  const j = dir === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
};

// Audit Setups: one change to the audit checklist (rename, wording, add,
// move or delete). The first change saves the whole checklist to the
// database; from then on that copy is the one used everywhere.
export async function editAuditChecklist(edit: AuditEdit): Promise<{ ok: boolean; error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Not signed in." };
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
  if (profile?.role !== "dev" && profile?.role !== "dev_admin") return { ok: false, error: "Staff only." };

  const steps: ChecklistStep[] = structuredClone(await loadAuditChecklist());
  const sections = () => steps.flatMap((step) => step.sections.map((sec) => ({ step, sec })));
  const findSection = (id: string) => sections().find((x) => x.sec.id === id);
  const findItem = (key: string) => {
    for (const { step, sec } of sections()) {
      const i = sec.items.findIndex((it) => it.key === key);
      if (i >= 0) return { step, sec, i, item: sec.items[i] };
    }
    return null;
  };

  switch (edit.kind) {
    case "renameStep": {
      const step = steps.find((s) => s.key === edit.stepKey);
      const original = ORIGINAL_CHECKLIST.find((s) => s.key === edit.stepKey)?.title;
      if (!step) return { ok: false, error: "That pillar is gone." };
      step.title = clip(edit.value, 200).trim() || original || step.title;
      break;
    }
    case "renameSection": {
      const found = findSection(edit.sectionId);
      if (!found) return { ok: false, error: "That section is gone." };
      const original = ORIGINAL_CHECKLIST.flatMap((s) => s.sections).find((s) => s.id === edit.sectionId)?.title;
      found.sec.title = clip(edit.value, 200).trim() || original || found.sec.title;
      break;
    }
    case "renameGroup": {
      const step = steps.find((s) => s.key === edit.stepKey);
      const value = clip(edit.value, 200).trim();
      if (!step || !value) break;
      for (const sec of step.sections) if (sec.group === edit.group) sec.group = value;
      break;
    }
    case "renameItem": {
      const found = findItem(edit.itemKey);
      if (!found) return { ok: false, error: "That item is gone." };
      found.item.label = clip(edit.value, 300).trim() || originalItem(edit.itemKey)?.label || found.item.label;
      break;
    }
    case "text": {
      const found = findItem(edit.itemKey);
      if (!found) return { ok: false, error: "That item is gone." };
      const item = found.item as Record<string, unknown>;
      const value = clip(edit.value);
      if (edit.field === "client_label") {
        if (value.trim()) item.reportLabel = value.trim();
        else delete item.reportLabel;
      } else if ((CLIENT_TEXT_FIELDS as readonly string[]).includes(edit.field) && edit.field in item) {
        const original = (originalItem(edit.itemKey) as Record<string, unknown> | undefined)?.[edit.field];
        item[edit.field] = value.trim() ? value : typeof original === "string" ? original : "";
      }
      break;
    }
    case "instructions": {
      const found = findItem(edit.itemKey);
      if (!found) return { ok: false, error: "That item is gone." };
      const text = clip(edit.value, 20000).trim();
      if (text) found.item.instructions = text;
      else delete found.item.instructions;
      break;
    }
    case "noApproval": {
      const found = findItem(edit.itemKey);
      if (!found) return { ok: false, error: "That item is gone." };
      if (edit.value) found.item.noApproval = true;
      else delete found.item.noApproval;
      break;
    }
    case "addPillar": {
      const title = clip(edit.title, 200).trim();
      if (!title) return { ok: false, error: "Give the pillar a name." };
      const key = newId("p");
      steps.push({ key, title, sections: [{ id: newId("s"), title: "New section", items: [] }] });
      break;
    }
    case "addSection": {
      const step = steps.find((s) => s.key === edit.stepKey);
      const title = clip(edit.title, 200).trim();
      if (!step) return { ok: false, error: "That pillar is gone." };
      if (!title) return { ok: false, error: "Give the section a name." };
      step.sections.push({ id: newId("s"), title, items: [] });
      break;
    }
    case "addItem": {
      const found = findSection(edit.sectionId);
      const label = clip(edit.label, 300).trim();
      if (!found) return { ok: false, error: "That section is gone." };
      if (!label) return { ok: false, error: "Give the item a name." };
      const key = newId("c");
      const report = clip(edit.report);
      const options = cleanOptions(edit.options);
      const item: ChecklistItem =
        edit.type === "select" || edit.type === "multiselect"
          ? { key, type: edit.type, label, options }
          : edit.type === "textarea"
            ? { key, type: "textarea", label }
            : { key, type: "check", label, report };
      found.sec.items.push(item);
      break;
    }
    case "options": {
      const found = findItem(edit.itemKey);
      if (!found) return { ok: false, error: "That item is gone." };
      if (!("options" in found.item)) return { ok: false, error: "That item has no choices." };
      found.item.options = cleanOptions(edit.options);
      break;
    }
    case "move": {
      if (edit.target === "step") swap(steps, steps.findIndex((s) => s.key === edit.id), edit.dir);
      else if (edit.target === "section") {
        const found = findSection(edit.id);
        if (found) swap(found.step.sections, found.step.sections.indexOf(found.sec), edit.dir);
      } else {
        const found = findItem(edit.id);
        if (found) swap(found.sec.items, found.i, edit.dir);
      }
      break;
    }
    case "moveTo": {
      if (edit.target === "section") {
        const found = findSection(edit.id);
        const to = steps.find((s) => s.key === edit.to);
        if (!found || !to || to === found.step) break;
        found.step.sections.splice(found.step.sections.indexOf(found.sec), 1);
        // It leaves its group behind.
        delete found.sec.group;
        to.sections.push(found.sec);
      } else {
        const found = findItem(edit.id);
        const to = findSection(edit.to);
        if (!found || !to || to.sec === found.sec) break;
        found.sec.items.splice(found.i, 1);
        to.sec.items.push(found.item);
      }
      break;
    }
    case "delete": {
      if (edit.target === "step") {
        const i = steps.findIndex((s) => s.key === edit.id);
        if (i >= 0) steps.splice(i, 1);
      } else if (edit.target === "section") {
        const found = findSection(edit.id);
        if (found) found.step.sections.splice(found.step.sections.indexOf(found.sec), 1);
      } else {
        const found = findItem(edit.id);
        if (found) found.sec.items.splice(found.i, 1);
      }
      break;
    }
  }

  const { error } = await supabase
    .from("audit_checklist")
    .upsert({ id: "current", steps: steps as unknown as Json, updated_at: new Date().toISOString() }, { onConflict: "id" });
  if (error) return { ok: false, error: error.message };
  await syncExistingLessons(supabase, steps);
  revalidatePath("/dashboard/production");
  return { ok: true };
}

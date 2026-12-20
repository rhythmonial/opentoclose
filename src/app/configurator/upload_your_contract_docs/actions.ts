"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createHash } from "crypto";
import { createClient } from "@/lib/supabase/server";
import { fieldsNeedingType, tidyGroups, type ContractBlank } from "@/lib/contractBlanks";
import { isBoxFieldType, withBoxTypes } from "@/lib/fieldTypes";
import { isContactRole, OTC_FIELDS } from "@/lib/otcFields";
import {
  cleanTitles,
  cleanWorkflowFields,
  isActive,
  NEW_OTC_PREFIX,
  workflowKeys,
} from "@/lib/workflowFields";
import { progressOwnerId } from "@/lib/accountOwner";
import { cleanOrder } from "@/lib/docOrder";
import { configuratorAccount } from "@/lib/configuratorAccount";

const STEP_KEY = "upload_your_contract_docs";
const PAGE = `/configurator/${STEP_KEY}`;

export type SaveResult = { ok: true } | { ok: false; error: string };

// Records a PDF the browser has already uploaded to storage, with the blanks
// it found in it.
export async function saveContractDocument(input: {
  storagePath: string;
  fileName: string;
  fileSize: number;
  pageCount: number;
  blanks: ContractBlank[];
  isScanned: boolean;
}): Promise<SaveResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Please sign in again." };

  const { data: profile } = await supabase
    .from("profiles")
    .select("client_account_id")
    .eq("id", user.id)
    .single();
  const accountId = profile?.client_account_id;
  if (!accountId || !input.storagePath.startsWith(`${accountId}/`)) {
    return { ok: false, error: "This upload doesn't belong to your account." };
  }

  // A fingerprint of the file, so staff can spot a form already in the library.
  let fileHash: string | null = null;
  try {
    const { data: file } = await supabase.storage.from("contract-docs").download(input.storagePath);
    if (file) fileHash = createHash("sha256").update(Buffer.from(await file.arrayBuffer())).digest("hex");
  } catch {
    fileHash = null;
  }

  const { error } = await supabase.from("contract_documents").insert({
    file_hash: fileHash,
    client_account_id: accountId,
    uploaded_by: user.id,
    storage_path: input.storagePath,
    file_name: input.fileName.slice(0, 200),
    file_size: input.fileSize,
    page_count: input.pageCount,
    blanks: input.blanks,
    blank_count: input.blanks.length,
    is_scanned: input.isScanned,
  });
  if (error) {
    // Don't leave an orphaned file behind.
    await supabase.storage.from("contract-docs").remove([input.storagePath]);
    return { ok: false, error: error.message };
  }

  revalidatePath(PAGE, "layout");
  return { ok: true };
}

export async function deleteContractDocument(formData: FormData) {
  const supabase = await createClient();
  const id = String(formData.get("id") ?? "");

  const { data: doc } = await supabase
    .from("contract_documents")
    .select("storage_path")
    .eq("id", id)
    .single();
  if (doc) {
    await supabase.storage.from("contract-docs").remove([doc.storage_path]);
    await supabase.from("contract_documents").delete().eq("id", id);
  }

  revalidatePath(PAGE, "layout");
  // Deleted from its own page: back to the documents.
  const back = String(formData.get("back") ?? "");
  if (back.startsWith(`${PAGE}?`) || back === PAGE) redirect(back);
}

// Marks the lesson complete once the client is done uploading.
export async function finishContractDocs() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("client_account_id")
    .eq("id", user.id)
    .single();
  const { data: account } = profile?.client_account_id
    ? await supabase
        .from("client_accounts")
        .select("setup_path")
        .eq("id", profile.client_account_id)
        .single()
    : { data: null };

  const { data: step } = await supabase
    .from("setup_steps")
    .select("id")
    .eq("path", account?.setup_path ?? "custom")
    .eq("key", STEP_KEY)
    .maybeSingle();

  if (step) {
    // Progress is shared by the whole account, kept under the owner.
    await supabase.from("client_step_status").upsert(
      {
        client_id: await progressOwnerId(supabase, user.id),
        step_id: step.id,
        status: "approved",
        updated_at: new Date().toISOString(),
      },
      { onConflict: "client_id,step_id" },
    );
  }

  redirect("/portal");
}

// A contact's role: an OTC contact role, or one added by name.
function validContactRole(b: ContractBlank) {
  const r = b.contactRole;
  if (typeof r !== "string") return false;
  if (OTC_FIELDS.some((f) => f.id === r && isContactRole(f))) return true;
  return (
    new RegExp(`^${NEW_OTC_PREFIX}[0-9a-f-]{36}$`, "i").test(r) &&
    typeof b.contactRoleName === "string" &&
    b.contactRoleName.trim().length > 0
  );
}

// A choice option's choice field: one on the contract (a box or link id),
// an OTC choice field, or one created by name.
function validChoiceOf(b: ContractBlank) {
  const c = b.choiceOf;
  if (typeof c !== "string") return false;
  if (/^[0-9a-f-]{36}$/i.test(c)) return true;
  if (OTC_FIELDS.some((f) => f.id === c && f.kind === "choice")) return true;
  return (
    new RegExp(`^${NEW_OTC_PREFIX}[0-9a-f-]{36}$`, "i").test(c) &&
    typeof b.choiceName === "string" &&
    b.choiceName.trim().length > 0
  );
}

const KINDS = new Set(["field", "underscore", "line", "checkbox", "box", "manual"]);
const clamp = (n: unknown) => Math.min(1, Math.max(0, Number(n) || 0));

// Saves a client's review of one document: the boxes after their edits.
// Once every field has a type the document counts as reviewed (completed).
export async function saveContractReview(input: {
  id: string;
  blanks: ContractBlank[];
}): Promise<SaveResult> {
  const supabase = await createClient();

  const { data: doc } = await supabase
    .from("contract_documents")
    .select("page_count, blanks, workflow_fields")
    .eq("id", input.id)
    .single();
  if (!doc) return { ok: false, error: "Document not found." };
  const pages = doc.page_count ?? 0;

  const uuid = /^[0-9a-f-]{36}$/i;
  // An option tied to a choice field the client created takes that field's
  // name from another of its options (or the saved workflow fields) when it
  // doesn't carry it, so it stays tied.
  const createdNames = new Map<string, string>();
  for (const f of cleanWorkflowFields(doc.workflow_fields, workflowKeys(doc.blanks as ContractBlank[]))) {
    if (f.question_id?.startsWith(NEW_OTC_PREFIX) && f.question_text) createdNames.set(f.question_id, f.question_text);
  }
  for (const b of input.blanks) {
    if (b.choiceOf?.startsWith(NEW_OTC_PREFIX) && typeof b.choiceName === "string" && b.choiceName.trim()) {
      createdNames.set(b.choiceOf, b.choiceName.trim());
    }
  }
  const withName = (b: ContractBlank): ContractBlank =>
    b.fieldType === "choice_option" &&
    b.choiceOf?.startsWith(NEW_OTC_PREFIX) &&
    !(typeof b.choiceName === "string" && b.choiceName.trim()) &&
    createdNames.has(b.choiceOf)
      ? { ...b, choiceName: createdNames.get(b.choiceOf) }
      : b;
  const blanks: ContractBlank[] = tidyGroups(input.blanks.map(withName)
    .slice(0, 3000)
    .filter((b) => KINDS.has(b.kind) && b.page >= 1 && b.page <= pages)
    .map((b) => ({
      id:
        typeof b.id === "string" && uuid.test(b.id)
          ? b.id
          : crypto.randomUUID(),
      page: Math.trunc(b.page),
      kind: b.kind,
      type: b.type === "checkbox" ? ("checkbox" as const) : ("text" as const),
      x: clamp(b.x),
      y: clamp(b.y),
      width: clamp(b.width),
      height: clamp(b.height),
      label: String(b.label ?? "").slice(0, 120),
      after: String(b.after ?? "").slice(0, 120),
      ...(b.fieldName ? { fieldName: String(b.fieldName).slice(0, 120) } : {}),
      ...(typeof b.group === "string" && uuid.test(b.group) ? { group: b.group } : {}),
      ...(b.removed === true ? { removed: true } : {}),
      ...(b.tracked === true && b.removed !== true ? { tracked: true } : {}),
      ...(b.fieldType === "number" && typeof b.ifBlank === "string" && b.ifBlank.trim()
        ? { ifBlank: b.ifBlank.trim().slice(0, 20) }
        : {}),
      ...(b.linkLead === true && typeof b.group === "string" ? { linkLead: true } : {}),
      ...(isBoxFieldType(b.fieldType) ? { fieldType: b.fieldType } : {}),
      ...(b.fieldType === "choice_field" && cleanTitles(b.choiceOptions).length > 0
        ? { choiceOptions: cleanTitles(b.choiceOptions) }
        : {}),
      ...(b.fieldType === "choice_option" && validChoiceOf(b)
        ? {
            choiceOf: b.choiceOf!,
            ...(b.choiceOf!.startsWith(NEW_OTC_PREFIX)
              ? { choiceName: String(b.choiceName).trim().slice(0, 120) }
              : {}),
          }
        : {}),
      ...(b.fieldType === "contact" && validContactRole(b)
        ? {
            contactRole: b.contactRole!,
            ...(b.contactRole!.startsWith(NEW_OTC_PREFIX)
              ? { contactRoleName: String(b.contactRoleName).trim().slice(0, 120) }
              : {}),
          }
        : {}),
      ...(b.fieldType === "choice_option" && typeof b.optionTitle === "string" && b.optionTitle.trim()
        ? { optionTitle: b.optionTitle.trim().slice(0, 120) }
        : {}),
      ...(b.fieldType === "choice_option" && cleanTitles(b.optionTitles).length > 1
        ? { optionTitles: cleanTitles(b.optionTitles).slice(0, 50) }
        : {}),
      ...(b.line === null || (Number.isInteger(b.line) && b.line! > 0 && b.line! < 100000)
        ? { line: b.line }
        : {}),
    })));
  // Completed (reviewed) once every field has a type.
  const complete = fieldsNeedingType(blanks).left === 0;

  // The types chosen here become the workflow fields' types (see
  // fieldTypes), ready for Assign Your Fields.
  const keys = workflowKeys(blanks);
  const fields = cleanWorkflowFields(
    withBoxTypes(
      cleanWorkflowFields(doc.workflow_fields, keys),
      blanks,
      (doc.blanks ?? []) as ContractBlank[],
    ),
    keys,
  );

  const { error } = await supabase
    .from("contract_documents")
    .update({
      blanks,
      blank_count: blanks.length,
      workflow_fields: fields,
      workflow_field_ids: fields.filter(isActive).map((f) => f.id),
      workflow_fields_updated_at: new Date().toISOString(),
      confirmed_pages: complete ? Array.from({ length: pages }, (_, i) => i + 1) : [],
      reviewed_at: complete ? new Date().toISOString() : null,
    })
    .eq("id", input.id);
  if (error) return { ok: false, error: error.message };

  revalidatePath(PAGE, "layout");
  return { ok: true };
}

// Saves the client's own order of their contracts in this lesson.
export async function reorderUploadDocs(
  accountId: string | null,
  ids: string[],
): Promise<{ ok: boolean }> {
  const { supabase, accountId: account } = await configuratorAccount(accountId);
  if (!account) return { ok: false };
  const { data: docs } = await supabase
    .from("contract_documents")
    .select("id")
    .eq("client_account_id", account);
  const order = cleanOrder(ids, (docs ?? []).map((d) => d.id));
  if (!order) return { ok: false };
  for (const [i, id] of order.entries()) {
    await supabase.from("contract_documents").update({ upload_order: i }).eq("id", id);
  }
  revalidatePath(PAGE, "layout");
  return { ok: true };
}

// Renames an uploaded document.
export async function renameContractDocument(
  id: string,
  name: string,
): Promise<{ ok: boolean; name?: string; error?: string }> {
  const clean = name.replace(/\s+/g, " ").trim().slice(0, 200);
  if (!clean) return { ok: false, error: "Give it a name." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("contract_documents")
    .update({ file_name: clean })
    .eq("id", id)
    .select("id");
  if (error || !data?.length) return { ok: false, error: error?.message ?? "Document not found." };
  revalidatePath(PAGE, "layout");
  return { ok: true, name: clean };
}

// A contract's side: buyer, seller, transaction, listing, other, or one of
// their own.
export async function setContractSide(
  id: string,
  side: string,
): Promise<{ ok: boolean; error?: string }> {
  const clean = side.replace(/\s+/g, " ").trim().slice(0, 40);
  if (!clean) return { ok: false, error: "Pick a side." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("contract_documents")
    .update({ side: clean })
    .eq("id", id)
    .select("id");
  if (error || !data?.length) return { ok: false, error: error?.message ?? "Document not found." };
  revalidatePath(PAGE, "layout");
  return { ok: true };
}
